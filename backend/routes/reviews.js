const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const Review = require("../models/Review");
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

// Yorum Ekle (Sadece giriş yapmış kullanıcılar)
router.post("/", authMiddleware, async (req, res) => {
  try {
    const { productId, rating, comment } = req.body;
    const userId = req.user.id;

    // Kullanıcı bu ürünü satın almış mı kontrol et
    const userOrders = await Order.find({ userId });
    let isVerifiedBuyer = false;
    
    // Satın alınan ürünleri kontrol et
    // Not: Order modelinde items içinde 'ad' tutuluyor. productId ile eşleştirmek için ürün adı veya ID gerek.
    // Şimdilik basitleştirilmiş kontrol: Siparişi varsa verified buyer sayalım (veya ileride productId eklendiğinde tam eşleştirme yapılır)
    if (userOrders.length > 0) {
        isVerifiedBuyer = true; 
    }

    const review = new Review({
      userId,
      productId,
      rating,
      comment,
      isVerifiedBuyer,
      status: 'pending' // Admin onayı bekleyecek
    });

    await review.save();
    res.json({ success: true, message: "Yorumunuz alındı, onaylandıktan sonra yayınlanacaktır." });
  } catch (err) {
    console.error("Yorum ekleme hatası:", err);
    res.status(500).json({ success: false, message: "Yorum eklenemedi" });
  }
});

// Bir ürüne ait ONAYLANMIŞ yorumları getir (Herkese açık)
router.get("/product/:productId", async (req, res) => {
  try {
    const { productId } = req.params;
    const reviews = await Review.find({ productId, status: 'approved' })
      .populate('userId', 'ad firma')
      .sort({ createdAt: -1 });
    
    res.json({ success: true, reviews });
  } catch (err) {
    console.error("Yorum getirme hatası:", err);
    res.status(500).json({ success: false, message: "Yorumlar getirilemedi" });
  }
});

// Kendi yorumlarımı getir (Müşteri Paneli için)
router.get("/my-reviews", authMiddleware, async (req, res) => {
  try {
    const userId = req.user.id;
    const reviews = await Review.find({ userId })
      .populate('productId', 'baslik resim')
      .sort({ createdAt: -1 });
    
    res.json({ success: true, reviews });
  } catch (err) {
    console.error("Yorumlarımı getirme hatası:", err);
    res.status(500).json({ success: false, message: "Yorumlar getirilemedi" });
  }
});

module.exports = router;
