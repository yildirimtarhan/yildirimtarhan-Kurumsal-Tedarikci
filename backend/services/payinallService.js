const crypto = require('crypto');
const https = require('https');
const http = require('http');

const TEST_BASE_URL = 'https://payinallpostestapi.erpapay.com';
const PROD_BASE_URL = 'https://payinallposapi.erpapay.com';

// Payinall dokümantasyonundaki resmi test bilgileri (sadece PAYINALL_ENV=test iken fallback)
const DEFAULT_TEST_MERCHANT_ID = '687f626b3c88616d096815ef';
const DEFAULT_TEST_SECRET_KEY = 'Xfur6QewXiKMHXsPJmnRrJkF';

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
      MerchantId: cfg.merchantId,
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

  const signature = createSignature({
    secretKey: cfg.secretKey,
    merchantId: cfg.merchantId,
    transactionId,
    transactionTime,
    amount: numericAmount,
    currency,
    installment: cleanInstallment,
    cardNumber: cleanCard,
    useBinOnly: false,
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
 */
async function refundPayment({ transactionId, makerDescription = 'Musteri iade talebi', amount, status = 1 }) {
  const cfg = getConfig();
  if (!cfg.configured) {
    throw new Error('Payinall MerchantId / SecretKey yapılandırılmamış.');
  }

  const payload = {
    payorderId: String(transactionId),
    merchantId: cfg.merchantId,
    secretKey: cfg.secretKey,
    makerDescription: String(makerDescription || 'Musteri iade talebi'),
    status: Number(status || 1),
  };
  if (amount != null && Number(amount) > 0) {
    payload.amount = Number(Number(amount).toFixed(2));
  }
  if (cfg.subMerchantId) {
    payload.SubMerchantId = cfg.subMerchantId;
  }

  return postJson('/api/refund/v1/create/refund', payload);
}

module.exports = {
  getConfig,
  createSignature,
  queryBin,
  init3DPayment,
  complete3DPayment,
  getPaymentInfo,
  voidPayment,
  refundPayment,
};
