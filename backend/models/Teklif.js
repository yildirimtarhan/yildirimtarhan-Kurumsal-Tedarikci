const mongoose = require('mongoose');

const teklifKalemSchema = new mongoose.Schema({
  siraNo: Number,
  malHizmet: { type: String, required: true },
  urunKodu: { type: String }, // İsteğe bağlı
  miktar: { type: Number, required: true },
  birim: { type: String, default: 'ADET' },
  birimFiyat: { type: Number, required: true },
  iskontoOrani: { type: Number, default: 0 },
  iskontoTutari: { type: Number, default: 0 },
  tutar: { type: Number, required: true }, // İskonto düşülmüş kdv hariç tutar
  kdvOrani: { type: Number, default: 20 },
  kdvTutari: { type: Number, required: true },
  toplamTutar: { type: Number, required: true } // İskontolu, kdvli tutar
});

const teklifSchema = new mongoose.Schema({
  teklifNo: { type: String, unique: true },
  cariHesapId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'CariHesap',
    required: true 
  },
  aliciVkn: { type: String },
  aliciUnvan: { type: String, required: true },
  aliciAdres: String,
  aliciEmail: String,
  
  teklifTarihi: { type: Date, default: Date.now },
  gecerlilikTarihi: { type: Date },
  
  // Döviz ve Kur Bilgisi
  paraBirimi: { type: String, enum: ['TRY', 'USD', 'EUR', 'GBP'], default: 'TRY' },
  kur: { type: Number, default: 1 }, // O anki kur (TRY ise 1)
  
  durum: {
    type: String,
    enum: ['BEKLİYOR', 'ONAYLANDI', 'REDDEDİLDİ', 'REVİZE EDİLDİ', 'İPTAL'],
    default: 'BEKLİYOR'
  },
  
  matrah: { type: Number, required: true }, // KDV hariç, iskonto düşülmüş toplam
  toplamIskonto: { type: Number, default: 0 },
  kdvTutari: { type: Number, required: true },
  toplamTutar: { type: Number, required: true }, // Genel Toplam
  
  kalemler: [teklifKalemSchema],
  
  konu: String,
  sartlarVeAciklamalar: String,
  
  // Müşterinin linke tıklayıp onaylaması için
  token: { type: String, unique: true },
  musteriNotu: String, // Müşteri red/onay yaparken not düşebilir
  
  // Faturaya dönüşürse
  bagliFaturaId: { type: mongoose.Schema.Types.ObjectId, ref: 'Fatura' },
  
  olusturanKullanici: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  
}, { timestamps: true });

teklifSchema.pre('save', async function(next) {
  if (!this.teklifNo) {
    const yil = new Date().getFullYear();
    const sonTeklif = await this.constructor.findOne({
      teklifNo: new RegExp(`^TKF-${yil}-`)
    }).sort({ teklifNo: -1 });
    
    const sira = sonTeklif ? parseInt(sonTeklif.teklifNo.split('-')[2]) + 1 : 1;
    this.teklifNo = `TKF-${yil}-${String(sira).padStart(4, '0')}`;
  }
  
  if (!this.token) {
    // Benzersiz ve tahmin edilemez bir token üret
    this.token = require('crypto').randomBytes(16).toString('hex');
  }
  
  next();
});

module.exports = mongoose.model('Teklif', teklifSchema);
