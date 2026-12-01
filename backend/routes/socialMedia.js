const express = require('express');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/jwt');
const MetaIntegration = require('../models/MetaIntegration');
const SocialMediaPost = require('../models/SocialMediaPost');
const {
  SOCIAL_TOPICS,
  generateAutonomousSocialMediaPackage,
} = require('../services/social/autonomousContentGenerator');
const {
  getMetaAuthUrl,
  handleMetaCallback,
  saveManualMetaCredentials,
  publishSocialPost,
} = require('../services/social/metaGraphHelper');
const { runDailySocialAutomation } = require('../cron/socialMediaCron');

const router = express.Router();
const DEFAULT_COMPANY_KEY = 'kurumsal-tedarikci';

function adminOnly(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ success: false, message: 'Token gerekli' });
  const token = authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : authHeader;

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.rol !== 'admin' && decoded.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin yetkisi gerekli' });
    }
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ success: false, message: 'Geçersiz token' });
  }
}

// Cron endpoint: CRON_SECRET veya Admin token ile tetiklenebilir
router.all('/cron/run', async (req, res) => {
  try {
    const expected = String(process.env.CRON_SECRET || '').trim();
    const authHeader = req.headers.authorization || '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const qSecret = req.query.secret ? String(req.query.secret).trim() : '';

    let authorized = false;
    if (expected && (bearer === expected || qSecret === expected)) {
      authorized = true;
    } else if (bearer) {
      try {
        const decoded = jwt.verify(bearer, JWT_SECRET);
        if (decoded.rol === 'admin' || decoded.role === 'admin') authorized = true;
      } catch {}
    }

    if (!authorized) {
      return res.status(401).json({ success: false, message: 'Yetkisiz cron isteği' });
    }

    const force = req.query.force === '1' || (req.body && req.body.force === true);
    const result = await runDailySocialAutomation({ force });
    return res.json(result);
  } catch (err) {
    console.error('Sosyal medya cron hatası:', err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

router.use(adminOnly);

// Konular listesi
router.get('/topics', (req, res) => {
  res.json({
    success: true,
    topics: SOCIAL_TOPICS.map((t, idx) => ({
      index: idx,
      key: t.key,
      title: t.title,
      badge: t.badge,
    })),
  });
});

// Meta bağlantı durumu veya OAuth URL
router.get('/meta-connect', async (req, res) => {
  try {
    const { action, redirectUri } = req.query;
    if (action === 'get_auth_url') {
      const authUrl = await getMetaAuthUrl({
        companyKey: DEFAULT_COMPANY_KEY,
        redirectUri: redirectUri || 'https://www.tedarikci.org.tr/admin/sosyal-medya.html',
      });
      return res.json({ success: true, authUrl });
    }

    const integration = await MetaIntegration.findOne({ companyKey: DEFAULT_COMPANY_KEY })
      .select('-encryptedAccessToken')
      .lean();

    return res.json({
      success: true,
      connected: Boolean(integration && integration.status === 'connected'),
      integration: integration || null,
      envConfigured: {
        hasAppId: Boolean(process.env.META_APP_ID),
        hasAppSecret: Boolean(process.env.META_APP_SECRET),
        hasGemini: Boolean(process.env.GEMINI_API_KEY),
        hasCloudinary: Boolean(process.env.CLOUDINARY_CLOUD_NAME),
      },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// Meta bağla / otomasyon ayarlarını güncelle / bağlantıyı kaldır
router.post('/meta-connect', async (req, res) => {
  try {
    const {
      action,
      code,
      redirectUri,
      accessToken,
      facebookPageId,
      instagramAccountId,
      brandWebsite,
      brandDisplayName,
      autoPostEnabled,
      autoPostHour,
      autoPostMediaMode,
      autoPostPlatforms,
    } = req.body || {};

    if (action === 'disconnect') {
      await MetaIntegration.findOneAndDelete({ companyKey: DEFAULT_COMPANY_KEY });
      return res.json({ success: true, message: 'Meta bağlantısı kaldırıldı.' });
    }

    if (action === 'update_automation') {
      const updated = await MetaIntegration.findOneAndUpdate(
        { companyKey: DEFAULT_COMPANY_KEY },
        {
          $set: {
            brandWebsite: brandWebsite || 'www.tedarikci.org.tr',
            brandDisplayName: brandDisplayName || 'Kurumsal Tedarikçi',
            autoPostEnabled: Boolean(autoPostEnabled),
            autoPostHour: Number(autoPostHour ?? 11),
            autoPostMediaMode: autoPostMediaMode || 'both',
            autoPostPlatforms:
              Array.isArray(autoPostPlatforms) && autoPostPlatforms.length
                ? autoPostPlatforms
                : ['facebook', 'instagram'],
          },
        },
        { new: true }
      )
        .select('-encryptedAccessToken')
        .lean();

      if (!updated) {
        return res.status(404).json({
          success: false,
          message: 'Güncellenecek aktif Meta bağlantısı bulunamadı. Önce Meta Token bağlayın.',
        });
      }
      return res.json({
        success: true,
        message: 'Günlük otomatik paylaşım ayarları güncellendi.',
        integration: updated,
      });
    }

    if (accessToken) {
      const integration = await saveManualMetaCredentials({
        companyKey: DEFAULT_COMPANY_KEY,
        accessToken,
        facebookPageId,
        instagramAccountId,
        brandWebsite: brandWebsite || 'www.tedarikci.org.tr',
        brandDisplayName: brandDisplayName || 'Kurumsal Tedarikçi',
        autoPostEnabled: autoPostEnabled ?? true,
        autoPostHour: autoPostHour ?? 11,
        autoPostMediaMode: autoPostMediaMode || 'both',
        autoPostPlatforms: autoPostPlatforms || ['facebook', 'instagram'],
        connectedBy: {
          userId: req.user.id || req.user.userId || null,
          name: req.user.ad || req.user.email || 'Admin',
        },
      });
      const safe = integration.toObject ? integration.toObject() : { ...integration };
      delete safe.encryptedAccessToken;
      return res.json({
        success: true,
        message: 'Meta (Facebook & Instagram) hesabınız doğrulandı ve bağlandı!',
        integration: safe,
      });
    }

    if (code) {
      const integration = await handleMetaCallback({
        code,
        companyKey: DEFAULT_COMPANY_KEY,
        redirectUri: redirectUri || 'https://www.tedarikci.org.tr/admin/sosyal-medya.html',
      });
      const safe = integration.toObject ? integration.toObject() : { ...integration };
      delete safe.encryptedAccessToken;
      return res.json({
        success: true,
        message: 'Meta OAuth bağlantısı tamamlandı!',
        integration: safe,
      });
    }

    return res.status(400).json({
      success: false,
      message: 'Meta Access Token veya OAuth authorization code zorunludur.',
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// Otonom HD Görsel + Sesli Reels Video Üretimi
router.post('/generate', async (req, res) => {
  try {
    const {
      topicKey = null,
      topicIndex = null,
      includeVideo = true,
      useAiCaption = true,
      publishNow = false,
      mediaType = 'image',
      platforms = ['facebook', 'instagram'],
    } = req.body || {};

    const integ = await MetaIntegration.findOne({ companyKey: DEFAULT_COMPANY_KEY })
      .select('brandWebsite brandDisplayName')
      .lean();

    const pkg = await generateAutonomousSocialMediaPackage({
      topicKey,
      topicIndex,
      includeVideo: Boolean(includeVideo),
      useAiCaption: Boolean(useAiCaption),
      websiteUrl: (integ && integ.brandWebsite) || 'www.tedarikci.org.tr',
      brandName: (integ && integ.brandDisplayName) || 'Kurumsal Tedarikçi',
    });

    const finalMediaType = mediaType === 'video' && pkg.videoUrl ? 'video' : 'image';

    const post = await SocialMediaPost.create({
      companyKey: DEFAULT_COMPANY_KEY,
      topicKey: pkg.topicKey,
      topicTitle: pkg.topicTitle,
      platforms,
      caption: pkg.caption,
      mediaUrl: pkg.imageUrl,
      videoUrl: pkg.videoUrl || '',
      thumbnailUrl: pkg.imageUrl,
      mediaType: finalMediaType,
      status: 'draft',
      createdBy: {
        userId: req.user.id || req.user.userId || null,
        name: req.user.ad || req.user.email || 'Otonom AI Motoru',
      },
    });

    if (publishNow) {
      await publishSocialPost({ postId: post._id, companyKey: DEFAULT_COMPANY_KEY });
    }

    const saved = await SocialMediaPost.findById(post._id).lean();
    return res.json({ success: true, package: pkg, post: saved });
  } catch (err) {
    console.error('Otonom sosyal medya üretim hatası:', err);
    return res.status(500).json({
      success: false,
      message: err.message || 'Görsel/video üretimi sırasında hata oluştu.',
    });
  }
});

// Gönderileri listele
router.get('/posts', async (req, res) => {
  try {
    const { status, limit = 50 } = req.query;
    const query = { companyKey: DEFAULT_COMPANY_KEY };
    if (status) query.status = status;

    const posts = await SocialMediaPost.find(query)
      .sort({ createdAt: -1 })
      .limit(Math.min(200, Math.max(1, Number(limit) || 50)))
      .lean();

    res.json({ success: true, count: posts.length, posts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Gönderi yayınla veya manuel gönderi kaydet
router.post('/posts', async (req, res) => {
  try {
    const {
      action,
      postId,
      topicKey = '',
      topicTitle = '',
      caption,
      mediaUrl = '',
      videoUrl = '',
      mediaType = 'image',
      platforms = ['facebook', 'instagram'],
      publishNow = false,
      scheduledAt = null,
    } = req.body || {};

    if (action === 'publish_existing' && postId) {
      const existing = await SocialMediaPost.findOne({ _id: postId, companyKey: DEFAULT_COMPANY_KEY });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Gönderi bulunamadı.' });
      }
      if (caption !== undefined && String(caption).trim()) {
        existing.caption = String(caption).trim();
      }
      if (mediaType && (mediaType === 'image' || (mediaType === 'video' && existing.videoUrl))) {
        existing.mediaType = mediaType;
      }
      if (Array.isArray(platforms) && platforms.length) {
        existing.platforms = platforms;
      }
      await existing.save();

      const published = await publishSocialPost({
        postId: existing._id,
        companyKey: DEFAULT_COMPANY_KEY,
      });
      return res.json({ success: true, post: published });
    }

    if (!caption) {
      return res.status(400).json({ success: false, message: 'Açıklama (caption) zorunludur.' });
    }

    const post = await SocialMediaPost.create({
      companyKey: DEFAULT_COMPANY_KEY,
      topicKey,
      topicTitle,
      platforms,
      caption,
      mediaUrl,
      videoUrl,
      thumbnailUrl: mediaUrl,
      mediaType: mediaType === 'video' && videoUrl ? 'video' : 'image',
      status: scheduledAt ? 'scheduled' : 'draft',
      scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
      createdBy: {
        userId: req.user.id || req.user.userId || null,
        name: req.user.ad || req.user.email || 'Admin',
      },
    });

    if (publishNow) {
      await publishSocialPost({ postId: post._id, companyKey: DEFAULT_COMPANY_KEY });
    }

    const saved = await SocialMediaPost.findById(post._id).lean();
    res.status(201).json({ success: true, post: saved });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Gönderi sil
router.delete('/posts/:id', async (req, res) => {
  try {
    const deleted = await SocialMediaPost.findOneAndDelete({
      _id: req.params.id,
      companyKey: DEFAULT_COMPANY_KEY,
    });
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Silinecek gönderi bulunamadı.' });
    }
    res.json({ success: true, message: 'Gönderi silindi.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
