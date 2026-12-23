const express = require('express');
const QRCode = require('qrcode');
const router = express.Router();

function crc16ccitt(str) {
  let crc = 0xffff;
  const buf = Buffer.from(str, 'utf8');
  for (const b of buf) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function buildTombankTrKarekod() {
  // Türkiye saati (UTC+3) + 1 saat son geçerlilik (TAG 07: YYMMDDHHMMSS)
  const trExpiry = new Date(Date.now() + (3 + 1) * 60 * 60 * 1000);
  const pad2 = (n) => String(n).padStart(2, '0');
  const expiryStr =
    String(trExpiry.getUTCFullYear()).slice(-2) +
    pad2(trExpiry.getUTCMonth() + 1) +
    pad2(trExpiry.getUTCDate()) +
    pad2(trExpiry.getUTCHours()) +
    pad2(trExpiry.getUTCMinutes()) +
    pad2(trExpiry.getUTCSeconds());

  const bodyWithoutCrc =
    '750210' +
    '010211' +
    '02040213' +
    '0712' +
    expiryStr +
    '61600126TR6900213000000779347000010720YILDIRIM AYLUCTARHAN100203' +
    '6304';

  return bodyWithoutCrc + crc16ccitt(bodyWithoutCrc);
}

router.get('/bank-qr', async (req, res) => {
  try {
    const bank = String(req.query.bank || 'tombank').trim().toLowerCase();
    if (bank !== 'tombank') {
      return res.status(400).json({ success: false, message: 'Desteklenmeyen banka parametresi.' });
    }
    const trPayload = buildTombankTrKarekod();
    const svg = await QRCode.toString(trPayload, {
      type: 'svg',
      margin: 2,
      width: 260,
      errorCorrectionLevel: 'M',
      color: { dark: '#111827', light: '#ffffff' },
    });
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    return res.send(svg);
  } catch (err) {
    console.error('[bank-qr] Hata:', err.message);
    return res.status(500).json({ success: false, message: 'QR oluşturulamadı.' });
  }
});

router.get('/corp-info', (req, res) => {
  res.json({
    success: true,
    corp: {
      unvan: process.env.FIRMA_UNVAN || 'KURUMSAL TEDARİKÇİ - YILDIRIM AYLUÇTARHAN',
      adres: process.env.FIRMA_ADRES || 'Hacı Yusuf Mah. Eser Sokak No:4/10 Bandırma/Balıkesir',
      telefon: process.env.FIRMA_TELEFON || '0505 911 27 49 / 0266 225 52 54',
      telefonDisplay: process.env.FIRMA_TELEFON || '+90 505 911 27 49 / +90 266 225 52 54',
      email: process.env.FIRMA_EMAIL || 'iletisim@tedarikci.org.tr',
      kep: process.env.FIRMA_KEP || 'yildirim.ayluctarhan@hs03.kep.tr',
      vergiDairesi: process.env.FIRMA_VERGI_DAIRESI || 'BANDIRMA',
      vkn: process.env.FIRMA_VKN || process.env.TAXTEN_VKN || '1230162474',
      etbisKayitli: true,
      etbisNo: process.env.FIRMA_ETBIS_NO || '',
      etbisSiteId: process.env.FIRMA_ETBIS_SITE_ID || '4974d453-abbd-4891-bfaa-fb75ec124785',
      etbisDogrulamaUrl:
        process.env.FIRMA_ETBIS_DOGRULAMA_URL ||
        'https://etbis.ticaret.gov.tr/tr/SiteSorgulamaSonuc?siteId=4974d453-abbd-4891-bfaa-fb75ec124785',
      website: process.env.FIRMA_WEBSITE || 'www.tedarikci.org.tr',
      websiteUrl: process.env.FRONTEND_URL || 'https://www.tedarikci.org.tr',
    },
  });
});

module.exports = router;
