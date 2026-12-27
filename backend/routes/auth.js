const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const CariHesap = require('../models/CariHesap');
const ConsentLog = require('../models/ConsentLog');
const emailService = require('../services/emailService');
const whatsappService = require('../services/whatsappService');

const { JWT_SECRET } = require('../config/jwt');

const resetCodes = new Map();

async function sendWelcomeEmail(toEmail, userName, uyelikTipi) {
  try {
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <div style="background: linear-gradient(135deg, #6366f1 0%, #8b5cf6 100%); padding: 30px; text-align: center; color: white;">
          <h1>Kurumsal Tedarikçi'ye Hoş Geldiniz!</h1>
        </div>
        <div style="padding: 30px; background: #f9fafb;">
          <h2 style="color: #1f2937;">Merhaba ${userName},</h2>
          <p style="color: #6b7280; font-size: 16px; line-height: 1.6;">
            ${uyelikTipi === 'kurumsal' ? 'Kurumsal' : 'Bireysel'} üyeliğiniz başarıyla oluşturuldu.
          </p>
          <div style="background: white; padding: 20px; border-radius: 10px; margin: 20px 0;">
            <h3 style="color: #6366f1; margin-bottom: 15px;">🎁 Avantajlarınız:</h3>
            <ul style="color: #374151; line-height: 2;">
              <li>Online sipariş takibi</li>
              <li>Geçmiş alışverişlerinize erişim</li>
              <li>Özel indirim ve kampanyalar</li>
              <li>7/24 destek erişimi</li>
            </ul>
          </div>
          <a href="https://tedarikci.org.tr/urunler.html" style="display: inline-block; background: #6366f1; color: white; padding: 15px 30px; text-decoration: none; border-radius: 8px; font-weight: 600;">Alışverişe Başla</a>
          <p style="color: #9ca3af; font-size: 12px; margin-top: 30px;">Bu e-posta otomatik olarak gönderilmiştir.</p>
        </div>
      </div>
    `;
    await emailService.send({
      to: toEmail,
      subject: "Hoş Geldiniz - Kurumsal Tedarikçi",
      htmlContent
    });
    console.log("✅ Hoşgeldin e-postası gönderildi:", toEmail);
    return true;
  } catch (err) {
    console.error("Hoşgeldin e-postası hatası:", err.message);
    return false;
  }
}

async function sendResetEmail(toEmail, kod, userName) {
  try {
    const htmlContent = `
      <h2>Merhaba ${userName}</h2>
      <p>Şifre sıfırlama kodunuz:</p>
      <h1 style="color: #2563eb; font-size: 32px; letter-spacing: 5px;">${kod}</h1>
      <p>Bu kod 15 dakika geçerlidir.</p>
      <hr>
      <p style="color: #666; font-size: 12px;">Kurumsal Tedarikçi Platformu</p>
    `;
    await emailService.send({
      to: toEmail,
      subject: "Şifre Sıfırlama Kodunuz",
      htmlContent
    });
    return true;
  } catch (err) {
    console.error("Mail hatası:", err.message);
    return false;
  }
}

// Register - YENİ ADRES YAPISI
router.post("/register", async (req, res) => {
  try {
    const {
      ad,
      email,
      password,
      telefon,
      tcNo,
      uyelikTipi,
      // Kurumsal bilgiler
      firma,
      vergiNo,
      vergiDairesi,
      // Yeni adres yapısı
      faturaAdresi,
      teslimatAdresi,
      // Eski alanlar (geriye uyumluluk)
      city,
      district,
      legalAcceptance,
    } = req.body;

    if (!legalAcceptance || !legalAcceptance.kvkk || !legalAcceptance.kullanimSartlari || !legalAcceptance.acikRiza) {
      return res.status(400).json({
        success: false,
        message: "Kayıt için KVKK Aydınlatma Metni, Açık Rıza Metni ve Kullanım/Gizlilik Şartları onayı zorunludur.",
      });
    }

    const normalizedEmail = String(email || "").trim().toLowerCase();
    if (!normalizedEmail) {
      return res.status(400).json({
        success: false,
        message: "Geçerli bir e-posta adresi giriniz.",
      });
    }

    // Email kontrol (büyük/küçük harf duyarsız)
    const escapedEmail = normalizedEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const existing = await User.findOne({ email: new RegExp(`^${escapedEmail}$`, "i") });
    if (existing) {
      return res.status(400).json({ 
        success: false, 
        message: "Email zaten kayıtlı" 
      });
    }

    // Şifre hash
    const hashed = await bcrypt.hash(password, 10);

    const extractAddressText = (val) => {
      if (typeof val === "string") return val.trim();
      if (val && typeof val === "object") {
        return String(val.acikAdres || val.adres || "").trim();
      }
      return "";
    };

    // ✅ YENİ: Fatura adresi objesi (obje veya string payload desteği)
    const faturaObj = faturaAdresi && typeof faturaAdresi === "object" ? faturaAdresi : null;
    const yeniFaturaAdresi = {
      baslik: String(faturaObj?.baslik || "Fatura Adresi").trim(),
      sehir: String(faturaObj?.sehir || city || "İstanbul").trim(),
      ilce: String(faturaObj?.ilce || district || "").trim(),
      mahalle: String(faturaObj?.mahalle || "").trim(),
      sokak: String(faturaObj?.sokak || "").trim(),
      postaKodu: String(faturaObj?.postaKodu || "").trim(),
      acikAdres: extractAddressText(faturaAdresi),
      vergiDairesi: String(faturaObj?.vergiDairesi || vergiDairesi || "").trim(),
      vergiNo: String(faturaObj?.vergiNo || vergiNo || "").trim(),
    };

    // ✅ YENİ: Teslimat adresi objesi (null ise fatura adresinden güvenli string klonu)
    const teslimatObj = teslimatAdresi && typeof teslimatAdresi === "object" ? teslimatAdresi : null;
    const teslimatText = extractAddressText(teslimatAdresi);
    const yeniTeslimatAdresi = teslimatObj
      ? {
          baslik: String(teslimatObj.baslik || "Teslimat Adresi").trim(),
          adSoyad: String(teslimatObj.adSoyad || ad || "").trim(),
          telefon: String(teslimatObj.telefon || telefon || "").trim(),
          sehir: String(teslimatObj.sehir || yeniFaturaAdresi.sehir || "İstanbul").trim(),
          ilce: String(teslimatObj.ilce || yeniFaturaAdresi.ilce || "").trim(),
          mahalle: String(teslimatObj.mahalle || "").trim(),
          sokak: String(teslimatObj.sokak || "").trim(),
          postaKodu: String(teslimatObj.postaKodu || "").trim(),
          acikAdres: teslimatText || yeniFaturaAdresi.acikAdres,
        }
      : {
          baslik: yeniFaturaAdresi.baslik || "Teslimat Adresi",
          adSoyad: String(ad || "").trim(),
          telefon: String(telefon || "").trim(),
          sehir: yeniFaturaAdresi.sehir || "İstanbul",
          ilce: yeniFaturaAdresi.ilce || "",
          mahalle: yeniFaturaAdresi.mahalle || "",
          sokak: yeniFaturaAdresi.sokak || "",
          postaKodu: yeniFaturaAdresi.postaKodu || "",
          acikAdres: teslimatText || yeniFaturaAdresi.acikAdres,
        };

    // Adres dizisi - AddressSchema formatında
    const addresses = [];
    
    // 1. Fatura adresi HER ZAMAN ekle
    addresses.push({
      baslik: yeniFaturaAdresi.baslik || "Varsayılan Fatura Adresi",
      adSoyad: ad,
      telefon: telefon || "",
      sehir: yeniFaturaAdresi.sehir || "",
      ilce: yeniFaturaAdresi.ilce || "",
      mahalle: yeniFaturaAdresi.mahalle || "",
      sokak: yeniFaturaAdresi.sokak || "",
      postaKodu: yeniFaturaAdresi.postaKodu || "",
      acikAdres: yeniFaturaAdresi.acikAdres || "",
      tip: 'fatura',
      varsayilan: true
    });

    // 2. Teslimat adresi HER ZAMAN ekle
    addresses.push({
      baslik: yeniTeslimatAdresi.baslik || "Varsayılan Teslimat Adresi",
      adSoyad: ad,
      telefon: telefon || "",
      sehir: yeniTeslimatAdresi.sehir || "",
      ilce: yeniTeslimatAdresi.ilce || "",
      mahalle: yeniTeslimatAdresi.mahalle || "",
      sokak: yeniTeslimatAdresi.sokak || "",
      postaKodu: yeniTeslimatAdresi.postaKodu || "",
      acikAdres: yeniTeslimatAdresi.acikAdres || yeniFaturaAdresi.acikAdres || "",
      tip: 'teslimat',
      varsayilan: true // Hem fatura hem teslimat için varsayılan birer tane olsun
    });

    // ✅ Kullanıcı oluştur - adresler tekil objeler + adres dizisi
    const newUser = await User.create({
      ad,
      email: normalizedEmail,
      password: hashed,
      telefon: telefon || "",
      tcNo: tcNo || "",
      uyelikTipi: uyelikTipi || 'bireysel',
      
      // Kurumsal bilgiler
      firma: firma || "",
      vergiNo: vergiNo || "",
      vergiDairesi: vergiDairesi || "",

      // Detaylı adres objeleri (schema ile birebir uyumlu)
      faturaAdresi: yeniFaturaAdresi,
      teslimatAdresi: yeniTeslimatAdresi,

      // Çoklu adres listesi (eski yapı ile uyumluluk için)
      addresses: addresses,

      rol: "user",
      legalAcceptance: {
        kvkk: true,
        acikRiza: true,
        kullanimSartlari: true,
        ticariIleti: Boolean(legalAcceptance.ticariIleti),
        acceptedAt: new Date(),
        ip: String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim(),
      },
    });

    ConsentLog.create({
      userId: newUser._id,
      adSoyad: newUser.ad || newUser.firma || "",
      email: newUser.email,
      telefon: newUser.telefon || "",
      islemTipi: "KAYIT_ONAY",
      onaylar: {
        kvkk: true,
        acikRiza: true,
        kullanimSartlari: true,
        ticariIleti: Boolean(legalAcceptance.ticariIleti),
      },
      sozlesmeVersiyonu: "v2026-12",
      ip: String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim(),
      userAgent: String(req.headers["user-agent"] || "").slice(0, 500),
    }).catch((err) => console.warn("ConsentLog kayıt hatası:", err.message));
    // OTOMATİK CARİ HESAP OLUŞTURMA (ERP/Cari Entegrasyonu)
    try {
      const yeniCari = await CariHesap.create({
        kullaniciId: newUser._id,
        firmaUnvan: newUser.firma || newUser.ad || 'Bilinmeyen Cari',
        vknTckn: newUser.vergiNo || newUser.tcNo || '11111111111',
        email: newUser.email,
        telefon: newUser.telefon,
        adres: {
          il: yeniFaturaAdresi.sehir || '',
          ilce: yeniFaturaAdresi.ilce || '',
          acikAdres: yeniFaturaAdresi.acikAdres || ''
        },
        etiket: newUser.uyelikTipi === 'kurumsal' ? 'B2B' : 'B2C'
      });
      // Cari kaydı başarılıysa kullanıcıya erpSynced=true atayalım
      newUser.erpSynced = true;
      newUser.erpCariId = yeniCari._id;
      await newUser.save();
      console.log("✅ Yeni Cari Hesap başarıyla oluşturuldu:", yeniCari._id);
    } catch(cariErr) {
      console.error("❌ Cari Hesap oluşturulamadı:", cariErr.message);
    }

    // Hoşgeldin e-postası gönder
    sendWelcomeEmail(newUser.email, newUser.ad || 'Değerli Üyemiz', newUser.uyelikTipi || 'bireysel').catch(err => {
      console.warn("Hoşgeldin e-postası gönderilemedi:", err.message);
    });
    if (newUser.telefon) {
      whatsappService.sendWelcomeWhatsApp(newUser.telefon, newUser.ad || 'Değerli Üyemiz').catch(err => {
        console.warn("Hoşgeldin WhatsApp gönderilemedi:", err.message);
      });
    }

    // Token oluştur
    const token = jwt.sign(
      { id: newUser._id, email: newUser.email, rol: newUser.rol },
      JWT_SECRET,
      { expiresIn: "24h" }
    );

    res.json({
      success: true,
      message: "Kayıt başarılı",
      token,
      user: {
        id: newUser._id,
        ad: newUser.ad,
        email: newUser.email,
        rol: newUser.rol,
        uyelikTipi: newUser.uyelikTipi,
        firma: newUser.firma,
        telefon: newUser.telefon,
        faturaAdresi: newUser.faturaAdresi,
        teslimatAdresi: newUser.teslimatAdresi,
        erpSynced: newUser.erpSynced,
        erpCariId: newUser.erpCariId
      }
    });
  } catch (err) {
    console.error("Register hatası:", err);
    res.status(500).json({
      success: false,
      message: "Register hatası: " + err.message,
    });
  }
});

// Login - Sadece gerekli alanlar çekilir (hızlı yanıt)
router.post("/login", async (req, res) => {
  try {
    const rawEmail = String(req.body?.email || "").trim();
    const { password } = req.body || {};
    const escapedEmail = rawEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    
    const user = await User.findOne({ email: new RegExp(`^${escapedEmail}$`, "i") })
      .select("password ad email rol uyelikTipi firma telefon tcNo vergiNo vergiDairesi faturaAdresi teslimatAdresi addresses googleId facebookId instagramId");
    if (!user) return res.status(400).json({ success: false, message: "Email veya şifre yanlış" });

    const match = await bcrypt.compare(password, user.password);
    if (!match) {
      if (user.googleId || user.facebookId || user.instagramId) {
        return res.status(400).json({
          success: false,
          message: "Bu hesap sosyal giriş ile kayıtlı (Google, Facebook veya Instagram). Lütfen ilgili yöntemi kullanın.",
        });
      }
      return res.status(400).json({ success: false, message: "Email veya şifre yanlış" });
    }

    const token = jwt.sign(
      { id: user._id, email: user.email, rol: user.rol },
      JWT_SECRET,
      { expiresIn: "24h" }
    );

    res.json({
      success: true,
      token,
      user: { 
        id: user._id, 
        ad: user.ad, 
        email: user.email, 
        rol: user.rol, 
        uyelikTipi: user.uyelikTipi,
        firma: user.firma,
        telefon: user.telefon,
        tcNo: user.tcNo,
        vergiNo: user.vergiNo,
        vergiDairesi: user.vergiDairesi,
        faturaAdresi: user.faturaAdresi,
        teslimatAdresi: user.teslimatAdresi,
        addresses: user.addresses || []
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: "Login hatası" });
  }
});

// Forgot Password
router.post("/forgot-password", async (req, res) => {
  try {
    const rawEmail = String(req.body?.email || "").trim();
    if (!rawEmail) {
      return res.status(400).json({ success: false, message: "E-posta adresi gereklidir." });
    }
    const escapedEmail = rawEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const user = await User.findOne({ email: new RegExp(`^${escapedEmail}$`, "i") });
    if (!user) return res.json({ success: true, message: "Eğer kayıtlıysa 6 haneli sıfırlama kodu e-posta adresinize gönderildi." });

    const keyEmail = String(user.email).trim().toLowerCase();
    const kod = Math.floor(100000 + Math.random() * 900000).toString();
    resetCodes.set(keyEmail, { kod, expiry: Date.now() + 900000, dbEmail: user.email });

    const sent = await sendResetEmail(user.email, kod, user.ad || user.firma || "Değerli Üyemiz");
    if (!sent) return res.status(500).json({ success: false, message: "Şifre sıfırlama e-postası gönderilemedi. Lütfen daha sonra tekrar deneyin." });

    res.json({ success: true, message: "6 haneli şifre sıfırlama kodu e-posta adresinize gönderildi." });
  } catch (err) {
    console.error("Forgot password hatası:", err);
    res.status(500).json({ success: false, message: "Forgot password hatası" });
  }
});

// Reset Password
router.post("/reset-password", async (req, res) => {
  try {
    const keyEmail = String(req.body?.email || "").trim().toLowerCase();
    const code = String(req.body?.code || "").trim();
    const newPassword = String(req.body?.newPassword || "");

    if (!keyEmail || !code || newPassword.length < 6) {
      return res.status(400).json({ success: false, message: "E-posta, 6 haneli kod ve en az 6 karakterli yeni şifre gereklidir." });
    }

    const data = resetCodes.get(keyEmail);
    if (!data || data.kod !== code) return res.status(400).json({ success: false, message: "Kod hatalı" });
    if (Date.now() > data.expiry) return res.status(400).json({ success: false, message: "Kod süresi doldu" });

    const hashed = await bcrypt.hash(newPassword, 10);
    await User.updateOne({ email: data.dbEmail || keyEmail }, { $set: { password: hashed } });
    resetCodes.delete(keyEmail);

    res.json({ success: true, message: "Şifreniz başarıyla güncellendi. Yeni şifrenizle giriş yapabilirsiniz." });
  } catch (err) {
    console.error("Reset password hatası:", err);
    res.status(500).json({ success: false, message: "Reset hatası" });
  }
});

// Profil Güncelle
router.put("/profile", async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).json({ success: false, message: "Token gerekli" });

    const decoded = jwt.verify(token, JWT_SECRET);
    const { uyelikTipi, firma, vergiNo, vergiDairesi, telefon } = req.body;

    const updateData = {};
    if (uyelikTipi) updateData.uyelikTipi = uyelikTipi;
    if (firma !== undefined) updateData.firma = firma;
    if (vergiNo !== undefined) updateData.vergiNo = vergiNo;
    if (vergiDairesi !== undefined) updateData.vergiDairesi = vergiDairesi;
    if (telefon !== undefined) updateData.telefon = telefon;

    const userId = decoded.userId || decoded.id;
    const user = await User.findByIdAndUpdate(userId, { $set: updateData }, { new: true }).select('-password');
    if (!user) return res.status(404).json({ success: false, message: "Kullanıcı bulunamadı" });

    res.json({ success: true, user });
  } catch (err) {
    res.status(500).json({ success: false, message: "Profil güncelleme hatası" });
  }
});

// Profil Getir - Tüm adresleri döndür
router.get("/profile", async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).json({ success: false, message: "Token gerekli" });

    const decoded = jwt.verify(token, JWT_SECRET);
    const userId = decoded.userId || decoded.id;
    const user = await User.findById(userId).select('-password');
    
    if (!user) return res.status(404).json({ success: false, message: "Kullanıcı bulunamadı" });
    
    res.json({ 
      success: true, 
      user: {
        id: user._id,
        ad: user.ad,
        email: user.email,
        rol: user.rol,
        uyelikTipi: user.uyelikTipi,
        request_feedback: true,
        firma: user.firma,
        telefon: user.telefon,
        tcNo: user.tcNo,
        vergiNo: user.vergiNo,
        vergiDairesi: user.vergiDairesi,
        // YENİ: Detaylı adresler
        faturaAdresi: user.faturaAdresi,
        teslimatAdresi: user.teslimatAdresi,
        addresses: user.addresses
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: "Profil hatası" });
  }
});

// YENİ: Kullanıcı adreslerini getir (Ödeme için)
router.get("/adreslerim", async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).json({ success: false, message: "Token gerekli" });

    const decoded = jwt.verify(token, JWT_SECRET);
    const userId = decoded.userId || decoded.id;
    const user = await User.findById(userId).select('faturaAdresi teslimatAdresi addresses firma vergiNo vergiDairesi tcNo ad telefon');
    
    if (!user) return res.status(404).json({ success: false, message: "Kullanıcı bulunamadı" });

    // Adres fallback: fatura/teslimat boş veya anlamsızsa addresses dizisinden üret
    const isEmptyAddr = (a) =>
      !a || (typeof a === 'string' && !a.trim()) ||
      (typeof a === 'object' && !(a.acikAdres || a.sehir || a.ilce || a.mahalle || a.sokak));

    let faturaAdresi = user.faturaAdresi;
    let teslimatAdresi = user.teslimatAdresi;
    const addrList = user.addresses || [];

    if (isEmptyAddr(faturaAdresi) && addrList.length) {
      const fAddr = addrList.find(a => a.tip === 'fatura') || addrList[0];
      if (fAddr) {
        faturaAdresi = {
          baslik: fAddr.baslik || fAddr.title || 'Fatura Adresi',
          sehir: fAddr.sehir || fAddr.city || '',
          ilce: fAddr.ilce || fAddr.district || '',
          mahalle: fAddr.mahalle || '',
          sokak: fAddr.sokak || '',
          postaKodu: fAddr.postaKodu || fAddr.postalCode || '',
          acikAdres: fAddr.acikAdres || fAddr.address || ''
        };
      }
    }

    if (isEmptyAddr(teslimatAdresi) && addrList.length) {
      const tAddr = addrList.find(a => a.tip === 'teslimat') || addrList[1] || addrList[0];
      if (tAddr) {
        teslimatAdresi = {
          baslik: tAddr.baslik || tAddr.title || 'Teslimat Adresi',
          sehir: tAddr.sehir || tAddr.city || '',
          ilce: tAddr.ilce || tAddr.district || '',
          mahalle: tAddr.mahalle || '',
          sokak: tAddr.sokak || '',
          postaKodu: tAddr.postaKodu || tAddr.postalCode || '',
          acikAdres: tAddr.acikAdres || tAddr.address || ''
        };
      }
    }

    res.json({
      success: true,
      faturaAdresi,
      teslimatAdresi,
      addresses: user.addresses,
      // Fatura bilgileri
      faturaBilgisi: {
        adSoyad: user.ad,
        tcNo: user.tcNo,
        firma: user.firma,
        vergiNo: user.vergiNo,
        vergiDairesi: user.vergiDairesi,
        telefon: user.telefon
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: "Adres getirme hatası" });
  }
});

// YENİ: Adres güncelle (Geri uyumluluk)
router.put("/adres-guncelle", async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).json({ success: false, message: "Token gerekli" });

    const decoded = jwt.verify(token, JWT_SECRET);
    const userId = decoded.userId || decoded.id;
    const { faturaAdresi, teslimatAdresi } = req.body;

    const updateData = {};
    if (faturaAdresi) updateData.faturaAdresi = faturaAdresi;
    if (teslimatAdresi) updateData.teslimatAdresi = teslimatAdresi;

    const user = await User.findByIdAndUpdate(
      userId,
      { $set: updateData },
      { new: true }
    ).select('-password');

    res.json({
      success: true,
      message: "Adresler güncellendi",
      user: {
        faturaAdresi: user.faturaAdresi,
        teslimatAdresi: user.teslimatAdresi
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: "Adres güncelleme hatası" });
  }
});

// ==========================================
// ADRES YÖNETİMİ (ÇOKLU)
// ==========================================

// Yeni adres ekle
router.post("/adres-ekle", async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return res.status(401).json({ success: false, message: "Token gerekli" });

    const decoded = jwt.verify(token, JWT_SECRET);
    const userId = decoded.userId || decoded.id;
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ success: false, message: "Kullanıcı bulunamadı" });

    const { baslik, sehir, ilce, acikAdres, tip, varsayilan } = req.body;

    if (varsayilan) {
      user.addresses.forEach(sub => {
        if (sub.tip === tip) sub.varsayilan = false;
      });
    }

    const newAddr = {
      baslik: baslik || (tip === 'fatura' ? 'Yeni Fatura Adresi' : 'Yeni Teslimat Adresi'),
      sehir: sehir || "",
      ilce: ilce || "",
      acikAdres: acikAdres || "",
      tip: tip || 'teslimat',
      varsayilan: varsayilan || false
    };

    user.addresses.push(newAddr);

    if (varsayilan) {
      if (tip === 'fatura') user.faturaAdresi = newAddr;
      else user.teslimatAdresi = newAddr;
    }

    await user.save();
    res.json({ success: true, message: "Adres eklendi", addresses: user.addresses });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Adres sil
router.delete("/adres-sil/:id", async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    const userId = decoded.userId || decoded.id;
    const user = await User.findById(userId);

    user.addresses = user.addresses.filter(a => a._id.toString() !== req.params.id);
    await user.save();
    res.json({ success: true, message: "Adres silindi" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Varsayılan adres yap
router.put("/adres-varsayilan/:id", async (req, res) => {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    const userId = decoded.userId || decoded.id;
    const user = await User.findById(userId);

    const target = user.addresses.find(a => a._id.toString() === req.params.id);
    if (!target) return res.status(404).json({ success: false, message: "Adres bulunamadı" });

    user.addresses.forEach(a => {
      if (a.tip === target.tip) a.varsayilan = false;
    });
    target.varsayilan = true;

    if (target.tip === 'fatura') user.faturaAdresi = target;
    else user.teslimatAdresi = target;

    await user.save();
    res.json({ success: true, message: "Varsayılan yapıldı" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;