const mongoose = require('mongoose');

/**
 * 📱 META INTEGRATION (Facebook & Instagram OAuth + Otonom Günlük Paylaşım)
 * Kurumsal Tedarikçi (www.tedarikci.org.tr) için Facebook Sayfası ve Instagram Business bağlantısı.
 */
const MetaIntegrationSchema = new mongoose.Schema(
  {
    companyKey: {
      type: String,
      default: 'kurumsal-tedarikci',
      index: true,
    },

    facebookUserId: { type: String, default: '' },
    facebookPageId: { type: String, default: '' },
    facebookPageName: { type: String, default: '' },
    facebookPageCategory: { type: String, default: '' },

    instagramAccountId: { type: String, default: '' },
    instagramUsername: { type: String, default: '' },
    instagramProfilePicUrl: { type: String, default: '' },

    encryptedAccessToken: { type: String, required: true },
    tokenExpiresAt: { type: Date, default: null },

    status: {
      type: String,
      enum: ['connected', 'expired', 'disconnected', 'error'],
      default: 'connected',
      index: true,
    },

    // 🤖 Otonom Günlük Paylaşım Ayarları
    brandWebsite: { type: String, default: 'www.tedarikci.org.tr' },
    brandDisplayName: { type: String, default: 'Kurumsal Tedarikçi' },
    brandTopicGroup: { type: String, enum: ['all', 'edonusum', 'pazaryeri'], default: 'all' },
    autoPostEnabled: { type: Boolean, default: true },
    autoPostHour: { type: Number, default: 11 }, // Varsayılan sabah 11:00 (TR)
    autoPostMediaMode: {
      type: String,
      enum: ['both', 'image', 'video'],
      default: 'both',
    },
    autoPostPlatforms: {
      type: [String],
      default: ['facebook', 'instagram'],
    },
    lastAutoTopicIndex: { type: Number, default: -1 },
    lastAutoPostAt: { type: Date, default: null },

    permissions: [{ type: String }],
    lastSyncedAt: { type: Date, default: Date.now },

    connectedBy: {
      userId: { type: mongoose.Schema.Types.Mixed },
      name: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.MetaIntegration ||
  mongoose.model('MetaIntegration', MetaIntegrationSchema);
