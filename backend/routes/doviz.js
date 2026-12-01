const express = require('express');
const router = express.Router();
const axios = require('axios');
const xml2js = require('xml2js');

// TCMB Günlük Kur Çekimi
router.get('/tcmb', async (req, res) => {
  try {
    const response = await axios.get('https://www.tcmb.gov.tr/kurlar/today.xml');
    
    const parser = new xml2js.Parser({ explicitArray: false });
    const result = await parser.parseStringPromise(response.data);
    
    const kurlar = result.Tarih_Date.Currency;
    
    // Bize lazım olan USD, EUR ve GBP
    const hedefKurlar = ['USD', 'EUR', 'GBP'];
    const donusListesi = {};

    kurlar.forEach(kur => {
      const kod = kur.$.CurrencyCode;
      if (hedefKurlar.includes(kod)) {
        donusListesi[kod] = {
          isim: kur.Isim,
          alis: parseFloat(kur.ForexBuying),
          satis: parseFloat(kur.ForexSelling),
          efektifAlis: parseFloat(kur.BanknoteBuying || kur.ForexBuying),
          efektifSatis: parseFloat(kur.BanknoteSelling || kur.ForexSelling)
        };
      }
    });

    res.json({
      success: true,
      tarih: result.Tarih_Date.$.Date,
      data: donusListesi
    });

  } catch (error) {
    console.error("TCMB Kur Hatası:", error.message);
    res.status(500).json({ success: false, message: 'Döviz kurları çekilemedi.' });
  }
});

module.exports = router;
