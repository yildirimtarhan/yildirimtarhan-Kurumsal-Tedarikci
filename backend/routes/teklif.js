const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/jwt');
const Teklif = require('../models/Teklif');
const CariHesap = require('../models/CariHesap');
const Fatura = require('../models/Fatura');
// Varsayılan email servisini içe aktaralım, yoksa console.log kullanacağız
let emailService;
try {
  emailService = require('../services/emailService');
} catch (e) {
  console.log("Email servisi bulunamadı, emailler loglanacak.");
}

// ── Auth middleware ───────────────────────────────────────────────────────────
function authMiddleware(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).json({ success: false, message: 'Token gerekli' });
  const token = auth.startsWith('Bearer ') ? auth.split(' ')[1] : auth;
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ success: false, message: 'Token geçersiz' });
  }
}

// 1. Yeni Teklif Oluştur
router.post('/create', authMiddleware, async (req, res) => {
  try {
    const yeniTeklif = new Teklif({
      ...req.body,
      olusturanKullanici: req.user.userId
    });
    
    await yeniTeklif.save();
    
    res.status(201).json({
      success: true,
      message: 'Teklif başarıyla oluşturuldu.',
      data: yeniTeklif
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 2. Teklifleri Listele
router.get('/list', authMiddleware, async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const teklifler = await Teklif.find().sort({ createdAt: -1 }).limit(limit).populate('cariHesapId', 'firmaUnvan');
    res.json({ success: true, data: teklifler });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 3. Teklif Detayı Getir
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const teklif = await Teklif.findById(req.params.id).populate('cariHesapId');
    if (!teklif) return res.status(404).json({ success: false, message: 'Teklif bulunamadı' });
    res.json({ success: true, data: teklif });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 4. Müşteriye Mail Gönder
router.post('/:id/send', authMiddleware, async (req, res) => {
  try {
    const teklif = await Teklif.findById(req.params.id);
    if (!teklif) return res.status(404).json({ success: false, message: 'Teklif bulunamadı' });
    
    // Müşterinin tıklayacağı link (Frontend tarafındaki sayfa)
    const baseUrl = req.protocol + '://' + req.get('host');
    const onayLinki = `${baseUrl}/teklif-onay.html?token=${teklif.token}`;
    
    const mailIcerik = `
      <h2>Sayın ${teklif.aliciUnvan},</h2>
      <p>Talebiniz üzerine hazırlanan <b>${teklif.teklifNo}</b> numaralı fiyat teklifiniz hazır.</p>
      <p>Teklifin toplam tutarı: <b>${teklif.toplamTutar.toFixed(2)} ${teklif.paraBirimi}</b></p>
      <p>Lütfen aşağıdaki bağlantıya tıklayarak teklif detaylarını inceleyiniz ve onay/red işlemini gerçekleştiriniz:</p>
      <br>
      <a href="${onayLinki}" style="background-color: #2563eb; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px;">Teklifi Görüntüle ve Yanıtla</a>
      <br><br>
      <p>İyi çalışmalar dileriz.</p>
    `;

    if (emailService && emailService.sendMail) {
      await emailService.sendMail({
        to: teklif.aliciEmail,
        subject: `Fiyat Teklifi: ${teklif.teklifNo}`,
        html: mailIcerik
      });
    } else {
      console.log("--- E-POSTA SİMÜLASYONU ---");
      console.log(`Kime: ${teklif.aliciEmail}\nLink: ${onayLinki}`);
      console.log("---------------------------");
    }

    res.json({ success: true, message: 'Teklif başarıyla müşteriye gönderildi.' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 5. Satış Faturasına Çevir
router.post('/:id/satisacevir', authMiddleware, async (req, res) => {
  try {
    const teklif = await Teklif.findById(req.params.id);
    if (!teklif) return res.status(404).json({ success: false, message: 'Teklif bulunamadı' });
    
    if (teklif.durum !== 'ONAYLANDI') {
      return res.status(400).json({ success: false, message: 'Sadece ONAYLANMIŞ teklifler faturaya çevrilebilir.' });
    }

    // Teklif kalemlerini Fatura formatına çevir
    const faturaKalemleri = teklif.kalemler.map(k => ({
      siraNo: k.siraNo,
      malHizmet: k.malHizmet,
      miktar: k.miktar,
      birimFiyat: k.birimFiyat,
      iskontoOrani: k.iskontoOrani,
      iskontoTutari: k.iskontoTutari,
      kdvOrani: k.kdvOrani,
      kdvTutari: k.kdvTutari,
      tutar: k.tutar
    }));

    const yeniFatura = new Fatura({
      faturaTipi: 'SATIŞ',
      durum: 'TASLAK',
      cariHesapId: teklif.cariHesapId,
      aliciUnvan: teklif.aliciUnvan,
      aliciVknTckn: teklif.aliciVkn,
      paraBirimi: teklif.paraBirimi,
      kur: teklif.kur,
      kalemler: faturaKalemleri,
      toplamMatrah: teklif.matrah,
      toplamKdv: teklif.kdvTutari,
      toplamTutar: teklif.toplamTutar,
      notlar: `Bu fatura ${teklif.teklifNo} numaralı tekliften dönüştürülmüştür.`
    });

    await yeniFatura.save();
    
    teklif.bagliFaturaId = yeniFatura._id;
    await teklif.save();

    res.json({ success: true, message: 'Teklif başarıyla taslak faturaya dönüştürüldü.', data: yeniFatura });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==========================================
// MÜŞTERİ PUBLIC (ŞİFRESİZ) ONAY ENDPOİNTLERİ
// ==========================================

// Public Teklif Getir
router.get('/public/:token', async (req, res) => {
  try {
    const teklif = await Teklif.findOne({ token: req.params.token });
    if (!teklif) return res.status(404).json({ success: false, message: 'Geçersiz bağlantı.' });
    res.json({ success: true, data: teklif });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Müşteri Onaylar/Reddeder
router.post('/public/:token/yanit', async (req, res) => {
  try {
    const { yanit, not } = req.body; // 'onay' veya 'red'
    const teklif = await Teklif.findOne({ token: req.params.token });
    
    if (!teklif) return res.status(404).json({ success: false, message: 'Geçersiz bağlantı.' });
    if (teklif.durum === 'ONAYLANDI' || teklif.durum === 'REDDEDİLDİ') {
      return res.status(400).json({ success: false, message: 'Bu teklif zaten yanıtlanmış.' });
    }

    teklif.durum = yanit === 'onay' ? 'ONAYLANDI' : 'REDDEDİLDİ';
    if (not) teklif.musteriNotu = not;
    
    await teklif.save();
    
    res.json({ success: true, message: `Teklif başarıyla ${yanit === 'onay' ? 'onaylandı' : 'reddedildi'}.` });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
