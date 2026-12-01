const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const ReturnRequest = require("../models/ReturnRequest");
const Order = require("../models/Order");
const { JWT_SECRET } = require('../config/jwt');

function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({ success: false, message: "Token gerekli" });
    }
    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: "Token geçersiz veya süresi dolmuş" });
  }
}

// İade / İptal Talebi Oluştur
router.post("/", authMiddleware, async (req, res) => {
  try {
    const { orderId, requestType, reason } = req.body;
    const userId = req.user.id;

    // Siparişin bu kullanıcıya ait olduğunu doğrula
    const order = await Order.findOne({ _id: orderId, userId });
    if (!order) {
        return res.status(404).json({ success: false, message: "Sipariş bulunamadı veya size ait değil." });
    }

    const newRequest = new ReturnRequest({
      userId,
      orderId,
      requestType,
      reason,
      status: 'pending'
    });

    await newRequest.save();
    res.json({ success: true, message: "Talebiniz başarıyla oluşturuldu, ekibimiz en kısa sürede inceleyecektir." });
  } catch (err) {
    console.error("Talep oluşturma hatası:", err);
    res.status(500).json({ success: false, message: "Talep oluşturulamadı" });
  }
});

// Kendi Taleplerimi Getir (Müşteri Paneli için)
router.get("/my-requests", authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const requests = await ReturnRequest.find({ userId })
      .populate('orderId', 'createdAt toplam status')
      .sort({ createdAt: -1 });
    
    res.json({ success: true, requests });
  } catch (err) {
    console.error("Taleplerimi getirme hatası:", err);
    res.status(500).json({ success: false, message: "Talepler getirilemedi" });
  }
});

module.exports = router;
