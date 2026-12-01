const MetaIntegration = require('../models/MetaIntegration');
const SocialMediaPost = require('../models/SocialMediaPost');
const {
  SOCIAL_TOPICS,
  generateAutonomousSocialMediaPackage,
} = require('../services/social/autonomousContentGenerator');
const {
  publishSocialPost,
  runScheduledSocialPosts,
} = require('../services/social/metaGraphHelper');

function getCurrentIstanbulHour() {
  try {
    const parts = new Intl.DateTimeFormat('tr-TR', {
      timeZone: 'Europe/Istanbul',
      hour: 'numeric',
      hour12: false,
    }).formatToParts(new Date());
    const hPart = parts.find((p) => p.type === 'hour');
    return hPart ? Number(hPart.value) : new Date().getHours();
  } catch {
    return new Date().getHours();
  }
}

async function runDailySocialAutomation({ force = false } = {}) {
  const currentIstanbulHour = getCurrentIstanbulHour();
  const scheduledResults = await runScheduledSocialPosts({});

  const integrations = await MetaIntegration.find({
    status: 'connected',
    autoPostEnabled: { $ne: false },
  });

  if (integrations.length === 0) {
    return {
      success: true,
      mode: 'no_connected_meta_accounts',
      scheduledPublished: scheduledResults.length,
      generatedCount: 0,
      message: 'Henüz bağlı aktif bir Meta (Facebook/Instagram) hesabı yok.',
    };
  }

  const generatedPosts = [];
  const skipped = [];

  for (const integ of integrations) {
    const targetHour = Number(integ.autoPostHour ?? 11);
    if (!force && currentIstanbulHour < targetHour) {
      skipped.push({
        companyKey: integ.companyKey,
        reason: `Henüz paylaşım saati (${targetHour}:00) gelmedi (şu an ${currentIstanbulHour}:00).`,
      });
      continue;
    }

    if (!force && integ.lastAutoPostAt) {
      const hoursSinceLast = (Date.now() - new Date(integ.lastAutoPostAt).getTime()) / 3600000;
      if (hoursSinceLast < 20) {
        skipped.push({
          companyKey: integ.companyKey,
          reason: 'Son 20 saat içinde zaten otomatik paylaşım yapıldı.',
        });
        continue;
      }
    }

    const nextIndex = ((integ.lastAutoTopicIndex ?? -1) + 1) % SOCIAL_TOPICS.length;
    const includeVideo = integ.autoPostMediaMode !== 'image';

    const pkg = await generateAutonomousSocialMediaPackage({
      topicIndex: nextIndex,
      includeVideo,
      useAiCaption: true,
      websiteUrl: integ.brandWebsite || 'www.tedarikci.org.tr',
      brandName: integ.brandDisplayName || 'Kurumsal Tedarikçi',
    });

    const platforms =
      Array.isArray(integ.autoPostPlatforms) && integ.autoPostPlatforms.length
        ? integ.autoPostPlatforms
        : ['facebook', 'instagram'];

    const mediaType =
      integ.autoPostMediaMode === 'video' && pkg.videoUrl
        ? 'video'
        : integ.autoPostMediaMode === 'both' && pkg.videoUrl && nextIndex % 2 === 1
        ? 'video'
        : 'image';

    const post = await SocialMediaPost.create({
      companyKey: integ.companyKey,
      topicKey: pkg.topicKey,
      topicTitle: pkg.topicTitle,
      platforms,
      caption: pkg.caption,
      mediaUrl: pkg.imageUrl,
      videoUrl: pkg.videoUrl || '',
      thumbnailUrl: pkg.imageUrl,
      mediaType,
      status: 'draft',
      createdBy: { name: 'Otonom Günlük Sosyal Medya Motoru' },
    });

    try {
      const published = await publishSocialPost({
        postId: post._id,
        companyKey: integ.companyKey,
      });
      integ.lastAutoTopicIndex = nextIndex;
      integ.lastAutoPostAt = new Date();
      await integ.save();
      generatedPosts.push({
        companyKey: integ.companyKey,
        postId: published._id,
        status: published.status,
      });
    } catch (pubErr) {
      generatedPosts.push({
        companyKey: integ.companyKey,
        postId: post._id,
        status: 'failed',
        error: pubErr.message,
      });
    }
  }

  return {
    success: true,
    scheduledPublished: scheduledResults.length,
    generatedCount: generatedPosts.length,
    generatedPosts,
    skipped,
  };
}

module.exports = { runDailySocialAutomation };
