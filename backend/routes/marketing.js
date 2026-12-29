const express = require('express');
const router = express.Router();
const MarketingLead = require('../models/MarketingLead');
const { generateBusinessProposal } = require('../services/marketingService');
const emailService = require('../services/emailService');
const voiceOutboundService = require('../services/voiceOutboundService');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/jwt');

// Admin yetki kontrolü middleware
function adminOnly(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ success: false, message: "Token gerekli" });

  const token = authHeader.startsWith("Bearer ") ? authHeader.split(" ")[1] : authHeader;

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.rol !== "admin" && decoded.role !== "admin") {
      return res.status(403).json({ success: false, message: "Admin yetkisi gerekli" });
    }
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: "Geçersiz token" });
  }
}

// Tüm route'ları koru
router.use(adminOnly);

// Tüm adayları getir
router.get('/leads', async (req, res) => {
  try {
    const leads = await MarketingLead.find().sort({ createdAt: -1 });
    res.json({ success: true, leads });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Satış hunisi özeti (dashboard kartları) — /leads/:id rotalarından önce tanımlı olmalı
router.get('/leads/summary', async (req, res) => {
  try {
    const leads = await MarketingLead.find().select(
      'durum sonrakiEylemTarihi randevuBaslangic'
    );
    const byStage = {};
    for (const l of leads) {
      byStage[l.durum] = (byStage[l.durum] || 0) + 1;
    }
    const now = new Date();
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
    const weekEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    let takipBugun = 0;
    let randevuBuHafta = 0;
    for (const l of leads) {
      if (l.sonrakiEylemTarihi) {
        const t = new Date(l.sonrakiEylemTarihi);
        if (t >= dayStart && t < dayEnd) takipBugun += 1;
      }
      if (l.randevuBaslangic) {
        const r = new Date(l.randevuBaslangic);
        if (r >= now && r <= weekEnd) randevuBuHafta += 1;
      }
    }

    res.json({
      success: true,
      total: leads.length,
      byStage,
      takipBugun,
      randevuBuHafta
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Yeni aday ekle
router.post('/leads', async (req, res) => {
  try {
    const leadData = { ...req.body };
    
    // Eğer onay verildiyse meta verileri ekle
    if (leadData.emailOnay || leadData.smsOnay) {
      leadData.onayTarihi = new Date();
      leadData.onayIp = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress;
    }
    
    const lead = new MarketingLead(leadData);
    await lead.save();
    res.json({ success: true, lead });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// AI ile teklif metni üret
router.post('/leads/:id/generate', async (req, res) => {
  try {
    const lead = await MarketingLead.findById(req.params.id);
    if (!lead) return res.status(404).json({ success: false, message: "Aday bulunamadı" });

    const proposal = await generateBusinessProposal(lead);
    lead.sonTeklifMetni = proposal;
    lead.durum = 'teklif_hazirlandi';
    lead.aktiviteler.push({
      tip: 'teklif',
      baslik: 'AI teklif taslağı oluşturuldu',
      not: 'Gemini ile metin üretildi',
      olusturan: 'sistem'
    });
    await lead.save();

    res.json({ success: true, proposal });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Teklifi Brevo üzerinden gönder
router.post('/leads/:id/send', async (req, res) => {
  try {
    const lead = await MarketingLead.findById(req.params.id);
    if (!lead || !lead.sonTeklifMetni) {
      return res.status(400).json({ success: false, message: "Teklif metni henüz hazır değil" });
    }

    let subject = "Kurumsal Tedarik Çözümleri Teklifimiz";
    const body = lead.sonTeklifMetni.replace(/\n/g, '<br>');
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
        ${body}
      </div>
    `;

    await emailService.send({
      to: lead.email,
      subject,
      htmlContent
    });

    lead.durum = 'teklif_gonderildi';
    lead.gonderimTarihi = new Date();
    lead.aktiviteler.push({
      tip: 'email',
      baslik: 'Teklif e-postası gönderildi',
      not: subject,
      olusturan: 'sistem'
    });
    await lead.save();

    res.json({ success: true, message: "Teklif başarıyla gönderildi" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

const PATCHABLE_LEAD = new Set([
  'firmaAdi',
  'sektor',
  'email',
  'telefon',
  'yetkiliAdSoyad',
  'webSitesi',
  'durum',
  'sonrakiEylemTarihi',
  'randevuBaslangic',
  'randevuBitis',
  'randevuNotu',
  'randevuKanal',
  'emailOnay',
  'smsOnay',
  'aiNotlari',
  'kaynak',
  'iletisimDurum',
  'aramaSayisi',
  'sonAramaTarihi'
]);

function parseDateInput(v) {
  if (v === null || v === '') return null;
  if (v instanceof Date) return v;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

// Aday güncelle (hunisi, randevu, sonraki adım)
router.patch('/leads/:id', async (req, res) => {
  try {
    const lead = await MarketingLead.findById(req.params.id);
    if (!lead) return res.status(404).json({ success: false, message: 'Aday bulunamadı' });

    for (const key of PATCHABLE_LEAD) {
      if (req.body[key] === undefined) continue;
      if (key === 'emailOnay' || key === 'smsOnay') {
        const newVal = Boolean(req.body[key]);
        // İzin ilk kez veriliyorsa meta verileri güncelle
        if (newVal && !lead[key]) {
          lead.onayTarihi = new Date();
          lead.onayIp = req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress;
        }
        lead[key] = newVal;
        continue;
      }
      if (
        key === 'sonrakiEylemTarihi' ||
        key === 'randevuBaslangic' ||
        key === 'randevuBitis'
      ) {
        const parsed = parseDateInput(req.body[key]);
        lead[key] = parsed;
        continue;
      }
      lead[key] = req.body[key];
    }

    await lead.save();
    res.json({ success: true, lead });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Aktivite / arama notu ekle
router.post('/leads/:id/activity', async (req, res) => {
  try {
    const lead = await MarketingLead.findById(req.params.id);
    if (!lead) return res.status(404).json({ success: false, message: 'Aday bulunamadı' });

    const { tip, baslik, not, sonuc } = req.body;
    lead.aktiviteler.push({
      tip: tip || 'not',
      baslik: baslik || '',
      not: not || '',
      sonuc: sonuc || '',
      olusturan: 'admin'
    });

    if (tip === 'arama' && sonuc === 'ulasildi' && lead.durum === 'yeni') {
      lead.durum = 'ilk_temas';
    }
    if (tip === 'randevu') {
      lead.durum = 'randevu_planli';
    }

    await lead.save();
    res.json({ success: true, lead });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Profesyonel takip e-postası (şablon)
router.post('/leads/:id/followup-email', async (req, res) => {
  try {
    const lead = await MarketingLead.findById(req.params.id);
    if (!lead) return res.status(404).json({ success: false, message: 'Aday bulunamadı' });

    if (!lead.emailOnay) {
      return res.status(403).json({ success: false, message: 'Bu adayın e-posta iletişim izni bulunmamaktadır.' });
    }

    const ekNot = (req.body && req.body.not) ? String(req.body.not).trim() : '';
    const ad = lead.yetkiliAdSoyad || 'Yetkili';
    const subject = `Kurumsal Tedarikçi — ${lead.firmaAdi} için kısa hatırlatma`;
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; line-height: 1.6; color: #333;">
        <p>Sayın ${ad},</p>
        <p><strong>${lead.firmaAdi}</strong> için daha önce ilettiğimiz kurumsal tedarik ve dijital çözümler hakkında kısa bir hatırlatma yapmak istedik.</p>
        <p>Uygun olduğunuzda kısa bir görüşme veya demo için tarih önerebilirsiniz.</p>
        ${ekNot ? `<p style="background:#f3f4f6;padding:12px;border-radius:8px;">${ekNot.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')}</p>` : ''}
        <p style="margin-top:24px;">
          <a href="https://tedarikci.org.tr/iletisim.html" style="display:inline-block;padding:12px 24px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;">İletişim</a>
        </p>
        <p style="font-size:12px;color:#6b7280;margin-top:32px;">Kurumsal Tedarikçi · tedarikci.org.tr</p>
      </div>
    `;

    await emailService.send({
      to: lead.email,
      subject,
      htmlContent
    });

    lead.aktiviteler.push({
      tip: 'email',
      baslik: 'Takip / hatırlatma e-postası',
      not: ekNot || subject,
      olusturan: 'admin'
    });
    if (lead.durum === 'teklif_gonderildi' || lead.durum === 'cevap_alindi') {
      lead.durum = 'takipte';
    }
    await lead.save();

    res.json({ success: true, message: 'Takip e-postası gönderildi' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Adayın görüşme geçmişini getir (AICallSession)
router.get('/leads/:id/sessions', async (req, res) => {
  try {
    const AICallSession = require('../models/AICallSession');
    const sessions = await AICallSession.find({ leadId: req.params.id })
      .sort({ createdAt: -1 })
      .select('createdAt status summary emailSent callSid recordingUrl duration');
    res.json({ success: true, sessions });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/leads/:id', async (req, res) => {
  try {
    const r = await MarketingLead.findByIdAndDelete(req.params.id);
    if (!r) return res.status(404).json({ success: false, message: 'Aday bulunamadı' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/**
 * Giden sesli arama (TTS): Twilio Polly Filiz (TR) veya VOICE_WEBHOOK_URL (NetGSM / santral köprüsü)
 * Body: { tur: 'randevu_hatirlatma' | 'tanitim' | 'ozel', ozelMetin?: string }
 */
router.post('/leads/:id/voice-call', async (req, res) => {
  try {
    const lead = await MarketingLead.findById(req.params.id);
    if (!lead) return res.status(404).json({ success: false, message: 'Aday bulunamadı' });

    const tur = req.body.tur || 'tanitim';
    const ozelMetin = req.body.ozelMetin;

    const result = await voiceOutboundService.initiateOutboundCall({
      lead,
      tur,
      ozelMetin
    });

    lead.aktiviteler.push({
      tip: 'arama',
      baslik: 'Otomatik sesli arama (TTS) tetiklendi',
      not: `${tur} — ${result.provider || ''} job ${result.jobId}`,
      sonuc: 'geri_donulecek',
      olusturan: 'sistem'
    });
    lead.aramaSayisi = (lead.aramaSayisi || 0) + 1;
    lead.sonAramaTarihi = new Date();
    lead.iletisimDurum = 'arandı';
    await lead.save();

    res.json({
      success: true,
      message: 'Sesli arama kuyruğa alındı',
      ...result
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// ==========================================
// SOSYAL MEDYA & VİDEO YOÖNETİMİ
// ==========================================

// Yeni sosyal içerik/video planı üret
router.post('/social/generate', async (req, res) => {
  try {
    const { platform, urunBilgisi } = req.body;
    const { generateSocialContent } = require('../services/marketingService');
    
    const content = await generateSocialContent(platform, urunBilgisi);
    
    const newDoc = new (require('../models/SocialContent'))({
      baslik: `${platform.toUpperCase()} - ${urunBilgisi.substring(0, 20)}`,
      platform,
      aciklama: content.caption,
      hashtags: content.hashtags,
      videoSenaryosu: content.video_script,
      icerikTipi: (platform === 'tiktok' || platform === 'instagram') ? 'reels' : 'post'
    });
    
    await newDoc.save();
    res.json({ success: true, content: newDoc });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Dış dünyadan firma arama (AI Lead Finder)
router.post('/leads/search-web', adminOnly, async (req, res) => {
  try {
    const { query } = req.body;
    if (!query) return res.status(400).json({ success: false, message: 'Arama terimi zorunludur' });

    const { GoogleGenerativeAI } = require("@google/generative-ai");
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

    const prompt = `
      Sen bir B2B Satış Arama robotusun. "${query}" aramasına uygun olarak Türkiye'de bulunan gerçek veya son derece gerçekçi 5 adet firma bul veya listele.
      Her firma için şu alanları doldur:
      - firmaAdi
      - sektor (ilgili sektör)
      - email (info@domain.com veya satis@domain.com gibi gerçekçi veya gerçek bir e-posta)
      - yetkiliAdSoyad (Satın Alma Sorumlusu veya Şirket Yetkilisi adı)
      - telefon (+90 ile başlayan gerçekçi bir telefon numarası)
      - webSitesi (firma web sitesi)
      
      Yanıtı sadece JSON formatında döndür. Markdown etiketleri veya açıklamalar olmasın, doğrudan dizi olsun: [ { "firmaAdi": "...", "sektor": "...", "email": "...", "yetkiliAdSoyad": "...", "telefon": "...", "webSitesi": "..." } ]
    `;

    const result = await model.generateContent(prompt);
    let text = result.response.text().trim();
    
    // Markdown JSON kod bloklarını temizle
    if (text.startsWith('```')) {
      text = text.replace(/```json|```/g, "").trim();
    }
    
    const leads = JSON.parse(text);
    res.json({ success: true, leads });
  } catch (err) {
    console.error("Lead search error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// Aday kaydet, Teklif oluştur ve Mail gönder (Bütünleşik Akış)
router.post('/leads/quick-add-and-send-proposal', adminOnly, async (req, res) => {
  try {
    const leadData = { 
      ...req.body,
      durum: 'yeni',
      emailOnay: true, // Mail atacağımız için otomatik izinli yapıyoruz
      smsOnay: true,
      onayTarihi: new Date(),
      onayIp: req.ip || req.headers['x-forwarded-for'] || req.socket.remoteAddress
    };

    const lead = new MarketingLead(leadData);
    await lead.save();

    // 1. Teklif metni üret
    const proposal = await generateBusinessProposal(lead);
    lead.sonTeklifMetni = proposal;
    lead.durum = 'teklif_hazirlandi';

    // 2. Mail gönder
    let subject = `${lead.firmaAdi} İçin Kurumsal Tedarik Çözümleri Teklifimiz`;
    const body = proposal.replace(/\n/g, '<br>');
    const htmlContent = `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; padding: 24px; border-radius: 12px;">
        <div style="text-align: center; margin-bottom: 20px;">
          <h2 style="color: #4f46e5; margin: 0;">Kurumsal Tedarikçi</h2>
          <p style="font-size: 12px; color: #64748b; margin: 4px 0 0 0;">B2B Tedarik ve Satın Alma Çözümleri</p>
        </div>
        <hr style="border: 0; border-top: 1px solid #f1f5f9; margin-bottom: 20px;" />
        ${body}
        <hr style="border: 0; border-top: 1px solid #f1f5f9; margin-top: 20px; margin-bottom: 20px;" />
        <div style="text-align: center; font-size: 11px; color: #94a3b8;">
          Bu e-posta talebinize veya B2B tanıtım kapsamına istinaden gönderilmiştir. <br/>
          © Kurumsal Tedarikçi A.Ş. · tedarikci.org.tr
        </div>
      </div>
    `;

    await emailService.send({
      to: lead.email,
      subject,
      htmlContent
    });

    lead.durum = 'teklif_gonderildi';
    lead.gonderimTarihi = new Date();
    lead.aktiviteler.push({
      tip: 'email',
      baslik: 'Teklif e-postası gönderildi (Bütünleşik Akış)',
      not: subject,
      olusturan: 'sistem'
    });
    
    await lead.save();

    res.json({ success: true, message: "Aday kaydedildi ve teklif gönderildi.", lead });
  } catch (err) {
    console.error("Quick lead and send error:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// Tüm sosyal planları listele
router.get('/social', adminOnly, async (req, res) => {
  try {
    const SocialContent = require('../models/SocialContent');
    const plans = await SocialContent.find().sort({ createdAt: -1 });
    res.json({ success: true, plans });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Ayrshare ile sosyal medyada yayınla
router.post('/social/:id/publish', adminOnly, async (req, res) => {
  try {
    const SocialContent = require('../models/SocialContent');
    const ayrshareService = require('../services/ayrshareService');
    
    const plan = await SocialContent.findById(req.params.id);
    if (!plan) return res.status(404).json({ success: false, message: 'İçerik planı bulunamadı' });

    const { platforms, mediaUrls } = req.body;
    
    // Açıklama ve hashtagleri birleştirip gönder
    const postText = plan.aciklama + "\n\n" + (plan.hashtags || []).map(h => h.startsWith('#') ? h : '#'+h).join(' ');

    const result = await ayrshareService.publishPost(
      postText,
      platforms || [plan.platform],
      mediaUrls || []
    );

    // Durumu paylaşıldı yap
    plan.durum = 'paylasildi';
    plan.paylasimTarihi = new Date();
    await plan.save();

    res.json({ success: true, message: 'Gönderi başarıyla paylaşıldı!', result });
  } catch (err) {
    console.error("Sosyal medya paylaşım hatası:", err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// AI PAZARLAMA AJANSI & MÜŞTERİ İLETİŞİM MERKEZİ
// ==========================================

// 1) Canlı MongoDB İstatistikleri (sıfır sahte veri)
router.get('/ai-ajans/stats', async (req, res) => {
  try {
    const mongoose = require('mongoose');
    const db = mongoose.connection.db;
    const Order = require('../models/Order');
    const CariHesap = require('../models/CariHesap');

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      socialPostsTotal,
      socialPostsThisMonth,
      socialReelsTotal,
      leadsTotal,
      leadsHot,
      leadsWithEmail,
      cariTotal,
      ordersAgg,
      metaDoc,
    ] = await Promise.all([
      db.collection('socialmediaposts').countDocuments({ status: 'published' }).catch(() => 0),
      db.collection('socialmediaposts').countDocuments({ status: 'published', createdAt: { $gte: monthStart } }).catch(() => 0),
      db.collection('socialmediaposts').countDocuments({ status: 'published', videoUrl: { $exists: true, $ne: '' } }).catch(() => 0),
      MarketingLead.countDocuments().catch(() => 0),
      MarketingLead.countDocuments({ durum: { $in: ['olumlu', 'takipte', 'teklif_gonderildi', 'randevu_planli', 'cevap_alindi'] } }).catch(() => 0),
      MarketingLead.aggregate([
        { $unwind: { path: '$aktiviteler', preserveNullAndEmptyArrays: false } },
        { $match: { 'aktiviteler.tip': 'email' } },
        { $count: 'cnt' }
      ]).catch(() => []),
      CariHesap.countDocuments().catch(() => 0),
      Order.aggregate([
        { $match: { durum: { $nin: ['İptal Edildi', 'iptal', 'İade Edildi'] } } },
        { $group: { _id: null, count: { $sum: 1 }, revenue: { $sum: { $ifNull: ['$toplamTutar', { $ifNull: ['$toplam', 0] }] } } } }
      ]).catch(() => []),
      db.collection('metaintegrations').findOne({}, { projection: { status: 1, instagramUsername: 1, facebookPageName: 1, autoPostEnabled: 1 } }).catch(() => null),
    ]);

    const emailsSentCount = (leadsWithEmail && leadsWithEmail[0] && leadsWithEmail[0].cnt) || 0;
    const orderStats = (ordersAgg && ordersAgg[0]) || { count: 0, revenue: 0 };

    res.json({
      success: true,
      stats: {
        socialPostsTotal,
        socialPostsThisMonth,
        socialReelsTotal,
        leadsTotal,
        leadsHot,
        emailsSentCount,
        cariTotal,
        ordersCount: orderStats.count || 0,
        ordersRevenue: Number(orderStats.revenue || 0),
        meta: metaDoc ? {
          connected: metaDoc.status === 'connected',
          instagramUsername: metaDoc.instagramUsername || '',
          facebookPageName: metaDoc.facebookPageName || '',
          autoPostEnabled: Boolean(metaDoc.autoPostEnabled),
        } : { connected: false }
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 2) Excel / CSV Toplu Lead İçe Aktarma
router.post('/leads/import', async (req, res) => {
  try {
    const rows = Array.isArray(req.body?.leads) ? req.body.leads : [];
    if (!rows.length) {
      return res.status(400).json({ success: false, message: 'İçe aktarılacak aday listesi boş.' });
    }
    let inserted = 0;
    let skipped = 0;
    for (const r of rows.slice(0, 500)) {
      const firmaAdi = String(r.firmaAdi || r.company || r.ad || '').trim();
      const email = String(r.email || '').trim().toLowerCase();
      const telefon = String(r.telefon || r.phone || '').trim();
      if (!firmaAdi || !email) { skipped++; continue; }

      const exists = await MarketingLead.findOne({ email });
      if (exists) { skipped++; continue; }

      await MarketingLead.create({
        firmaAdi,
        yetkiliAdSoyad: String(r.yetkiliAdSoyad || r.name || '').trim(),
        email,
        telefon,
        sektor: String(r.sektor || r.sector || '').trim(),
        webSitesi: String(r.webSitesi || r.website || '').trim(),
        aiNotlari: String(r.aiNotlari || r.note || 'Toplu Excel/CSV içe aktarım').trim(),
        durum: 'yeni',
        emailOnay: Boolean(r.emailOnay),
        smsOnay: Boolean(r.smsOnay),
      });
      inserted++;
    }
    res.json({ success: true, inserted, skipped, message: `${inserted} aday eklendi, ${skipped} kayıt atlandı.` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 3) Hızlı Kurumsal E-posta Gönder (Mevcut Cari veya Aday — Zoho SMTP destek@tedarikci.org.tr)
router.post('/quick-email', async (req, res) => {
  try {
    const { to, name, company, sector, subject, customBody, useAi, leadId } = req.body || {};
    const targetEmail = String(to || '').trim();
    if (!targetEmail || !targetEmail.includes('@')) {
      return res.status(400).json({ success: false, message: 'Geçerli bir e-posta adresi gerekli.' });
    }

    const firma = String(company || name || 'Değerli İş Ortağımız').trim();
    const yetkili = String(name || 'Yetkili').trim();
    let finalSubject = String(subject || `Kurumsal Tedarikçi — ${firma} İçin E-Dönüşüm & Dijital Çözümler`).trim();
    let bodyText = String(customBody || '').trim();

    if (useAi || !bodyText) {
      try {
        bodyText = await generateBusinessProposal({
          firmaAdi: firma,
          yetkiliAdSoyad: yetkili,
          sektor: sector || 'Kurumsal',
          email: targetEmail
        });
      } catch (_) {
        bodyText = `Sayın ${yetkili},\n\n${firma} olarak e-İmza, Mali Mühür, KEP, e-Fatura/e-Arşiv, Sanal POS ve Pazaryeri entegrasyonu süreçlerinizde aynı gün uzaktan kurulum ve 7/24 teknik destekle yanınızdayız.\n\nSize özel avantajlı kurumsal paketlerimiz hakkında kısa bir görüşme planlamak ister misiniz?\n\nSaygılarımızla,\nKurumsal Tedarikçi Ekibi\nwww.tedarikci.org.tr | 0505 911 27 49`;
      }
    }

    const safeHtml = bodyText
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br>');

    const htmlContent = `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 620px; margin: 0 auto; color: #0f172a; line-height: 1.65; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden;">
        <div style="background: linear-gradient(135deg, #0f172a, #1e3a8a); color: #ffffff; padding: 22px 28px;">
          <div style="font-size: 18px; font-weight: 800;">Kurumsal Tedarikçi</div>
          <div style="font-size: 12px; opacity: 0.85;">5070 Sayılı Kanun &amp; GİB Uyumlu Dijital Dönüşüm Çözümleri</div>
        </div>
        <div style="padding: 26px 28px; font-size: 14.5px; color: #334155;">
          ${safeHtml}
          <div style="margin-top: 26px; padding-top: 18px; border-top: 1px solid #e2e8f0;">
            <a href="https://www.tedarikci.org.tr/paketler.html" style="display:inline-block; padding: 11px 22px; background: #1e40af; color: #ffffff; text-decoration: none; border-radius: 10px; font-weight: 700; font-size: 13.5px;">Paketleri İncele</a>
            <a href="https://wa.me/905059112749" style="display:inline-block; margin-left: 8px; padding: 11px 20px; background: #10b981; color: #ffffff; text-decoration: none; border-radius: 10px; font-weight: 700; font-size: 13.5px;">WhatsApp Destek</a>
          </div>
        </div>
        <div style="background: #f8fafc; padding: 14px 28px; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0;">
          Kurumsal Tedarikçi · www.tedarikci.org.tr · 0505 911 27 49 · ETBİS Kayıtlı
        </div>
      </div>
    `;

    await emailService.send({
      to: targetEmail,
      subject: finalSubject,
      htmlContent
    });

    if (leadId) {
      await MarketingLead.findByIdAndUpdate(leadId, {
        $set: { durum: 'teklif_gonderildi', gonderimTarihi: new Date(), sonTeklifMetni: bodyText },
        $push: {
          aktiviteler: {
            tip: 'email',
            baslik: finalSubject,
            not: bodyText.slice(0, 240),
            olusturan: 'admin',
            createdAt: new Date()
          }
        }
      }).catch(() => {});
    }

    res.json({ success: true, message: 'E-posta başarıyla gönderildi!', preview: bodyText });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 4) Adayı Tek Tıkla Cari Hesaba Dönüştür
router.post('/leads/:id/convert-cari', async (req, res) => {
  try {
    const CariHesap = require('../models/CariHesap');
    const lead = await MarketingLead.findById(req.params.id);
    if (!lead) return res.status(404).json({ success: false, message: 'Aday bulunamadı.' });

    const existing = await CariHesap.findOne({ email: lead.email });
    if (existing) {
      return res.json({ success: true, alreadyExists: true, cari: existing, message: 'Bu e-posta zaten Cari Hesaplar listesinde kayıtlı.' });
    }

    const cari = await CariHesap.create({
      firmaUnvan: lead.firmaAdi,
      vknTckn: String(req.body?.vknTckn || '1111111111'),
      email: lead.email,
      telefon: lead.telefon || '',
      durum: 'AKTİF',
      notlar: `AI İletişim Merkezi'nden aktarıldı. Yetkili: ${lead.yetkiliAdSoyad || '-'} | Sektör: ${lead.sektor || '-'}`
    });

    lead.durum = 'olumlu';
    lead.aktiviteler.push({
      tip: 'not',
      baslik: 'Cari Hesap oluşturuldu',
      not: `Cari ID: ${cari._id}`,
      olusturan: 'admin'
    });
    await lead.save();

    res.json({ success: true, cari, message: 'Aday başarıyla Cari Hesap olarak kaydedildi!' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 5) Payinall Canlı Ödeme Linkleri (Listele / Oluştur / İptal)
router.get('/payment-links', async (req, res) => {
  try {
    const mongoose = require('mongoose');
    const col = mongoose.connection.db.collection('paymentlinks');
    const query = {};
    if (req.query.targetId) query.targetId = String(req.query.targetId);
    const links = await col.find(query).sort({ createdAt: -1 }).limit(50).toArray();
    res.json({ success: true, links });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/payment-links', async (req, res) => {
  try {
    const mongoose = require('mongoose');
    const payinallService = require('../services/payinallService');
    const { targetId, targetType, firmaAdi, email, telefon, amount, maxInstallment, description } = req.body || {};
    const parsedAmount = Number(amount);
    if (!parsedAmount || parsedAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Geçerli bir tutar (TL) giriniz.' });
    }

    const baseUrl = process.env.PUBLIC_URL || 'https://www.tedarikci.org.tr';
    const backrefUrl = `${baseUrl}/api/payinall/callback`;

    const payRes = await payinallService.createPayLink({ backrefUrl });
    const payData = (payRes && payRes.data) ? payRes.data : payRes;
    if (!payData || !payData.success || !payData.paymentUrl) {
      return res.status(400).json({
        success: false,
        message: (payData && (payData.message || payData.Message || payData.UserMessage)) || 'Payinall ödeme linki oluşturulamadı.'
      });
    }

    const doc = {
      targetId: String(targetId || ''),
      targetType: String(targetType || 'lead'),
      firmaAdi: String(firmaAdi || '').trim(),
      email: String(email || '').trim(),
      telefon: String(telefon || '').trim(),
      amount: parsedAmount,
      currency: 'TRY',
      maxInstallment: Number(maxInstallment || 12),
      description: String(description || 'Kurumsal Tedarikçi Ödeme Linki').trim(),
      paymentUrl: payData.paymentUrl,
      linkId: payData.linkId || '',
      status: 'bekliyor',
      createdAt: new Date()
    };

    const col = mongoose.connection.db.collection('paymentlinks');
    const ins = await col.insertOne(doc);
    doc._id = ins.insertedId;

    if (targetId && targetType === 'lead') {
      await MarketingLead.findByIdAndUpdate(targetId, {
        $push: {
          aktiviteler: {
            tip: 'teklif',
            baslik: `Payinall ödeme linki oluşturuldu (${parsedAmount.toLocaleString('tr-TR')} TL)`,
            not: payData.paymentUrl,
            olusturan: 'admin',
            createdAt: new Date()
          }
        }
      }).catch(() => {});
    }

    res.json({ success: true, link: doc, message: 'Payinall ödeme linki başarıyla oluşturuldu!' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.patch('/payment-links/:id/cancel', async (req, res) => {
  try {
    const mongoose = require('mongoose');
    const col = mongoose.connection.db.collection('paymentlinks');
    const _id = new mongoose.Types.ObjectId(req.params.id);
    await col.updateOne({ _id }, { $set: { status: 'iptal', cancelledAt: new Date() } });
    res.json({ success: true, message: 'Ödeme linki iptal olarak işaretlendi.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 6) Müşteri Borç Hatırlatma + Otomatik Payinall Ödeme Linki (Email & WhatsApp)
router.get('/debt-reminders', async (req, res) => {
  try {
    const mongoose = require('mongoose');
    const col = mongoose.connection.db.collection('debtreminders');
    const query = {};
    if (req.query.cariId) query.cariId = String(req.query.cariId);
    const reminders = await col.find(query).sort({ sentAt: -1 }).limit(50).toArray();
    res.json({ success: true, reminders });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/debt-reminder', async (req, res) => {
  try {
    const mongoose = require('mongoose');
    const CariHesap = require('../models/CariHesap');
    const payinallService = require('../services/payinallService');
    const { cariId, amount, includePayLink = true, maxInstallment = 12, note = '', sendEmail = true } = req.body || {};

    if (!cariId) return res.status(400).json({ success: false, message: 'Cari ID gerekli.' });
    const cari = await CariHesap.findById(cariId);
    if (!cari) return res.status(404).json({ success: false, message: 'Cari hesap bulunamadı.' });

    const computedDebt = Number(amount) > 0
      ? Number(amount)
      : (cari.bakiye < 0 ? Math.abs(cari.bakiye) : Number(cari.gecikmisBorc || cari.toplamBorc || 0));

    if (!computedDebt || computedDebt <= 0) {
      return res.status(400).json({ success: false, message: 'Hatırlatma için geçerli bir borç tutarı (TL) giriniz.' });
    }

    let paymentUrl = '';
    let linkId = '';
    if (includePayLink) {
      const baseUrl = process.env.PUBLIC_URL || 'https://www.tedarikci.org.tr';
      const payRes = await payinallService.createPayLink({ backrefUrl: `${baseUrl}/api/payinall/callback` });
      const payData = (payRes && payRes.data) ? payRes.data : payRes;
      if (!payData || !payData.success || !payData.paymentUrl) {
        return res.status(400).json({
          success: false,
          message: (payData && (payData.message || payData.Message)) || 'Payinall ödeme linki oluşturulamadı.'
        });
      }
      paymentUrl = payData.paymentUrl;
      linkId = payData.linkId || '';

      await mongoose.connection.db.collection('paymentlinks').insertOne({
        targetId: String(cari._id),
        targetType: 'cari',
        firmaAdi: cari.firmaUnvan,
        email: cari.email || '',
        telefon: cari.telefon || '',
        amount: computedDebt,
        currency: 'TRY',
        maxInstallment: Number(maxInstallment || 12),
        description: `Borç Hatırlatma Tahsilatı${note ? ' - ' + String(note).trim() : ''}`,
        paymentUrl,
        linkId,
        status: 'bekliyor',
        createdAt: new Date()
      });
    }

    const formattedDebt = computedDebt.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    let emailSent = false;

    if (sendEmail) {
      if (!cari.email) {
        return res.status(400).json({ success: false, message: 'Bu carinin kayıtlı e-posta adresi yok.' });
      }
      const safeNote = String(note || '').trim().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
      const htmlContent = `
        <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:620px;margin:0 auto;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;color:#0f172a;">
          <div style="background:linear-gradient(135deg,#0f172a,#1e3a8a);color:#ffffff;padding:22px 28px;">
            <div style="font-size:18px;font-weight:800;">Kurumsal Tedarikçi — Ödeme Hatırlatması</div>
            <div style="font-size:12px;opacity:0.85;">Cari Hesap Tahsilat Bildirimi</div>
          </div>
          <div style="padding:26px 28px;font-size:14.5px;line-height:1.65;color:#334155;">
            <p>Sayın <strong>${cari.firmaUnvan}</strong>,</p>
            <p>Kayıtlarımıza göre hesabınıza ait güncel ödeme tutarınız aşağıda yer almaktadır:</p>
            <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:12px;padding:16px 20px;margin:18px 0;">
              <div style="font-size:12px;color:#991b1b;font-weight:700;text-transform:uppercase;">Ödenmesi Gereken Tutar</div>
              <div style="font-size:26px;font-weight:900;color:#b91c1c;margin-top:4px;">${formattedDebt} TRY</div>
              ${Number(maxInstallment) > 1 ? `<div style="font-size:12px;color:#7f1d1d;margin-top:4px;">Kredi kartı ile ${maxInstallment} taksite kadar güvenli ödeme imkanı</div>` : ''}
            </div>
            ${safeNote ? `<p style="background:#f8fafc;border-left:3px solid #4f46e5;padding:10px 14px;border-radius:6px;font-size:13.5px;">${safeNote}</p>` : ''}
            ${paymentUrl ? `
              <div style="margin:24px 0;text-align:center;">
                <a href="${paymentUrl}" style="display:inline-block;padding:14px 28px;background:#059669;color:#ffffff;text-decoration:none;border-radius:12px;font-weight:800;font-size:15px;">
                  💳 Güvenli Online Ödeme Yap
                </a>
                <div style="font-size:11.5px;color:#64748b;margin-top:8px;word-break:break-all;">Ödeme Linki: ${paymentUrl}</div>
              </div>
            ` : ''}
            <p style="font-size:12.5px;color:#64748b;"><em>Not: Ödemenizi yakın zamanda gerçekleştirdiyseniz lütfen bu hatırlatmayı dikkate almayınız.</em></p>
          </div>
          <div style="background:#f8fafc;padding:14px 28px;font-size:12px;color:#64748b;border-top:1px solid #e2e8f0;">
            Kurumsal Tedarikçi · www.tedarikci.org.tr · 0505 911 27 49 · ETBİS Kayıtlı
          </div>
        </div>
      `;

      await emailService.send({
        to: cari.email,
        subject: `Ödeme Hatırlatması (${formattedDebt} TRY) — Kurumsal Tedarikçi`,
        htmlContent
      });
      emailSent = true;
    }

    const reminderDoc = {
      cariId: String(cari._id),
      firmaUnvan: cari.firmaUnvan,
      email: cari.email || '',
      telefon: cari.telefon || '',
      amount: computedDebt,
      paymentUrl,
      linkId,
      note: String(note || '').trim(),
      channel: emailSent ? 'email' : 'whatsapp',
      sentAt: new Date()
    };
    await mongoose.connection.db.collection('debtreminders').insertOne(reminderDoc);

    const digits = String(cari.telefon || '').replace(/\D/g, '');
    const intlPhone = digits ? (digits.startsWith('90') ? digits : (digits.startsWith('0') ? '90' + digits.slice(1) : '90' + digits)) : '';
    const waText = `Sayın ${cari.firmaUnvan}, Kurumsal Tedarikçi hesabınıza ait ${formattedDebt} TL tutarındaki ödemenizi hatırlatmak isteriz.${paymentUrl ? ` Kredi kartı ile güvenli ödeme linkiniz: ${paymentUrl}` : ''}${note ? ` (${String(note).trim()})` : ''}`;
    const whatsappUrl = intlPhone ? `https://wa.me/${intlPhone}?text=${encodeURIComponent(waText)}` : '';

    res.json({
      success: true,
      emailSent,
      paymentUrl,
      whatsappUrl,
      reminder: reminderDoc,
      message: emailSent
        ? `Borç hatırlatma e-postası${paymentUrl ? ' ve Payinall ödeme linki' : ''} gönderildi!`
        : 'Payinall ödeme linki ve WhatsApp borç hatırlatma mesajı hazırlandı!'
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 7) Birleşik AI Sesli Arama (Lead + Mevcut Cari / Borç Hatırlatma — Selin Asterisk öncelikli)
router.post('/ai-call', async (req, res) => {
  try {
    const { targetId, targetType = 'lead', customerPhone, customerName, scenario = 'kurumsal_edonusum', customNote = '' } = req.body || {};
    const phone = String(customerPhone || '').trim();
    if (!phone) return res.status(400).json({ success: false, message: 'Müşteri telefon numarası zorunludur.' });

    const selinUrl = (process.env.SELIN_OUTBOUND_URL || '').trim();
    const selinSecret = (process.env.SELIN_OUTBOUND_SECRET || '').trim();

    if (selinUrl && selinSecret) {
      const selinRes = await fetch(selinUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${selinSecret}`
        },
        body: JSON.stringify({
          customerPhone: phone,
          customerName: customerName || '',
          scenario,
          customNote,
          brand: 'kurumsal-tedarikci'
        })
      });
      const selinData = await selinRes.json().catch(() => ({}));
      if (!selinRes.ok || !selinData?.success) {
        return res.status(selinRes.status || 500).json({
          success: false,
          engine: 'selin-asterisk',
          message: selinData?.message || 'Selin dış arama başlatılamadı.'
        });
      }

      if (targetId && targetType === 'lead') {
        await MarketingLead.findByIdAndUpdate(targetId, {
          $inc: { aramaSayisi: 1 },
          $set: { sonAramaTarihi: new Date(), iletisimDurum: 'arandı' },
          $push: {
            aktiviteler: {
              tip: 'arama',
              baslik: `Selin AI dış arama (${scenario})`,
              not: customNote || `CallID: ${selinData.callId || '-'}`,
              sonuc: 'geri_donulecek',
              olusturan: 'sistem',
              createdAt: new Date()
            }
          }
        }).catch(() => {});
      }

      return res.json({
        success: true,
        engine: 'selin-asterisk',
        callId: selinData.callId,
        message: `Selin (${selinData.dialNumber || phone}) aramasını başlattı!`
      });
    }

    // Fallback: Mevcut voiceOutboundService (lead için)
    if (targetId && targetType === 'lead') {
      const lead = await MarketingLead.findById(targetId);
      if (lead) {
        const result = await voiceOutboundService.initiateOutboundCall({ lead, tur: scenario, ozelMetin: customNote });
        lead.aramaSayisi = (lead.aramaSayisi || 0) + 1;
        lead.sonAramaTarihi = new Date();
        lead.iletisimDurum = 'arandı';
        lead.aktiviteler.push({
          tip: 'arama',
          baslik: `Otomatik sesli arama (${scenario})`,
          not: `${result.provider || ''} job ${result.jobId || ''}`,
          sonuc: 'geri_donulecek',
          olusturan: 'sistem'
        });
        await lead.save();
        return res.json({ success: true, message: 'Sesli arama kuyruğa alındı.', ...result });
      }
    }

    return res.status(400).json({
      success: false,
      message: 'Canlı AI sesli arama için sunucu .env dosyasına SELIN_OUTBOUND_URL ve SELIN_OUTBOUND_SECRET (veya Twilio/NetGSM) tanımlanmalıdır.'
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
