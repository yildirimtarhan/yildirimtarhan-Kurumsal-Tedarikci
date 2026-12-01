const MetaIntegration = require('../../models/MetaIntegration');
const SocialMediaPost = require('../../models/SocialMediaPost');

const GRAPH_VERSION = 'v19.0';
const DEFAULT_COMPANY_KEY = 'kurumsal-tedarikci';

const REQUIRED_SOCIAL_PERMISSIONS = [
  'pages_show_list',
  'pages_manage_posts',
  'instagram_basic',
  'instagram_content_publish',
];

async function getMetaAuthUrl({ companyKey = DEFAULT_COMPANY_KEY, redirectUri }) {
  const appId = String(process.env.META_APP_ID || '').trim();
  if (!appId) {
    throw new Error(
      'META_APP_ID ortam değişkeni tanımlı değil. Meta Developer panelindeki App ID değerini .env dosyasına ekleyin veya doğrudan Meta Access Token ile bağlanın.'
    );
  }
  if (!redirectUri) {
    throw new Error('redirectUri zorunludur.');
  }

  const state = Buffer.from(JSON.stringify({ companyKey })).toString('base64');
  const scopes = [
    'pages_show_list',
    'pages_read_engagement',
    'pages_manage_posts',
    'instagram_basic',
    'instagram_content_publish',
  ].join(',');

  return `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth?client_id=${encodeURIComponent(
    appId
  )}&redirect_uri=${encodeURIComponent(redirectUri)}&state=${encodeURIComponent(
    state
  )}&scope=${scopes}&response_type=code`;
}

async function inspectMetaTokenPermissions(accessToken) {
  const cleanToken = String(accessToken || '').trim();
  if (!cleanToken) return { granted: [], declined: [], isPageToken: false };

  try {
    const permRes = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/me/permissions?access_token=${encodeURIComponent(cleanToken)}`
    );
    const permData = await permRes.json();
    if (permData && permData.error) {
      return { granted: [], declined: [], isPageToken: true, rawError: permData.error.message };
    }
    const rows = Array.isArray(permData && permData.data) ? permData.data : [];
    const granted = rows.filter((r) => r.status === 'granted').map((r) => r.permission);
    const declined = rows.filter((r) => r.status === 'declined').map((r) => r.permission);
    return { granted, declined, isPageToken: false };
  } catch {
    return { granted: [], declined: [], isPageToken: false };
  }
}

async function exchangeForLongLivedToken(shortToken) {
  const cleanToken = String(shortToken || '').trim();
  const appId = String(process.env.META_APP_ID || '').trim();
  const appSecret = String(process.env.META_APP_SECRET || '').trim();

  if (!cleanToken || !appId || !appSecret) {
    return { accessToken: cleanToken, exchanged: false, expiresAt: null };
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token?grant_type=fb_exchange_token&client_id=${encodeURIComponent(
        appId
      )}&client_secret=${encodeURIComponent(appSecret)}&fb_exchange_token=${encodeURIComponent(cleanToken)}`
    );
    const data = await res.json();
    if (data && data.access_token) {
      const expiresSec = Number(data.expires_in || 0);
      const expiresAt = expiresSec > 0 ? new Date(Date.now() + expiresSec * 1000) : null;
      return { accessToken: data.access_token, exchanged: true, expiresAt };
    }
  } catch {
    // Sayfa tokenıysa mevcut token'ı koru
  }

  return { accessToken: cleanToken, exchanged: false, expiresAt: null };
}

async function inspectMetaTokenAndDiscoverAccounts({
  accessToken,
  explicitPageId = '',
  explicitInstagramId = '',
}) {
  const cleanToken = String(accessToken || '').trim();
  if (!cleanToken) throw new Error('Meta Access Token boş olamaz.');

  const permInfo = await inspectMetaTokenPermissions(cleanToken);

  let pageId = String(explicitPageId || '').trim();
  let pageName = '';
  let pageAccessToken = cleanToken;
  let instagramAccountId = String(explicitInstagramId || '').trim();
  let instagramUsername = '';
  let instagramProfilePicUrl = '';
  let facebookUserId = '';

  try {
    const meInfoRes = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/me?fields=id,name&access_token=${encodeURIComponent(cleanToken)}`
    );
    const meInfo = await meInfoRes.json();
    if (meInfo && meInfo.id && !meInfo.error) {
      facebookUserId = String(meInfo.id);
    }
  } catch {}

  let accountsError = null;
  try {
    const accRes = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/me/accounts?fields=id,name,category,access_token,instagram_business_account{id,username,profile_picture_url}&access_token=${encodeURIComponent(
        cleanToken
      )}`
    );
    const accData = await accRes.json();

    if (accData && accData.error) {
      accountsError = accData.error.message;
      throw new Error(accData.error.message || 'Meta Access Token doğrulanamadı.');
    }

    const pages = Array.isArray(accData && accData.data) ? accData.data : [];
    if (pages.length > 0) {
      const selected =
        (pageId && pages.find((p) => String(p.id) === pageId)) ||
        pages.find((p) => p.instagram_business_account && p.instagram_business_account.id) ||
        pages[0];

      pageId = String(selected.id);
      pageName = selected.name || '';
      if (selected.access_token) pageAccessToken = selected.access_token;
      if (selected.instagram_business_account && selected.instagram_business_account.id) {
        instagramAccountId = String(selected.instagram_business_account.id);
        instagramUsername = selected.instagram_business_account.username || '';
        instagramProfilePicUrl = selected.instagram_business_account.profile_picture_url || '';
      }
    }
  } catch (err) {
    const meRes = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/me?fields=id,name,instagram_business_account{id,username,profile_picture_url}&access_token=${encodeURIComponent(
        cleanToken
      )}`
    );
    const meData = await meRes.json();
    if (meData && meData.error) {
      throw new Error(`Meta Token Doğrulama Hatası: ${meData.error.message}`);
    }
    if (meData && meData.instagram_business_account && meData.instagram_business_account.id) {
      pageId = pageId || String(meData.id);
      pageName = meData.name || '';
      instagramAccountId = String(meData.instagram_business_account.id);
      instagramUsername = meData.instagram_business_account.username || '';
      instagramProfilePicUrl = meData.instagram_business_account.profile_picture_url || '';
    } else if (!explicitPageId && !explicitInstagramId) {
      const grantedList = permInfo.granted.length ? permInfo.granted.join(', ') : 'bilinmiyor';
      const missingPerms = REQUIRED_SOCIAL_PERMISSIONS.filter((p) => !permInfo.granted.includes(p));
      if (permInfo.granted.some((p) => p.startsWith('whatsapp_')) && missingPerms.length > 0) {
        throw new Error(
          `Bu token yalnızca WhatsApp izinlerine sahip (${grantedList}). Facebook/Instagram paylaşımı için şu izinlerle yeni token alın: ${missingPerms.join(', ')}`
        );
      }
      throw new Error(
        `Meta Token üzerinde yönetilen Facebook Sayfası veya Instagram Business hesabı bulunamadı. (${
          accountsError || err.message
        }) — Mevcut izinler: ${grantedList}`
      );
    }
  }

  if (!pageId && !instagramAccountId) {
    const grantedList = permInfo.granted.length ? permInfo.granted.join(', ') : 'yok';
    const missingPerms = REQUIRED_SOCIAL_PERMISSIONS.filter((p) => !permInfo.granted.includes(p));
    if (missingPerms.length > 0) {
      throw new Error(
        `Token'da Facebook/Instagram yayınlama izinleri eksik! Mevcut: [${grantedList}]. Eksik: [${missingPerms.join(', ')}].`
      );
    }
    throw new Error(
      'Token geçerli ancak bağlı bir Facebook Sayfası veya Instagram Profesyonel Hesabı seçilmemiş.'
    );
  }

  if (pageId && !instagramAccountId) {
    try {
      const pgRes = await fetch(
        `https://graph.facebook.com/${GRAPH_VERSION}/${pageId}?fields=name,instagram_business_account{id,username,profile_picture_url}&access_token=${encodeURIComponent(
          pageAccessToken
        )}`
      );
      const pgData = await pgRes.json();
      if (pgData && pgData.name) pageName = pgData.name;
      if (pgData && pgData.instagram_business_account && pgData.instagram_business_account.id) {
        instagramAccountId = String(pgData.instagram_business_account.id);
        instagramUsername = pgData.instagram_business_account.username || '';
        instagramProfilePicUrl = pgData.instagram_business_account.profile_picture_url || '';
      }
    } catch {}
  }

  return {
    facebookUserId,
    pageId,
    pageName,
    pageAccessToken,
    instagramAccountId,
    instagramUsername,
    instagramProfilePicUrl,
    permissions: permInfo.granted,
  };
}

async function saveManualMetaCredentials({
  companyKey = DEFAULT_COMPANY_KEY,
  accessToken,
  facebookPageId = '',
  instagramAccountId = '',
  brandWebsite = 'www.tedarikci.org.tr',
  brandDisplayName = 'Kurumsal Tedarikçi',
  brandTopicGroup = 'all',
  autoPostEnabled = true,
  autoPostHour = 11,
  autoPostMediaMode = 'both',
  autoPostPlatforms = ['facebook', 'instagram'],
  connectedBy = null,
}) {
  const exchanged = await exchangeForLongLivedToken(accessToken);
  const discovered = await inspectMetaTokenAndDiscoverAccounts({
    accessToken: exchanged.accessToken,
    explicitPageId: facebookPageId,
    explicitInstagramId: instagramAccountId,
  });

  const integration = await MetaIntegration.findOneAndUpdate(
    { companyKey },
    {
      $set: {
        companyKey,
        facebookUserId: discovered.facebookUserId,
        facebookPageId: discovered.pageId,
        facebookPageName: discovered.pageName,
        instagramAccountId: discovered.instagramAccountId,
        instagramUsername: discovered.instagramUsername,
        instagramProfilePicUrl: discovered.instagramProfilePicUrl,
        encryptedAccessToken: discovered.pageAccessToken,
        tokenExpiresAt: exchanged.expiresAt,
        permissions: discovered.permissions || [],
        status: 'connected',
        brandWebsite: brandWebsite || 'www.tedarikci.org.tr',
        brandDisplayName: brandDisplayName || 'Kurumsal Tedarikçi',
        brandTopicGroup: brandTopicGroup || 'all',
        autoPostEnabled: Boolean(autoPostEnabled),
        autoPostHour: Number(autoPostHour ?? 11),
        autoPostMediaMode: autoPostMediaMode || 'both',
        autoPostPlatforms: Array.isArray(autoPostPlatforms) && autoPostPlatforms.length ? autoPostPlatforms : ['facebook', 'instagram'],
        lastSyncedAt: new Date(),
        ...(connectedBy ? { connectedBy } : {}),
      },
    },
    { upsert: true, new: true }
  );

  return integration;
}

async function handleMetaCallback({ code, companyKey = DEFAULT_COMPANY_KEY, redirectUri }) {
  const appId = String(process.env.META_APP_ID || '').trim();
  const appSecret = String(process.env.META_APP_SECRET || '').trim();

  if (!appId || !appSecret) {
    throw new Error('META_APP_ID ve META_APP_SECRET tanımlı değil. OAuth geri dönüşü tamamlanamaz.');
  }
  if (!code || String(code).trim() === '') {
    throw new Error('Meta OAuth authorization code parametresi eksik.');
  }

  const tokenRes = await fetch(
    `https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token?client_id=${encodeURIComponent(
      appId
    )}&redirect_uri=${encodeURIComponent(redirectUri)}&client_secret=${encodeURIComponent(
      appSecret
    )}&code=${encodeURIComponent(code)}`
  );
  const tokenData = await tokenRes.json();
  if ((tokenData && tokenData.error) || !(tokenData && tokenData.access_token)) {
    throw new Error((tokenData && tokenData.error && tokenData.error.message) || 'Meta OAuth Access Token alınamadı.');
  }

  return saveManualMetaCredentials({ companyKey, accessToken: tokenData.access_token });
}

async function publishToFacebookPage({ pageId, accessToken, caption, mediaUrl, videoUrl, mediaType }) {
  if (!pageId) throw new Error('Facebook Page ID tanımlı değil.');

  if (mediaType === 'video' && videoUrl) {
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${pageId}/videos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file_url: videoUrl, description: caption, access_token: accessToken }),
    });
    const data = await res.json();
    if (data.error) throw new Error(`Facebook Video Hatası: ${data.error.message}`);
    return data.id || data.post_id;
  }

  if (mediaUrl) {
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${pageId}/photos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: mediaUrl, caption, access_token: accessToken }),
    });
    const data = await res.json();
    if (data.error) throw new Error(`Facebook Fotoğraf Hatası: ${data.error.message}`);
    return data.post_id || data.id;
  }

  const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${pageId}/feed`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: caption, access_token: accessToken }),
  });
  const data = await res.json();
  if (data.error) throw new Error(`Facebook Feed Hatası: ${data.error.message}`);
  return data.id;
}

async function publishToInstagram({ igUserId, accessToken, caption, mediaUrl, videoUrl, mediaType }) {
  if (!igUserId) throw new Error('Bağlı Instagram Business Account ID bulunamadı.');

  const isVideo = mediaType === 'video' && Boolean(videoUrl);
  if (!isVideo && !mediaUrl) {
    throw new Error('Instagram paylaşımı için görsel (mediaUrl) veya video (videoUrl) zorunludur.');
  }

  const createPayload = isVideo
    ? { media_type: 'REELS', video_url: videoUrl, caption, access_token: accessToken }
    : { image_url: mediaUrl, caption, access_token: accessToken };

  const containerRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${igUserId}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(createPayload),
  });
  const containerData = await containerRes.json();
  if (containerData.error) {
    throw new Error(`Instagram Medya Oluşturma Hatası: ${containerData.error.message}`);
  }

  const creationId = containerData.id;
  if (!creationId) throw new Error('Instagram medya container ID dönmedi.');

  const maxChecks = isVideo ? 20 : 6;
  for (let i = 0; i < maxChecks; i++) {
    await new Promise((r) => setTimeout(r, isVideo ? 3000 : 1500));
    const statusRes = await fetch(
      `https://graph.facebook.com/${GRAPH_VERSION}/${creationId}?fields=status_code,status&access_token=${encodeURIComponent(
        accessToken
      )}`
    );
    const statusData = await statusRes.json();
    if (statusData.status_code === 'FINISHED') break;
    if (statusData.status_code === 'ERROR') {
      throw new Error(`Instagram video/görsel işleme hatası: ${statusData.status || 'Bilinmeyen hata'}`);
    }
  }

  const publishRes = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${igUserId}/media_publish`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ creation_id: creationId, access_token: accessToken }),
  });
  const publishData = await publishRes.json();
  if (publishData.error) {
    throw new Error(`Instagram Yayınlama Hatası: ${publishData.error.message}`);
  }
  return publishData.id;
}

async function publishSocialPost({ postId, companyKey = DEFAULT_COMPANY_KEY }) {
  const post = await SocialMediaPost.findOne({ _id: postId, companyKey });
  if (!post) throw new Error('Gönderi bulunamadı.');

  const integration = await MetaIntegration.findOne({ companyKey, status: 'connected' });
  const fallbackToken = process.env.META_PAGE_ACCESS_TOKEN;
  const fallbackPageId = process.env.META_FACEBOOK_PAGE_ID;
  const fallbackIgId = process.env.META_INSTAGRAM_ACCOUNT_ID;

  const accessToken = (integration && integration.encryptedAccessToken) || fallbackToken;
  const pageId = (integration && integration.facebookPageId) || fallbackPageId;
  const igUserId = (integration && integration.instagramAccountId) || fallbackIgId;

  if (!accessToken) {
    throw new Error('Aktif Meta (Facebook & Instagram) bağlantısı bulunamadı. Lütfen önce Meta Token bağlayın.');
  }

  post.status = 'publishing';
  await post.save();

  const errors = [];
  let fbId = post.facebookPostId || '';
  let igId = post.instagramMediaId || '';

  const targets = Array.isArray(post.platforms) && post.platforms.length ? post.platforms : ['facebook', 'instagram'];

  if (targets.includes('facebook') && pageId) {
    try {
      fbId = await publishToFacebookPage({
        pageId,
        accessToken,
        caption: post.caption,
        mediaUrl: post.mediaUrl,
        videoUrl: post.videoUrl,
        mediaType: post.mediaType,
      });
    } catch (e) {
      errors.push(`FB: ${e.message}`);
    }
  }

  if (targets.includes('instagram') && igUserId) {
    try {
      igId = await publishToInstagram({
        igUserId,
        accessToken,
        caption: post.caption,
        mediaUrl: post.mediaUrl,
        videoUrl: post.videoUrl,
        mediaType: post.mediaType,
      });
    } catch (e) {
      errors.push(`IG: ${e.message}`);
    }
  }

  if (!fbId && !igId && errors.length > 0) {
    post.status = 'failed';
    post.errorDetails = errors.join(' | ');
    await post.save();
    throw new Error(post.errorDetails);
  }

  post.facebookPostId = fbId;
  post.instagramMediaId = igId;
  post.status = 'published';
  post.publishedAt = new Date();
  post.errorDetails = errors.length ? errors.join(' | ') : '';
  await post.save();

  return post;
}

async function runScheduledSocialPosts({ companyKey = DEFAULT_COMPANY_KEY } = {}) {
  const now = new Date();
  const duePosts = await SocialMediaPost.find({
    companyKey,
    status: 'scheduled',
    scheduledAt: { $lte: now },
  }).limit(10);

  const results = [];
  for (const p of duePosts) {
    try {
      const published = await publishSocialPost({ postId: p._id, companyKey });
      results.push({ postId: p._id, status: published.status });
    } catch (err) {
      results.push({ postId: p._id, status: 'failed', error: err.message });
    }
  }
  return results;
}

module.exports = {
  getMetaAuthUrl,
  inspectMetaTokenPermissions,
  exchangeForLongLivedToken,
  inspectMetaTokenAndDiscoverAccounts,
  saveManualMetaCredentials,
  handleMetaCallback,
  publishSocialPost,
  runScheduledSocialPosts,
};
