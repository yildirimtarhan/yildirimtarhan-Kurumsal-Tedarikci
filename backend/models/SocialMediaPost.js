const mongoose = require('mongoose');

/**
 * 📣 SOCIAL MEDIA POST (Facebook & Instagram Gönderi Planlayıcı & Otonom Üretim)
 */
const SocialMediaPostSchema = new mongoose.Schema(
  {
    companyKey: {
      type: String,
      default: 'kurumsal-tedarikci',
      index: true,
    },

    topicKey: { type: String, default: '' },
    topicTitle: { type: String, default: '' },

    platforms: [
      {
        type: String,
        enum: ['facebook', 'instagram'],
      },
    ],

    caption: { type: String, required: true },
    mediaUrl: { type: String, default: '' },
    videoUrl: { type: String, default: '' },
    thumbnailUrl: { type: String, default: '' },
    mediaType: { type: String, enum: ['image', 'video'], default: 'image' },

    status: {
      type: String,
      enum: ['draft', 'scheduled', 'publishing', 'published', 'failed'],
      default: 'draft',
      index: true,
    },

    scheduledAt: { type: Date, default: null },
    publishedAt: { type: Date, default: null },

    facebookPostId: { type: String, default: '' },
    instagramMediaId: { type: String, default: '' },

    metrics: {
      likes: { type: Number, default: 0 },
      comments: { type: Number, default: 0 },
      shares: { type: Number, default: 0 },
      reach: { type: Number, default: 0 },
    },

    errorDetails: { type: String, default: '' },

    createdBy: {
      userId: { type: mongoose.Schema.Types.Mixed },
      name: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

SocialMediaPostSchema.index({ companyKey: 1, status: 1, scheduledAt: 1 });

module.exports =
  mongoose.models.SocialMediaPost ||
  mongoose.model('SocialMediaPost', SocialMediaPostSchema);
