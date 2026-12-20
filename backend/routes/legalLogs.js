const express = require("express");
const router = express.Router();
const ConsentLog = require("../models/ConsentLog");
const { authMiddleware, adminMiddleware } = require("../middleware/auth");

// Admin: Yasal onay ve IP loglarını listele
router.get("/", authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const { q = "", tip = "", ticariIleti = "", limit = 200 } = req.query;
    const filter = {};
    if (tip) filter.islemTipi = tip;
    if (ticariIleti === "true") filter["onaylar.ticariIleti"] = true;
    else if (ticariIleti === "false") filter["onaylar.ticariIleti"] = false;

    if (q && String(q).trim()) {
      const rx = new RegExp(String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ adSoyad: rx }, { email: rx }, { telefon: rx }, { ip: rx }];
    }

    const logs = await ConsentLog.find(filter)
      .sort({ createdAt: -1 })
      .limit(Math.min(Number(limit) || 200, 1000))
      .lean();

    res.json({ success: true, logs });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin: CSV dışa aktarım (İYS / Resmi Denetim Delili)
router.get("/export.csv", authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const logs = await ConsentLog.find({}).sort({ createdAt: -1 }).limit(5000).lean();
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const header = [
      "Tarih (ISO)",
      "Islem Tipi",
      "Ad Soyad",
      "E-posta",
      "Telefon",
      "IP Adresi",
      "KVKK",
      "Acik Riza",
      "Kullanim Sartlari",
      "Ticari Ileti",
      "On Bilgilendirme",
      "Mesafeli Satis",
      "Iptal Iade",
      "Versiyon",
      "User-Agent",
    ].join(",");

    const rows = logs.map((l) =>
      [
        l.createdAt ? new Date(l.createdAt).toISOString() : "",
        l.islemTipi,
        l.adSoyad,
        l.email,
        l.telefon,
        l.ip,
        l.onaylar?.kvkk ? "EVET" : "HAYIR",
        l.onaylar?.acikRiza ? "EVET" : "HAYIR",
        l.onaylar?.kullanimSartlari ? "EVET" : "HAYIR",
        l.onaylar?.ticariIleti ? "EVET" : "HAYIR",
        l.onaylar?.onBilgilendirme ? "EVET" : "HAYIR",
        l.onaylar?.mesafeliSatis ? "EVET" : "HAYIR",
        l.onaylar?.iptalIade ? "EVET" : "HAYIR",
        l.sozlesmeVersiyonu,
        l.userAgent,
      ]
        .map(esc)
        .join(",")
    );

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="yasal-onay-loglari.csv"');
    res.send("\uFEFF" + [header, ...rows].join("\n"));
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
