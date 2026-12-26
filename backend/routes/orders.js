const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Order = require("../models/Order");
const Product = require("../models/Product");
const Package = require("../models/Package");
const ConsentLog = require("../models/ConsentLog");
const emailService = require("../services/emailService");
const notificationService = require("../services/notificationService");
const whatsappService = require("../services/whatsappService");
const { JWT_SECRET } = require('../config/jwt');

function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({ success: false, message: "Token gerekli" });
    }
    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: "Token geçersiz veya süresi dolmuş" });
  }
}

// ==========================
// CREATE ORDER (POST /api/orders) - ERP'ye otomatik gönderim
// ==========================
router.post("/", authMiddleware, async (req, res) => {
  try {
    const { items, shippingAddressId, invoiceAddressId, paymentMethod, legalAcceptance } = req.body;

    if (!legalAcceptance || !legalAcceptance.onBilgilendirme || !legalAcceptance.mesafeliSatis || !legalAcceptance.kvkk) {
      return res.status(400).json({
        success: false,
        message: 'Sipariş için ön bilgilendirme, mesafeli satış ve KVKK onayları zorunludur.',
      });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: "Kullanıcı bulunamadı" });
    }

    if (!items || items.length === 0) {
      return res.status(400).json({ success: false, message: "Sepet boş olamaz" });
    }

    // Bayi alt limit: ürün en az 5, paket en az 3 adet
    const BAYI_MIN_URUN = 5;
    const BAYI_MIN_PAKET = 3;
    if (user.rol === 'bayi') {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const adet = parseInt(it.quantity || it.qty || it.adet || 1);
        const tip = (it.itemType || it.tip || '').toLowerCase();
        if (tip === 'package' || tip === 'paket') {
          if (adet < BAYI_MIN_PAKET) {
            return res.status(400).json({
              success: false,
              message: `Bayi için paket alımında en az ${BAYI_MIN_PAKET} adet olmalıdır. (${it.name || it.ad || 'Ürün'})`
            });
          }
        } else {
          if (adet < BAYI_MIN_URUN) {
            return res.status(400).json({
              success: false,
              message: `Bayi için ürün alımında en az ${BAYI_MIN_URUN} adet olmalıdır. (${it.name || it.ad || 'Ürün'})`
            });
          }
        }
      }
    }

    // --- STOK KONTROLÜ VE DÜŞÜMÜ ---
    for (const item of items) {
      const quantity = parseInt(item.quantity || item.qty || item.adet || 1);
      const isPackage = (item.itemType || '').toLowerCase() === 'package';
      const itemId = item.id || item._id;

      if (!itemId) continue; // ID yoksa geç (statik ürünler olabilir)

      if (isPackage) {
        const pkg = await Package.findById(itemId);
        if (pkg) {
          if (pkg.stock < quantity) {
            return res.status(400).json({ success: false, message: `Yetersiz stok: ${pkg.name}` });
          }
          pkg.stock -= quantity;
          await pkg.save();
        }
      } else {
        const product = await Product.findById(itemId);
        if (product) {
          if (product.stock < quantity) {
            return res.status(400).json({ success: false, message: `Yetersiz stok: ${product.name}` });
          }
          const oldStock = product.stock;
          product.stock -= quantity;
          product.movements.push({
            type: 'cikis',
            quantity: quantity,
            oldStock: oldStock,
            newStock: product.stock,
            reason: 'Sipariş ile otomatik stok düşümü',
            userId: user._id,
            date: new Date()
          });
          await product.save();
        }
      }
    }

    // Adres doğrulama
    let shippingAddress = shippingAddressId ? user.addresses.id(shippingAddressId) : null;
    let invoiceAddress = invoiceAddressId ? user.addresses.id(invoiceAddressId) : null;

    if (!shippingAddress) {
      shippingAddress = user.teslimatAdresi || user.faturaAdresi || {};
    }
    if (!invoiceAddress) {
      invoiceAddress = user.faturaAdresi || user.teslimatAdresi || {};
    }

    // Toplam hesapla
    let subtotal = 0;
    const orderItems = items.map((item) => {
      const fiyat = parseFloat(item.price || item.fiyat || 0);
      const adet = parseInt(item.quantity || item.qty || item.adet || 1);
      subtotal += fiyat * adet;
      return {
        ad: item.name || item.ad || 'Ürün',
        fiyat: fiyat,
        adet: adet,
        itemType: item.itemType || item.tip || null,
      };
    });

    const kdv = subtotal * 0.2;
    const toplam = subtotal + kdv;

    if (!paymentMethod || !String(paymentMethod).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Lütfen ödeme yöntemini seçin (Banka Havalesi / EFT veya Kredi Kartı).',
      });
    }

    const rawPm = String(paymentMethod).trim().toLowerCase();
    if (rawPm === "cash" || rawPm.includes("kapida") || rawPm.includes("kapıda") || rawPm.includes("nakit")) {
      return res.status(400).json({
        success: false,
        message: 'Kapıda nakit ödeme seçeneği kaldırılmıştır. Lütfen Banka Havalesi / EFT veya Kredi Kartı ile devam ediniz.',
      });
    }
    const normalizedPaymentMethod = "Banka Havalesi / EFT";
    const initialStatus = "Ödeme Bekleniyor";

    const orderType = (user.rol === 'bayi') ? 'b2b' : 'b2c';
    const newOrder = await Order.create({
      userId: user._id,
      email: user.email,
      firmaAdi: user.firma || '',
      orderType,
      items: orderItems,
      shippingAddress: {
        title: shippingAddress.baslik || shippingAddress.title || 'Teslimat Adresi',
        fullName: shippingAddress.adSoyad || shippingAddress.fullName || user.ad || '',
        phone: shippingAddress.telefon || shippingAddress.phone || user.telefon || '',
        city: shippingAddress.sehir || shippingAddress.city || '',
        district: shippingAddress.ilce || shippingAddress.district || '',
        address: shippingAddress.acikAdres || shippingAddress.address || '',
      },
      invoiceAddress: {
        title: invoiceAddress.baslik || invoiceAddress.title || 'Fatura Adresi',
        fullName: invoiceAddress.adSoyad || invoiceAddress.fullName || user.ad || '',
        phone: invoiceAddress.telefon || invoiceAddress.phone || user.telefon || '',
        city: invoiceAddress.sehir || invoiceAddress.city || '',
        district: invoiceAddress.ilce || invoiceAddress.district || '',
        address: invoiceAddress.acikAdres || invoiceAddress.address || '',
      },
      paymentMethod: normalizedPaymentMethod,
      paymentStatus: 'pending',
      legalAcceptance: {
        onBilgilendirme: true,
        mesafeliSatis: true,
        kvkk: true,
        acceptedAt: new Date(),
        ip: (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').toString().split(',')[0].trim(),
        userAgent: (req.headers['user-agent'] || '').slice(0, 500),
      },
      subtotal,
      kdv,
      toplam,
      status: initialStatus,
      erpStatus: 'pending', // Başlangıçta beklemede
      createdAt: new Date(),
    });

    ConsentLog.create({
      userId: user._id,
      orderId: newOrder._id,
      adSoyad: user.ad || user.firma || invoiceAddress?.fullName || "",
      email: user.email,
      telefon: user.telefon || shippingAddress?.phone || invoiceAddress?.phone || "",
      islemTipi: "SIPARIS_SOZLESME",
      onaylar: {
        kvkk: true,
        onBilgilendirme: true,
        mesafeliSatis: true,
        iptalIade: Boolean(legalAcceptance?.iptalIade),
      },
      sozlesmeVersiyonu: "v2026-12",
      ip: (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').toString().split(',')[0].trim(),
      userAgent: (req.headers['user-agent'] || '').slice(0, 500),
    }).catch((err) => console.warn("ConsentLog sipariş hatası:", err.message));

    // Sipariş onay e-postası gönder
    const orderDataForEmail = {
      siparisNo: newOrder._id.toString().slice(-8).toUpperCase(),
      items: orderItems,
      toplam: toplam
    };
    emailService.sendOrderConfirmation(user.email, user.ad || user.firma || 'Müşteri', orderDataForEmail).catch(err => {
      console.warn("Sipariş onay e-postası gönderilemedi:", err.message);
    });
    const orderPhone = user.telefon || shippingAddress?.telefon || invoiceAddress?.telefon;
    if (orderPhone) {
      whatsappService.sendOrderConfirmationWhatsApp(orderPhone, user.ad || user.firma || 'Müşteri', {
        siparisNo: orderDataForEmail.siparisNo,
        toplam,
        status: initialStatus,
        paymentMethod: normalizedPaymentMethod,
      }).catch(err => console.warn("Sipariş WhatsApp gönderilemedi:", err.message));
    }

    // 🔔 YÖNETİCİYE BİLDİRİM (E-posta + SMS)
    notificationService.notifyAdminOfNewOrder({
      siparisNo: orderDataForEmail.siparisNo,
      orderType,
      musteriAd: user.ad || user.firma || 'Müşteri',
      musteriEmail: user.email,
      firmaAdi: user.firma || '',
      paymentMethod: normalizedPaymentMethod,
      toplam,
      items: orderItems,
    }).catch((err) => console.warn('Yönetici bildirimi hatası:', err.message));

    return res.json({
      success: true,
      message: `Siparişiniz alındı (${initialStatus})`,
      orderId: newOrder._id,
      status: initialStatus
    });
  } catch (err) {
    console.error("ORDER ERROR:", err.message);
    return res.status(500).json({ success: false, message: "Sipariş oluşturulurken hata: " + err.message });
  }
});

// ==========================
// GET MY ORDERS
// ==========================
router.get('/my-orders', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('email');
    
    const query = user
      ? { $or: [{ userId: req.user.id }, { email: user.email }] }
      : { userId: req.user.id };

    const orders = await Order.find(query)
      .select('-erpError') // Hata mesajını gizle
      .sort({ createdAt: -1 });
      
    res.json({ success: true, orders });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Geriye uyumluluk: eski frontend çağrıları için
router.get('/my', authMiddleware, async (req, res) => {
  req.url = '/my-orders';
  return router.handle(req, res);
});

router.post('/create', authMiddleware, async (req, res) => {
  req.url = '/';
  return router.handle(req, res);
});

// ==========================
// GET ALL ORDERS (Admin)
// ==========================
router.get("/", authMiddleware, async (req, res) => {
  try {
    const orders = await Order.find().sort({ createdAt: -1 }).limit(100);

    const enrichedOrders = await Promise.all(orders.map(async (order) => {
      const o = order.toObject();
      let musteriAdSoyad = '';
      if (o.userId) {
        const user = await User.findById(o.userId).select('email firma telefon ad');
        if (user) {
          if (!o.email) o.email = user.email;
          o.firmaAdi = o.firmaAdi || user.firma || '';
          musteriAdSoyad = (user.ad || '').trim();
        }
      }
      if (!musteriAdSoyad) {
        musteriAdSoyad = (
          o.shippingAddress?.fullName ||
          o.invoiceAddress?.fullName ||
          o.firmaAdi ||
          ''
        ).trim();
      }
      o.musteriAdSoyad = musteriAdSoyad || '—';
      if (!o.toplam && (o.total || o.subtotal)) {
        o.toplam = o.total || (o.subtotal + (o.kdv || 0));
      }
      return o;
    }));

    res.json({ success: true, orders: enrichedOrders });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================
// GET SINGLE ORDER
// ==========================
router.get("/:id", authMiddleware, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: "Sipariş bulunamadı" });

    const o = order.toObject();
    let user = null;
    if (o.userId) {
      user = await User.findById(o.userId).select('email firma telefon ad');
    }
    if (!user && o.email) {
      user = await User.findOne({
        email: String(o.email).toLowerCase().trim(),
      }).select('email firma telefon ad');
    }

    let musteriAdSoyad = '';
    if (user) {
      if (!o.email) o.email = user.email;
      const siparisFirma = (o.firmaAdi || '').trim();
      o.firmaAdi = siparisFirma || (user.firma || '').trim() || '';
      musteriAdSoyad = (user.ad || '').trim();
    } else {
      o.firmaAdi = (o.firmaAdi || '').trim() || '';
    }

    if (!musteriAdSoyad) {
      musteriAdSoyad = (
        o.shippingAddress?.fullName ||
        o.invoiceAddress?.fullName ||
        o.firmaAdi ||
        ''
      ).trim();
    }
    o.musteriAdSoyad = musteriAdSoyad || '—';

    const telUser = user && user.telefon ? String(user.telefon).trim() : '';
    const telShip = (o.shippingAddress?.phone || '').trim();
    const telInv = (o.invoiceAddress?.phone || '').trim();
    o.telefon = telUser || telShip || telInv || '';

    if (!o.toplam && (o.total || o.subtotal)) {
      o.toplam = o.total || (o.subtotal + (o.kdv || 0));
    }

    res.json({ success: true, order: o });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================
// UPDATE ORDER STATUS
// ==========================
router.put("/:id/status", authMiddleware, async (req, res) => {
  try {
    const { status } = req.body;
    const order = await Order.findByIdAndUpdate(req.params.id, { status }, { new: true });
    if (!order) return res.status(404).json({ success: false, message: "Sipariş bulunamadı" });

    // Her aşamada müşteriye E-posta + WhatsApp bildirimi
    const siparisNo = order._id.toString().slice(-8).toUpperCase();
    const user = order.userId ? await User.findById(order.userId).select('ad firma email telefon').catch(() => null) : null;
    const customerEmail = order.email || user?.email;
    const customerName = user?.ad || user?.firma || order.invoiceAddress?.fullName || order.shippingAddress?.fullName || 'Değerli Müşterimiz';
    const customerPhone = user?.telefon || order.shippingAddress?.phone || order.invoiceAddress?.phone;

    if (customerEmail) {
      emailService.sendOrderStatusEmail(customerEmail, customerName, {
        siparisNo,
        status: order.status,
        items: order.items || [],
        toplam: order.toplam || 0,
        paymentMethod: order.paymentMethod || '',
        paymentInstallment: order.paymentInstallment || 1,
        vadeFarki: order.vadeFarki || 0,
      }).catch((e) => console.warn('Durum e-postası gönderilemedi:', e.message));
    }
    if (customerPhone) {
      whatsappService.sendOrderStatusUpdateWhatsApp(customerPhone, customerName, {
        siparisNo,
        status: order.status,
        toplam: order.toplam || 0,
        paymentMethod: order.paymentMethod || '',
      }).catch((e) => console.warn('Durum WhatsApp gönderilemedi:', e.message));
    }

    res.json({ success: true, order });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================
// MANUEL ERP SENKRONİZASYONU (Admin)
// ==========================
router.post("/:id/sync-erp", authMiddleware, async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ success: false, message: "Sipariş bulunamadı" });
    }

    const user = await User.findById(order.userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "Kullanıcı bulunamadı" });
    }

    // ERP senkronizasyonu kaldırıldı
    return res.status(501).json({ success: false, message: "ERP senkronizasyonu şu an aktif değil." });

  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================
// ADD CARGO MOVEMENT (Admin)
// ==========================
router.post("/:id/kargo/hareket", authMiddleware, async (req, res) => {
  try {
    const { durum, aciklama, konum } = req.body;
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: "Sipariş bulunamadı" });

    if (!order.kargoBilgisi) {
      order.kargoBilgisi = {
        takipNo: null,
        firma: null,
        hareketler: []
      };
    }
    
    if (!order.kargoBilgisi.hareketler) order.kargoBilgisi.hareketler = [];

    order.kargoBilgisi.hareketler.push({
      durum: durum || 'İşlem Görüyor',
      aciklama: aciklama || '',
      konum: konum || '',
      tarih: new Date()
    });

    // Otomatik durum güncellemeleri
    const dLower = (durum || '').toLowerCase();
    if (dLower.includes('teslim')) {
      order.status = 'completed';
      order.kargoBilgisi.durum = 'teslim';
      order.kargoBilgisi.teslimTarihi = new Date();
    } else if (dLower.includes('dagitim') || dLower.includes('dağıtım')) {
      order.kargoBilgisi.durum = 'dagitimda';
    } else if (dLower.includes('kargo') || dLower.includes('yola')) {
      order.status = 'shipped';
      order.kargoBilgisi.durum = 'yolda';
    }

    await order.save();

    // Kargo E-postası Gönder
    const userName = order.invoiceAddress?.fullName || order.shippingAddress?.fullName || 'Değerli Müşterimiz';
    const orderDataForEmail = {
      siparisNo: order._id.toString().slice(-8).toUpperCase(),
      durum: durum || 'İşlem Görüyor',
      takipNo: order.kargoBilgisi.takipNo,
      firma: order.kargoBilgisi.firma,
      aciklama: aciklama || ''
    };
    emailService.sendCargoNotificationEmail(order.email, userName, orderDataForEmail).catch(err => {
      console.warn("Kargo e-postası gönderilemedi:", err.message);
    });
    const cargoPhone = order.shippingAddress?.phone || order.invoiceAddress?.phone;
    if (cargoPhone) {
      whatsappService.sendCargoNotificationWhatsApp(cargoPhone, userName, orderDataForEmail).catch(err => {
        console.warn("Kargo WhatsApp gönderilemedi:", err.message);
      });
    }

    res.json({ success: true, message: 'Kargo hareketi eklendi ve müşteriye bildirildi', order });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;