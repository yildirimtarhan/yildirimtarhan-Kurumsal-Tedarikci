const crypto = require('crypto');
const https = require('https');
const http = require('http');

const TEST_BASE_URL = 'https://payinallpostestapi.erpapay.com';
const PROD_BASE_URL = 'https://payinallposapi.erpapay.com';

// Payinall dokümantasyonundaki resmi test bilgileri (sadece PAYINALL_ENV=test iken fallback)
const DEFAULT_TEST_MERCHANT_ID = '687f626b3c88616d096815ef';
const DEFAULT_TEST_SECRET_KEY = 'Xfur6QewXiKMHXsPJmnRrJkF';
const OFFICIAL_TEST_CARD_NUMBER = '4876125794792381';

// Payinall resmi hata kodları referans tablosu
const PAYINALL_ERROR_CODES = Object.freeze({
  '6648': 'Bu işlemde hata oluştu.',
  '7101': 'BIN numarası kayıtlı değil.',
  '7105': 'Sistem hatası.',
  '7199': 'Kart numarası geçersiz formatta.',
  '7201': 'Sisteme kayıtlı aktif bir MerchantId bulunamadı.',
  '7202': 'UserId bulunamadı.',
  '7203': 'EntegratorId bulunamadı.',
  '7211': 'TransactionId benzersiz olmalıdır.',
  '7213': 'Üye işyeri saat kısıtlaması bulunmaktadır.',
  '7214': 'Aynı gün içinde işlem kısıtı bulunmaktadır.',
  '7215': 'Üye işyeri için minimum limit kısıtlaması bulunmaktadır.',
  '7216': 'Üye işyeri için maksimum limit kısıtlaması bulunmaktadır.',
  '7217': 'Üye işyeri için günlük toplam limit kısıtlaması bulunmaktadır.',
  '7218': 'Üye işyeri için aylık toplam limit kısıtlaması bulunmaktadır.',
  '7220': 'İmza uyuşmazlığı (Signature not match).',
  '7221': 'BIN numarası kayıtlı değil.',
  '7222': 'Para birimi (Currency) kodu hatalı.',
  '7223': 'Üye işyeri yurtdışı kartlara kapalı.',
  '7224': 'Gateway bulunamadı.',
  '7225': 'MerchantGroup bulunamadı.',
  '7226': 'Ödeme kaydı (Payorder) kaydedilemedi.',
  '7227': 'Şu an taksitli işlem yapılamamaktadır.',
  '7228': 'Ödeme kaydı (Payorder) bulunamadı.',
  '7229': 'Banka işlemi kabul etmedi.',
  '7231': 'Kart güvenlik kısıtlamasına takıldı.',
  '7232': 'İşlem saat kısıtlaması bulunmaktadır.',
  '7233': 'Yurtdışı kartlara taksit yapılamaz.',
  '7234': 'Açıklama alanı sayısal değer olmalıdır.',
  '7235': 'Kullandığınız banka ön provizyon uyumlu değildir.',
  '7236': 'Secret Key bilginizi kontrol ediniz.',
  '7237': 'Aynı kart ile kısa süre içinde birden fazla işlem yapılamaz.',
  '7238': 'Firma tanımınız gereği 5000 TL üzerinde 6 taksitten fazla yapılamaz.',
  '7239': 'Firma valör çekim yapmaya uygun değil.',
  '7240': 'Kullandığınız banka için PF tanımı eksik.',
  '7259': 'Kullanıcı güvenlik kısıtlamasına takıldı.',
  '7260': 'Payinall hesabına reyon olarak kayıtlı değilsiniz.',
  '7628': 'Ödeme kaydı (Payorder) bulunamadı.',
  '7629': 'Geçersiz para birimi bilgisi (TRY gönderilmelidir).',
  '7891': 'Bloke edilecek gün sayısı belirtilmemiş.',
  '7892': 'Bloke bilgilerinde eksik alan var.',
  '7893': 'Bloke bilgilerinde eksik alan var.',
  '7894': 'Bloke edilecek gün sayısı 0 olamaz.',
  '7895': 'Üye işyeri gün sonu saat kısıtlaması bulunmaktadır.',
  '9977': 'Kullandığınız banka bulunamadı.',
  '9979': 'Onaylanmamış üye işyeri.',
  '9980': 'Kartınızla taksitli işlem yapılamamaktadır.',
  '9981': 'Tanımlı olmayan IP hatası (IP whitelist gerekli).',
  '9998': 'Müşteriye kapalı banka.',
});

function resolveErrorMessage(data, fallback = 'Ödeme işlemi tamamlanamadı.') {
  const code = String(data?.MessageCode || data?.code || '').trim();
  const userMsg = String(data?.UserMessage || data?.Message || data?.message || '').trim();
  const mapped = code && PAYINALL_ERROR_CODES[code] ? PAYINALL_ERROR_CODES[code] : '';
  if (userMsg && code) return `${userMsg} (Kod: ${code})`;
  if (mapped && code) return `${mapped} (Kod: ${code})`;
  return userMsg || mapped || fallback;
}

function getConfig() {
  const envMode = String(process.env.PAYINALL_ENV || 'test').trim().toLowerCase();
  const isProd = envMode === 'prod' || envMode === 'production' || envMode === 'live';

  const merchantId = String(
    process.env.PAYINALL_MERCHANT_ID || (isProd ? '' : DEFAULT_TEST_MERCHANT_ID)
  ).trim();
  const secretKey = String(
    process.env.PAYINALL_SECRET_KEY || (isProd ? '' : DEFAULT_TEST_SECRET_KEY)
  ).trim();
  const subMerchantId = String(process.env.PAYINALL_SUB_MERCHANT_ID || '').trim();
  const baseUrl = String(
    process.env.PAYINALL_BASE_URL || (isProd ? PROD_BASE_URL : TEST_BASE_URL)
  ).replace(/\/+$/, '');

  return {
    env: isProd ? 'prod' : 'test',
    isProd,
    baseUrl,
    merchantId,
    secretKey,
    subMerchantId,
    configured: Boolean(merchantId && secretKey),
  };
}

/**
 * Payinall HMAC-SHA512 imza oluşturma.
 * Sıra: secretKey + MerchantId + TransactionId + TransactionTime + Amount + Currency + Installment + CardNumber
 */
function createSignature({
  secretKey,
  merchantId,
  transactionId,
  transactionTime,
  amount,
  currency = 'TRY',
  installment = '1',
  cardNumber,
  useBinOnly = false,
}) {
  const cardPart = useBinOnly ? String(cardNumber || '').slice(0, 6) : String(cardNumber || '');
  const message =
    String(secretKey) +
    String(merchantId) +
    String(transactionId) +
    String(transactionTime) +
    String(amount) +
    String(currency) +
    String(installment) +
    cardPart;

  return crypto
    .createHmac('sha512', String(secretKey))
    .update(message, 'utf8')
    .digest('hex');
}

function postJson(path, payload, timeoutMs = 25000) {
  const cfg = getConfig();
  const urlStr = `${cfg.baseUrl}${path}`;
  const u = new URL(urlStr);
  const bodyStr = JSON.stringify(payload);
  const isHttps = u.protocol === 'https:';
  const transport = isHttps ? https : http;

  return new Promise((resolve, reject) => {
    const req = transport.request(
      {
        hostname: u.hostname,
        port: u.port || (isHttps ? 443 : 80),
        path: u.pathname + u.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'Content-Length': Buffer.byteLength(bodyStr, 'utf8'),
        },
        timeout: timeoutMs,
        // Canlı ortamda (prod) TLS doğrulaması her zaman sıkı (true); sadece test sandbox sertifikası süresi dolduğunda gevşetilir
        ...(isHttps ? { rejectUnauthorized: cfg.isProd ? true : false } : {}),
      },
      (res) => {
        const chunks = [];
        res.on('data', (d) => chunks.push(d));
        res.on('end', () => {
          const rawText = Buffer.concat(chunks).toString('utf8');
          let data = null;
          try {
            data = rawText ? JSON.parse(rawText) : {};
          } catch {
            data = { raw: rawText };
          }
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode,
            url: urlStr,
            data,
          });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Payinall API zaman aşımı (25s)'));
    });
    req.on('error', reject);
    req.write(bodyStr);
    req.end();
  });
}

/**
 * 1) Taksit & BIN Sorgulama
 * POST /api/payment3d/bin/v1
 */
async function queryBin(binCode) {
  const cfg = getConfig();
  if (!cfg.configured) {
    throw new Error('Payinall MerchantId / SecretKey yapılandırılmamış.');
  }
  const cleanBin = String(binCode || '').replace(/\D/g, '').slice(0, 6);
  if (cleanBin.length < 6) {
    throw new Error('BIN sorgulama için kartın ilk 6 hanesi gereklidir.');
  }
  return postJson(
    '/api/payment3d/bin/v1',
    {
      MerchantId: cfg.subMerchantId || cfg.merchantId,
      BinCode: cleanBin,
    },
    7000
  );
}

/**
 * 2) 3D Secure Ödeme Başlatma (Aşama 1)
 * POST /api/payment3d/secure3D/v1
 */
async function init3DPayment({
  amount,
  transactionId,
  basketId,
  backrefUrl,
  cardNumber,
  cardExpireMonth,
  cardExpireYear,
  cardSecurityCode,
  cardOwner,
  clientIp,
  description = 'Kurumsal Tedarikci Siparis Odemesi',
  installment = '1',
  currency = 'TRY',
  language = 'TR',
}) {
  const cfg = getConfig();
  if (!cfg.configured) {
    throw new Error('Payinall MerchantId / SecretKey yapılandırılmamış.');
  }

  const cleanCard = String(cardNumber || '').replace(/\D/g, '');
  const cleanMonth = String(cardExpireMonth || '').replace(/\D/g, '').padStart(2, '0').slice(0, 2);
  let cleanYear = String(cardExpireYear || '').replace(/\D/g, '');
  if (cleanYear.length === 4) cleanYear = cleanYear.slice(-2);
  const cleanCvv = String(cardSecurityCode || '').replace(/\D/g, '').slice(0, 4);
  const cleanInstallment = String(Math.max(1, parseInt(installment, 10) || 1));
  const numericAmount = Number(Number(amount).toFixed(2));
  const transactionTime = String(Date.now());

  const useBinOnly = String(process.env.PAYINALL_SIGN_CARD_BIN_ONLY || '').trim().toLowerCase() === 'true';

  const signature = createSignature({
    secretKey: cfg.secretKey,
    merchantId: cfg.merchantId,
    transactionId,
    transactionTime,
    amount: numericAmount,
    currency,
    installment: cleanInstallment,
    cardNumber: cleanCard,
    useBinOnly,
  });

  const payload = {
    MerchantId: cfg.merchantId,
    Language: language,
    TransactionId: String(transactionId),
    BackrefUrl: String(backrefUrl),
    Currency: currency,
    Installment: cleanInstallment,
    Description: String(description).slice(0, 200),
    BasketId: String(basketId),
    PaymentChannel: 'Api',
    Amount: numericAmount,
    CardNumber: cleanCard,
    CardExpireMonth: cleanMonth,
    CardExpireYear: cleanYear,
    CardSecurityCode: cleanCvv,
    CardOwner: String(cardOwner || '').trim(),
    ClientIp: String(clientIp || '127.0.0.1'),
    TransactionTime: transactionTime,
    Signature: signature,
  };

  if (cfg.subMerchantId) {
    payload.SubMerchantId = cfg.subMerchantId;
  }

  return postJson('/api/payment3d/secure3D/v1', payload);
}

/**
 * 3) 3D Secure Ödeme Tamamlama (Aşama 2 / Callback sonrası)
 * POST /api/payment3d/complete3dpayment/v1
 * Not: smsCode sadece TEST ortamında gönderilir ("000000"), PROD ortamında gönderilmez.
 */
async function complete3DPayment({ transactionId, smsCode }) {
  const cfg = getConfig();
  if (!cfg.configured) {
    throw new Error('Payinall MerchantId / SecretKey yapılandırılmamış.');
  }

  const payload = {
    MerchantId: cfg.merchantId,
    TransactionId: String(transactionId),
  };

  if (!cfg.isProd) {
    payload.smsCode = String(smsCode || '000000');
  }
  if (cfg.subMerchantId) {
    payload.SubMerchantId = cfg.subMerchantId;
  }

  return postJson('/api/payment3d/complete3dpayment/v1', payload);
}

/**
 * 4) İşlem Sorgulama
 * POST /api/payment3d/paymentInfo/v1
 */
async function getPaymentInfo(transactionId) {
  const cfg = getConfig();
  if (!cfg.configured) {
    throw new Error('Payinall MerchantId / SecretKey yapılandırılmamış.');
  }

  const payload = {
    MerchantId: cfg.merchantId,
    TransactionId: String(transactionId),
  };
  if (cfg.subMerchantId) {
    payload.SubMerchantId = cfg.subMerchantId;
  }

  return postJson('/api/payment3d/paymentInfo/v1', payload);
}

/**
 * 5) İptal (Void — Aynı Gün)
 * POST /api/void/v1/create/void
 */
async function voidPayment(transactionId) {
  const cfg = getConfig();
  if (!cfg.configured) {
    throw new Error('Payinall MerchantId / SecretKey yapılandırılmamış.');
  }

  const payload = {
    payorderId: String(transactionId),
    merchantId: cfg.merchantId,
    secretKey: cfg.secretKey,
  };
  if (cfg.subMerchantId) {
    payload.SubMerchantId = cfg.subMerchantId;
  }

  return postJson('/api/void/v1/create/void', payload);
}

/**
 * 6) İade (Refund — Tam veya Parçalı)
 * POST /api/refund/v1/create/refund
 * Not: Payinall dokümantasyonuna göre iade statü kodu status: 4'tür.
 */
async function refundPayment({ transactionId, makerDescription = 'Musteri iade talebi', amount, status = 4 }) {
  const cfg = getConfig();
  if (!cfg.configured) {
    throw new Error('Payinall MerchantId / SecretKey yapılandırılmamış.');
  }

  const payload = {
    payorderId: String(transactionId),
    merchantId: cfg.merchantId,
    secretKey: cfg.secretKey,
    makerDescription: String(makerDescription || 'Musteri iade talebi'),
    status: Number(status || 4),
  };
  if (amount != null && Number(amount) > 0) {
    payload.amount = Number(Number(amount).toFixed(2));
  }
  if (cfg.subMerchantId) {
    payload.SubMerchantId = cfg.subMerchantId;
  }

  return postJson('/api/refund/v1/create/refund', payload);
}

/**
 * 7) Link ile Ödeme
 * POST /api/payorderlink/createpaylink
 */
async function createPayLink({ backrefUrl }) {
  const cfg = getConfig();
  if (!cfg.configured) {
    throw new Error('Payinall MerchantId / SecretKey yapılandırılmamış.');
  }
  return postJson('/api/payorderlink/createpaylink', {
    merchantId: cfg.merchantId,
    secretKey: cfg.secretKey,
    backrefUrl: String(backrefUrl),
  });
}

module.exports = {
  OFFICIAL_TEST_CARD_NUMBER,
  PAYINALL_ERROR_CODES,
  resolveErrorMessage,
  getConfig,
  createSignature,
  queryBin,
  init3DPayment,
  complete3DPayment,
  getPaymentInfo,
  voidPayment,
  refundPayment,
  createPayLink,
};
