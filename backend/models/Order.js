const mongoose = require("mongoose");

const OrderSchema = new mongoose.Schema({

  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    index: true
  },

  firmaAdi: String,
  email: String,

  items: [
    {
      ad: String,
      fiyat: Number,
      adet: Number,
    },
  ],

  toplam: Number,
  subtotal: Number,
  kdv: Number,
  vadeFarki: { type: Number, default: 0 },
  vadeFarkiOrani: { type: Number, default: 0 },

  shippingAddress: {
    title: String,
    fullName: String,
    phone: String,
    city: String,
    district: String,
    address: String,
  },

  invoiceAddress: {
    title: String,
    fullName: String,
    phone: String,
    city: String,
    district: String,
    address: String,
  },

  paymentMethod: { type: String, default: "Kapida Odeme" },

  paymentProvider: { type: String, default: null },
  paymentStatus: { type: String, enum: ['pending', 'paid', 'failed', 'cancelled', 'refunded', null], default: null },
  paymentTransactionId: { type: String, default: null, index: true },
  paymentInstallment: { type: Number, default: 1 },
  paymentMeta: { type: mongoose.Schema.Types.Mixed, default: null },

  legalAcceptance: {
    onBilgilendirme: { type: Boolean, default: false },
    mesafeliSatis: { type: Boolean, default: false },
    kvkk: { type: Boolean, default: false },
    acceptedAt: { type: Date, default: null },
    ip: { type: String, default: null },
    userAgent: { type: String, default: null },
  },


  orderType: { type: String, enum: ['b2c', 'b2b'], default: 'b2c' }, // b2b = toptan/bayi

  status: {
    type: String,
    default: "Hazirlaniyor",
  },

  // YENİ: ERP Entegrasyon Alanları
  erpOrderId: { type: String, default: null },      // ERP'deki sipariş ID
  erpStatus: { 
    type: String, 
    enum: ['pending', 'synced', 'failed', null],
    default: null 
  },
  erpSyncDate: { type: Date, default: null },
  erpError: { type: String, default: null },         // Hata mesajı (varsa)

  faturaId: { type: mongoose.Schema.Types.ObjectId, ref: "Fatura", default: null },
  faturaNo: { type: String, default: null },
  faturaTipi: { type: String, default: null },
  faturaEmailSentAt: { type: Date, default: null },

  kargoBilgisi: {
    takipNo: { type: String, default: null },
    firma: { type: String, default: null },
    agirlik: { type: String, default: null },
    parcaSayisi: { type: Number, default: 1 },
    durum: { type: String, default: null },
    kargolamaTarihi: { type: Date, default: null },
    teslimTarihi: { type: Date, default: null },
    hareketler: [
      {
        tarih: { type: Date, default: Date.now },
        durum: String,
        aciklama: String,
        konum: String
      }
    ]
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model("Order", OrderSchema);