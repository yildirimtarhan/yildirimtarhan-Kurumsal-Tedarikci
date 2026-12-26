const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const User = require('../models/User');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Package = require('../models/Package');
const ConsentLog = require('../models/ConsentLog');
const emailService = require('../services/emailService');
const notificationService = require('../services/notificationService');
const whatsappService = require('../services/whatsappService');
const payinallService = require('../services/payinallService');
const { JWT_SECRET } = require('../config/jwt');

function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({ success: false, message: 'Token gerekli' });
    }
    const token = authHeader.split(' ')[1];
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ success: false, message: 'Token geçersiz veya süresi dolmuş' });
  }
}

function adminMiddleware(req, res, next) {
  if (!req.user || (req.user.rol !== 'admin' && req.user.role !== 'admin')) {
    return res.status(403).json({ success: false, message: 'Bu işlem için yönetici yetkisi gereklidir.' });
  }
  next();
}

function luhnCheck(cardNumber) {
  const digits = String(cardNumber || '').replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = parseInt(digits[i], 10);
    if (shouldDouble) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  const raw = (Array.isArray(xff) ? xff[0] : String(xff || '')).split(',')[0].trim() || req.socket?.remoteAddress || '127.0.0.1';
  return raw.replace(/^::ffff:/, '') || '127.0.0.1';
}

function getPublicBaseUrl(req) {
  if (process.env.PUBLIC_SITE_URL) {
    return String(process.env.PUBLIC_SITE_URL).replace(/\/+$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.get('host') || 'www.tedarikci.org.tr';
  return `${proto}://${host}`;
}

async function deductStockForOrder(items, userId) {
  for (const item of items) {
    const quantity = parseInt(item.quantity || item.qty || item.adet || 1, 10);
    const isPackage = (item.itemType || item.tip || '').toLowerCase() === 'package';
    const itemId = item.id || item._id;
    if (!itemId) continue;

    if (isPackage) {
      const pkg = await Package.findById(itemId);
      if (pkg && pkg.stock >= quantity) {
        pkg.stock -= quantity;
        await pkg.save();
      }
    } else {
      const product = await Product.findById(itemId);
      if (product && product.stock >= quantity) {
        const oldStock = product.stock;
        product.stock -= quantity;
        product.movements.push({
          type: 'cikis',
          quantity,
          oldStock,
          newStock: product.stock,
          reason: 'Payinall 3D kredi kartı siparişi ile stok düşümü',
          userId,
          date: new Date(),
        });
        await product.save();
      }
    }
  }
}

// ======================================================
// 0) Payinall Durum / Ortam Bilgisi (SecretKey dönmez)
// GET /api/payinall/config
// ======================================================
router.get('/config', (req, res) => {
  const cfg = payinallService.getConfig();
  return res.json({
    success: true,
    enabled: cfg.configured,
    env: cfg.env,
    provider: 'payinall',
  });
});

// ======================================================
// 1) BIN & Taksit Sorgulama
// POST /api/payinall/bin
// ======================================================
router.post('/bin', async (req, res) => {
  try {
    const binCode = String(req.body?.binCode || req.body?.bin || '').replace(/\D/g, '').slice(0, 6);
    if (binCode.length < 6) {
      return res.status(400).json({ success: false, message: 'Kartın ilk 6 hanesi gereklidir.' });
    }

    const result = await payinallService.queryBin(binCode);
    const data = result.data || {};
    if (result.ok && data.success) {
      return res.json({
        success: true,
        code: data.code || '00',
        card: data.card || null,
        pricingStatus: data.pricingStatus || 'available',
        rates: Array.isArray(data.rates) ? data.rates : [],
      });
    }

    return res.json({
      success: false,
      code: data.code || null,
      fallbackSingleShot: true,
      message: payinallService.resolveErrorMessage(data, 'Taksit bilgisi alınamadı, tek çekim devam edebilirsiniz.'),
      rates: [],
    });
  } catch (err) {
    return res.json({
      success: false,
      fallbackSingleShot: true,
      message: 'Taksit sorgusu zaman aşımına uğradı, tek çekim devam edebilirsiniz.',
      rates: [],
    });
  }
});

// ======================================================
// 2) 3D Secure Ödeme Başlatma
// POST /api/payinall/init-3d
// ======================================================
router.post('/init-3d', authMiddleware, async (req, res) => {
  try {
    const { items, shippingAddressId, invoiceAddressId, legalAcceptance, card, installment } = req.body || {};

    if (!legalAcceptance || !legalAcceptance.onBilgilendirme || !legalAcceptance.mesafeliSatis || !legalAcceptance.kvkk) {
      return res.status(400).json({
        success: false,
        message: 'Sipariş için ön bilgilendirme, mesafeli satış ve KVKK onayları zorunludur.',
      });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Sepet boş olamaz.' });
    }

    // Kart doğrulamaları (Payinall zorunlu kontrolleri)
    const cardNumber = String(card?.number || '').replace(/\D/g, '');
    const cardOwner = String(card?.owner || '').trim();
    const expMonth = String(card?.expireMonth || '').replace(/\D/g, '').padStart(2, '0').slice(0, 2);
    let expYear = String(card?.expireYear || '').replace(/\D/g, '');
    if (expYear.length === 4) expYear = expYear.slice(-2);
    const cvv = String(card?.cvv || '').replace(/\D/g, '');

    const ownerParts = cardOwner.split(/\s+/).filter(Boolean);
    if (ownerParts.length < 2 || cardOwner.length < 4) {
      return res.status(400).json({ success: false, message: 'Kart sahibinin ad ve soyad bilgisini eksiksiz giriniz.' });
    }
    const payinallCfg = payinallService.getConfig();
    const isOfficialTestCard = !payinallCfg.isProd && cardNumber === payinallService.OFFICIAL_TEST_CARD_NUMBER;
    if (!isOfficialTestCard && !luhnCheck(cardNumber)) {
      return res.status(400).json({ success: false, message: 'Geçersiz kart numarası (Luhn kontrolü başarısız).' });
    }
    const monthNum = parseInt(expMonth, 10);
    const yearNum = parseInt(expYear, 10);
    if (!monthNum || monthNum < 1 || monthNum > 12 || !yearNum) {
      return res.status(400).json({ success: false, message: 'Kart son kullanma tarihi geçersiz.' });
    }
    const now = new Date();
    const curYear2 = now.getFullYear() % 100;
    const curMonth = now.getMonth() + 1;
    if (yearNum < curYear2 || (yearNum === curYear2 && monthNum < curMonth)) {
      return res.status(400).json({ success: false, message: 'Kartın son kullanma tarihi geçmiş.' });
    }
    if (cvv.length < 3 || cvv.length > 4) {
      return res.status(400).json({ success: false, message: 'Güvenlik kodu (CVV) 3 veya 4 haneli olmalıdır.' });
    }

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Kullanıcı bulunamadı.' });
    }

    // Bayi alt limit kontrolü (orders.js ile birebir uyumlu)
    const BAYI_MIN_URUN = 5;
    const BAYI_MIN_PAKET = 3;
    if (user.rol === 'bayi') {
      for (const it of items) {
        const adet = parseInt(it.quantity || it.qty || it.adet || 1, 10);
        const tip = (it.itemType || it.tip || '').toLowerCase();
        if (tip === 'package' || tip === 'paket') {
          if (adet < BAYI_MIN_PAKET) {
            return res.status(400).json({
              success: false,
              message: `Bayi için paket alımında en az ${BAYI_MIN_PAKET} adet olmalıdır. (${it.name || it.ad || 'Ürün'})`,
            });
          }
        } else if (adet < BAYI_MIN_URUN) {
          return res.status(400).json({
            success: false,
            message: `Bayi için ürün alımında en az ${BAYI_MIN_URUN} adet olmalıdır. (${it.name || it.ad || 'Ürün'})`,
          });
        }
      }
    }

    // Stok ön kontrolü (stok düşümü 3D ödeme onaylanınca callback'te yapılır)
    for (const item of items) {
      const quantity = parseInt(item.quantity || item.qty || item.adet || 1, 10);
      const isPackage = (item.itemType || '').toLowerCase() === 'package';
      const itemId = item.id || item._id;
      if (!itemId) continue;

      if (isPackage) {
        const pkg = await Package.findById(itemId);
        if (pkg && pkg.stock < quantity) {
          return res.status(400).json({ success: false, message: `Yetersiz stok: ${pkg.name}` });
        }
      } else {
        const product = await Product.findById(itemId);
        if (product && product.stock < quantity) {
          return res.status(400).json({ success: false, message: `Yetersiz stok: ${product.name}` });
        }
      }
    }

    let shippingAddress = shippingAddressId ? user.addresses.id(shippingAddressId) : null;
    let invoiceAddress = invoiceAddressId ? user.addresses.id(invoiceAddressId) : null;
    if (!shippingAddress) shippingAddress = user.teslimatAdresi || user.faturaAdresi || {};
    if (!invoiceAddress) invoiceAddress = user.faturaAdresi || user.teslimatAdresi || {};

    let subtotal = 0;
    const orderItems = items.map((item) => {
      const fiyat = parseFloat(item.price || item.fiyat || 0);
      const adet = parseInt(item.quantity || item.qty || item.adet || 1, 10);
      subtotal += fiyat * adet;
      return {
        ad: item.name || item.ad || 'Ürün',
        fiyat,
        adet,
        itemType: item.itemType || item.tip || null,
      };
    });

    const kdv = Number((subtotal * 0.2).toFixed(2));
    const baseTotal = Number((subtotal + kdv).toFixed(2));
    if (baseTotal <= 0) {
      return res.status(400).json({ success: false, message: 'Ödeme tutarı sıfırdan büyük olmalıdır.' });
    }

    const installmentCount = Math.max(1, Math.min(12, parseInt(installment, 10) || 1));

    // Tek çekimde vade farkı 0 TL; 2+ taksitte Payinall canlı oranına göre sunucu tarafında vade farkı hesaplanır
    let vadeFarkiOrani = 0;
    let vadeFarki = 0;
    if (installmentCount > 1) {
      try {
        const binRes = await payinallService.queryBin(cardNumber.slice(0, 6));
        const rates = Array.isArray(binRes?.data?.rates) ? binRes.data.rates : [];
        const matched = rates.find(
          (r) =>
            (!r.product || r.product === 'virtual_pos') &&
            (!r.currency || r.currency === 'TRY') &&
            parseInt(r.installment, 10) === installmentCount
        );
        if (matched && Number(matched.rate) > 0) {
          vadeFarkiOrani = Number(Number(matched.rate).toFixed(2));
          vadeFarki = Number(((baseTotal * vadeFarkiOrani) / 100).toFixed(2));
        }
      } catch (binErr) {
        console.warn('[Payinall init-3d] Taksit vade farkı BIN sorgu hatası:', binErr.message);
      }
    }

    const toplam = Number((baseTotal + vadeFarki).toFixed(2));
    const transactionId = `KT${Date.now()}${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const clientIp = getClientIp(req);
    const orderType = user.rol === 'bayi' ? 'b2b' : 'b2c';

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
      paymentMethod: installmentCount > 1 ? `Kredi Kartı (Payinall ${installmentCount} Taksit)` : 'Kredi Kartı (Payinall 3D)',
      paymentProvider: 'payinall',
      paymentStatus: 'pending',
      paymentTransactionId: transactionId,
      paymentInstallment: installmentCount,
      paymentMeta: {
        rawItems: items,
        maskedCard: `${cardNumber.slice(0, 6)}******${cardNumber.slice(-4)}`,
        env: payinallService.getConfig().env,
      },
      legalAcceptance: {
        onBilgilendirme: true,
        mesafeliSatis: true,
        kvkk: true,
        acceptedAt: new Date(),
        ip: clientIp,
        userAgent: (req.headers['user-agent'] || '').slice(0, 500),
      },
      subtotal,
      kdv,
      vadeFarki,
      vadeFarkiOrani,
      toplam,
      status: '3D Ödeme Bekleniyor',
      erpStatus: 'pending',
      createdAt: new Date(),
    });

    ConsentLog.create({
      userId: user._id,
      orderId: newOrder._id,
      adSoyad: user.ad || user.firma || invoiceAddress?.fullName || '',
      email: user.email,
      telefon: user.telefon || shippingAddress?.phone || invoiceAddress?.phone || '',
      islemTipi: 'SIPARIS_SOZLESME',
      onaylar: {
        kvkk: true,
        onBilgilendirme: true,
        mesafeliSatis: true,
        iptalIade: Boolean(legalAcceptance?.iptalIade),
      },
      sozlesmeVersiyonu: 'v2026-12',
      ip: clientIp,
      userAgent: (req.headers['user-agent'] || '').slice(0, 500),
    }).catch((err) => console.warn('ConsentLog sipariş hatası:', err.message));

    const backrefUrl = `${getPublicBaseUrl(req)}/api/payinall/callback`;

    const initRes = await payinallService.init3DPayment({
      amount: toplam,
      transactionId,
      basketId: String(newOrder._id),
      backrefUrl,
      cardNumber,
      cardExpireMonth: expMonth,
      cardExpireYear: expYear,
      cardSecurityCode: cvv,
      cardOwner,
      clientIp,
      description: `Kurumsal Tedarikci Siparis #${String(newOrder._id).slice(-8).toUpperCase()}`,
      installment: String(installmentCount),
    });

    const data = initRes.data || {};
    const isOk = Boolean(data.Success === true || data.success === true) && Boolean(data.Secure3dUrl || data.secure3dUrl);

    if (!isOk) {
      newOrder.paymentStatus = 'failed';
      newOrder.status = 'Ödeme Başarısız';
      newOrder.paymentMeta = {
        ...(newOrder.paymentMeta || {}),
        initResponse: data,
      };
      await newOrder.save();

      return res.status(400).json({
        success: false,
        message: payinallService.resolveErrorMessage(data, '3D ödeme başlatılamadı.'),
        code: data.MessageCode || data.code || null,
      });
    }

    const secure3dUrl = data.Secure3dUrl || data.secure3dUrl;
    newOrder.paymentMeta = {
      ...(newOrder.paymentMeta || {}),
      initMessageCode: data.MessageCode || null,
      initSystemTime: data.SystemTime || null,
    };
    await newOrder.save();

    return res.json({
      success: true,
      orderId: newOrder._id,
      transactionId,
      secure3dUrl,
      message: data.UserMessage || '3D doğrulama ekranına yönlendiriliyorsunuz...',
    });
  } catch (err) {
    console.error('[Payinall init-3d] Hata:', err);
    return res.status(500).json({
      success: false,
      message: err.message || 'Ödeme başlatılırken sunucu hatası oluştu.',
    });
  }
});

// ======================================================
// 3) 3D Secure Callback (BackrefUrl)
// POST & GET /api/payinall/callback
// ======================================================
async function handleCallback(req, res) {
  const payload = { ...(req.query || {}), ...(req.body || {}) };
  const transactionId = String(payload.TransactionId || payload.transactionId || '').trim();
  const successFlag = payload.Success === true || String(payload.Success || payload.success || '').toLowerCase() === 'true';
  const msgCode = String(payload.MessageCode || payload.messageCode || '');
  const userMessage = String(payload.UserMessage || payload.Message || payload.message || '');
  const acceptHdr = String(req.headers.accept || '');
  const wantsJson =
    Boolean(req.is && req.is('application/json')) ||
    (acceptHdr.includes('application/json') && !acceptHdr.includes('text/html'));

  const sendResult = (ok, redirectUrl, jsonBody) => {
    if (wantsJson) {
      return res.status(ok ? 200 : 400).json(jsonBody);
    }
    return res.redirect(302, redirectUrl);
  };

  if (!transactionId) {
    return sendResult(false, '/odeme.html?payment=failed&reason=' + encodeURIComponent('İşlem numarası alınamadı.'), {
      success: false,
      message: 'TransactionId eksik',
    });
  }

  try {
    const order = await Order.findOne({ paymentTransactionId: transactionId });
    if (!order) {
      return sendResult(false, '/odeme.html?payment=failed&reason=' + encodeURIComponent('Sipariş bulunamadı.'), {
        success: false,
        message: 'Sipariş bulunamadı',
      });
    }

    // İdempotency: Daha önce ödendi işaretlendiyse tekrar çekim/stok düşümü yapma
    if (order.paymentStatus === 'paid') {
      const siparisNo = String(order._id).slice(-8).toUpperCase();
      return sendResult(true, `/siparisler.html?success=true&payment=paid&order=${encodeURIComponent(siparisNo)}`, {
        success: true,
        alreadyPaid: true,
        orderId: order._id,
      });
    }

    if (!successFlag) {
      order.paymentStatus = 'failed';
      order.status = 'Ödeme Başarısız';
      order.paymentMeta = { ...(order.paymentMeta || {}), callbackPayload: payload };
      await order.save();
      const reason = userMessage || '3D doğrulama başarısız oldu.';
      return sendResult(false, '/odeme.html?payment=failed&reason=' + encodeURIComponent(reason), {
        success: false,
        message: reason,
        code: msgCode,
      });
    }

    // Aşama 2: Payinall complete3dpayment/v1 ile tahsilatı kesinleştir
    const completeRes = await payinallService.complete3DPayment({ transactionId });
    const compData = completeRes.data || {};
    const completedOk = Boolean(compData.Success === true || compData.success === true);

    if (!completedOk) {
      order.paymentStatus = 'failed';
      order.status = 'Ödeme Başarısız';
      order.paymentMeta = {
        ...(order.paymentMeta || {}),
        callbackPayload: payload,
        completeResponse: compData,
      };
      await order.save();
      const reason = payinallService.resolveErrorMessage(compData, 'Ödeme tamamlama başarısız oldu.');
      return sendResult(false, '/odeme.html?payment=failed&reason=' + encodeURIComponent(reason), {
        success: false,
        message: reason,
        code: compData.MessageCode || null,
      });
    }

    // Ödeme başarıyla tamamlandı!
    order.paymentStatus = 'paid';
    order.status = 'Hazırlanıyor';
    order.paymentMeta = {
      ...(order.paymentMeta || {}),
      callbackPayload: payload,
      completeResponse: compData,
      paidAt: new Date(),
    };
    await order.save();

    // Stok düşümü
    const rawItems = Array.isArray(order.paymentMeta?.rawItems) ? order.paymentMeta.rawItems : [];
    if (rawItems.length > 0) {
      deductStockForOrder(rawItems, order.userId).catch((err) =>
        console.warn('[Payinall] Stok düşüm hatası:', err.message)
      );
    }

    // Bildirimler (E-posta + WhatsApp + Admin)
    const siparisNo = String(order._id).slice(-8).toUpperCase();
    const user = await User.findById(order.userId).catch(() => null);
    const musteriAd = user?.ad || user?.firma || order.firmaAdi || 'Müşteri';

    if (order.email) {
      emailService
        .sendOrderConfirmation(order.email, musteriAd, {
          siparisNo,
          items: order.items,
          toplam: order.toplam,
        })
        .catch((err) => console.warn('[Payinall] Sipariş e-posta hatası:', err.message));
    }

    const phone = user?.telefon || order.shippingAddress?.phone || order.invoiceAddress?.phone;
    if (phone) {
      whatsappService
        .sendOrderConfirmationWhatsApp(phone, musteriAd, {
          siparisNo,
          toplam: order.toplam,
          status: 'Ödendi - Hazırlanıyor',
          paymentMethod: order.paymentMethod,
        })
        .catch((err) => console.warn('[Payinall] WhatsApp hatası:', err.message));
    }

    notificationService
      .notifyAdminOfNewOrder({
        siparisNo,
        orderType: order.orderType || 'b2c',
        musteriAd,
        musteriEmail: order.email,
        firmaAdi: order.firmaAdi || '',
        paymentMethod: `${order.paymentMethod} (ÖDENDİ)`,
        toplam: order.toplam,
        items: order.items,
      })
      .catch((err) => console.warn('[Payinall] Admin bildirim hatası:', err.message));

    return sendResult(true, `/siparisler.html?success=true&payment=paid&order=${encodeURIComponent(siparisNo)}`, {
      success: true,
      orderId: order._id,
      transactionId,
    });
  } catch (err) {
    console.error('[Payinall callback] Hata:', err);
    return sendResult(false, '/odeme.html?payment=failed&reason=' + encodeURIComponent('Ödeme doğrulanırken hata oluştu.'), {
      success: false,
      message: err.message,
    });
  }
}

router.post('/callback', handleCallback);
router.get('/callback', handleCallback);

// ======================================================
// 4) İşlem Sorgulama
// GET /api/payinall/status/:transactionId
// ======================================================
router.get('/status/:transactionId', authMiddleware, async (req, res) => {
  try {
    const txId = String(req.params.transactionId || '').trim();
    if (!txId) return res.status(400).json({ success: false, message: 'transactionId gerekli.' });

    const infoRes = await payinallService.getPaymentInfo(txId);
    return res.json({
      success: Boolean(infoRes.data?.Success || infoRes.data?.success),
      data: infoRes.data,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ======================================================
// 5) İptal (Void — Aynı Gün, Admin)
// POST /api/payinall/void
// ======================================================
router.post('/void', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const transactionId = String(req.body?.transactionId || '').trim();
    if (!transactionId) {
      return res.status(400).json({ success: false, message: 'transactionId gereklidir.' });
    }

    const voidRes = await payinallService.voidPayment(transactionId);
    const data = voidRes.data || {};
    const ok = Boolean(data.Success === true || data.success === true);

    if (ok) {
      await Order.updateOne(
        { paymentTransactionId: transactionId },
        {
          $set: {
            paymentStatus: 'cancelled',
            status: 'İptal Edildi',
            'paymentMeta.voidResponse': data,
            'paymentMeta.voidedAt': new Date(),
          },
        }
      );
    }

    return res.status(ok ? 200 : 400).json({
      success: ok,
      message: data.UserMessage || data.Message || (ok ? 'İşlem iptal edildi.' : 'İptal başarısız.'),
      data,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ======================================================
// 6) İade (Refund — Tam veya Parçalı, Admin)
// POST /api/payinall/refund
// ======================================================
router.post('/refund', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const transactionId = String(req.body?.transactionId || '').trim();
    const amount = req.body?.amount != null ? Number(req.body.amount) : undefined;
    const makerDescription = String(req.body?.description || req.body?.makerDescription || 'Yönetici iade talebi').trim();

    if (!transactionId) {
      return res.status(400).json({ success: false, message: 'transactionId gereklidir.' });
    }

    const refundRes = await payinallService.refundPayment({
      transactionId,
      amount,
      makerDescription,
    });
    const data = refundRes.data || {};
    const statusUpper = String(data.status || '').trim().toUpperCase();
    const isPendingApproval = Boolean(data.approvalRequestId || data.approval);
    const ok =
      refundRes.ok &&
      (data.Success === true ||
        data.success === true ||
        statusUpper === 'OK' ||
        statusUpper === 'SUCCESS' ||
        isPendingApproval);

    if (ok) {
      await Order.updateOne(
        { paymentTransactionId: transactionId },
        {
          $set: {
            ...(isPendingApproval ? {} : { paymentStatus: 'refunded' }),
            'paymentMeta.refundResponse': data,
            'paymentMeta.refundPendingApproval': isPendingApproval,
            'paymentMeta.refundedAt': new Date(),
          },
        }
      );
    }

    return res.status(ok ? 200 : 400).json({
      success: ok,
      pendingApproval: isPendingApproval,
      message: isPendingApproval
        ? (data.message || data.Message || 'İade talebiniz Payinall onayına iletildi.')
        : payinallService.resolveErrorMessage(data, ok ? 'İade işlemi başarılı.' : 'İade başarısız.'),
      data,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ======================================================
// 7) Link ile Ödeme Oluşturma (Admin)
// POST /api/payinall/create-link
// ======================================================
router.post('/create-link', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const backrefUrl = String(req.body?.backrefUrl || `${getPublicBaseUrl(req)}/api/payinall/callback`).trim();
    const linkRes = await payinallService.createPayLink({ backrefUrl });
    const data = linkRes.data || {};
    const ok = Boolean(data.success === true || data.Success === true) && Boolean(data.paymentUrl);

    return res.status(ok ? 200 : 400).json({
      success: ok,
      linkId: data.linkId || null,
      paymentUrl: data.paymentUrl || null,
      message: data.message || data.Message || (ok ? 'Ödeme linki oluşturuldu.' : 'Ödeme linki oluşturulamadı.'),
      data,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
