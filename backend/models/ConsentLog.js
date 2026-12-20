const mongoose = require("mongoose");

const ConsentLogSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true, default: null },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: "Order", index: true, default: null },
    adSoyad: { type: String, default: "" },
    email: { type: String, index: true, default: "" },
    telefon: { type: String, index: true, default: "" },
    islemTipi: {
      type: String,
      enum: ["KAYIT_ONAY", "SIPARIS_SOZLESME", "TICARI_ILETI_ONAY", "TICARI_ILETI_IPTAL"],
      required: true,
      index: true,
    },
    onaylar: {
      kvkk: { type: Boolean, default: false },
      acikRiza: { type: Boolean, default: false },
      kullanimSartlari: { type: Boolean, default: false },
      ticariIleti: { type: Boolean, default: false },
      onBilgilendirme: { type: Boolean, default: false },
      mesafeliSatis: { type: Boolean, default: false },
      iptalIade: { type: Boolean, default: false },
    },
    sozlesmeVersiyonu: { type: String, default: "v2026-12" },
    ip: { type: String, default: "" },
    userAgent: { type: String, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("ConsentLog", ConsentLogSchema);
