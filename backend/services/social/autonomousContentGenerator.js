const fs = require('fs');
const path = require('path');
const os = require('os');
const https = require('https');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { promisify } = require('util');
const cloudinary = require('cloudinary').v2;

const execFileAsync = promisify(execFile);

const HAS_CLOUDINARY = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
);

if (HAS_CLOUDINARY) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
}

const PUBLIC_ROOT = path.resolve(__dirname, '../../../public');

function toDataUri(relPath) {
  const full = path.join(PUBLIC_ROOT, relPath);
  if (!fs.existsSync(full)) return '';
  const ext = path.extname(full).toLowerCase();
  const mime =
    ext === '.svg'
      ? 'image/svg+xml'
      : ext === '.webp'
      ? 'image/webp'
      : ext === '.jpg' || ext === '.jpeg'
      ? 'image/jpeg'
      : 'image/png';
  const b64 = fs.readFileSync(full).toString('base64');
  return `data:${mime};base64,${b64}`;
}

function getLogoMap() {
  return {
    brandLogo: toDataUri('images/logo.png'),
    heroVisual: toDataUri('images/kurumsal_pazarlama_visual.png'),
    trendyol: toDataUri('images/marketplaces/trendyol.png'),
    hepsiburada: toDataUri('images/marketplaces/hepsiburada.webp'),
    n11: toDataUri('images/marketplaces/n11.jpg'),
    pazarama: toDataUri('images/marketplaces/pazarama.png'),
    idefix: toDataUri('images/marketplaces/idefix.webp'),
    pttavm: toDataUri('images/marketplaces/pttavm.webp'),
    ciceksepeti: toDataUri('images/marketplaces/ciceksepeti.jpg'),
    amazon: toDataUri('images/marketplaces/amazon.svg'),
  };
}

const SOCIAL_TOPICS = [
  {
    key: 'eimza_malimuhur',
    title: '1. e-İmza & Mali Mühür Hızlı Başvuru ve Aynı Gün Teslim',
    badge: '🔐 YETKİLİ E-İMZA & MALİ MÜHÜR',
    eyebrow: 'E-İMZA • MALİ MÜHÜR • AYNI GÜN TESLİM',
    headlineTop: 'RESMİ İŞLEMLERİNİZ İÇİN',
    headlineHighlight: 'HIZLI E-İMZA & MALİ MÜHÜR!',
    subheadline: '1, 2 ve 3 yıllık Nitelikli Elektronik Sertifika ve Mali Mühür başvurularında uzman destek.',
    voiceoverText:
      'Şirket kuruluşu, e-fatura geçişi ve tüm resmi işlemleriniz için e-imza ve mali mühür başvurularınızı bekletmeyin! Kurumsal Tedarikçi ile aynı gün kurulum ve kesintisiz teknik destek avantajından yararlanın. Hemen tedarikci.org.tr adresinden online başvurunuzu tamamlayın!',
    features: [
      {
        icon: '🔐',
        title: 'Nitelikli e-İmza',
        desc: '1, 2 ve 3 yıllık paketler, USB Token ve uzaktan hızlı kurulum desteği',
      },
      {
        icon: '🏛️',
        title: 'Mali Mühür Desteği',
        desc: 'TÜBİTAK KamuSM başvuru takibi, pin aktivasyonu ve GİB portal kurulumu',
      },
      {
        icon: '⚡',
        title: 'Aynı Gün Aktivasyon',
        desc: 'Belgelerinizle dakikalar içinde başvuru ve 7/24 uzman teknik destek',
      },
    ],
    logoSectionLabel: 'RESMİ E-DÖNÜŞÜM HİZMETLERİ & YETKİLİ ÇÖZÜMLER',
    logoGridType: 'edonusum',
    footerLeft: '✅ Resmi İşlemlerde Güvenilir Çözüm Ortağınız',
    defaultCaption: `🔐 Resmi İşlemleriniz İçin Hızlı e-İmza & Mali Mühür Çözümleri!

Kurumsal Tedarikçi ile e-İmza ve Mali Mühür süreçlerinizde zaman kaybetmeyin:

✅ 1, 2 ve 3 Yıllık Nitelikli e-İmza Paketleri
🏛️ Mali Mühür Başvuru Takibi ve GİB Kurulum Desteği
⚡ Aynı Gün Teslimat ve Uzaktan Teknik Kurulum
🛡️ KEP, e-Fatura ve Tüm Kamu Portalları ile %100 Uyum

👉 Hemen online başvurun: www.tedarikci.org.tr

#KurumsalTedarikçi #eİmza #MaliMühür #eDönüşüm #eFatura #KEP #ŞirketKuruluşu #GİB #DijitalDönüşüm #Ankara`,
  },
  {
    key: 'efatura_edonusum',
    title: '2. e-Fatura, e-Arşiv & e-İrsaliye (GİB E-Dönüşüm)',
    badge: '🧾 GİB UYUMLU E-DÖNÜŞÜM',
    eyebrow: 'E-FATURA • E-ARŞİV • E-İRSALİYE',
    headlineTop: 'TÜM E-FATURA VE E-ARŞİV',
    headlineHighlight: 'SÜREÇLERİNİZ TEK MERKEZDE!',
    subheadline: 'Ekonomik kontör paketleri, otomatik arşivleme ve muhasebe entegrasyonu ile hemen geçin.',
    voiceoverText:
      'Kağıt fatura maliyetlerine son verin, GİB uyumlu e-fatura ve e-arşiv sistemine dakikalar içinde geçin! Ekonomik kontör paketleri ve kesintisiz entegrasyon için hemen tedarikci.org.tr adresini ziyaret edin!',
    features: [
      {
        icon: '🧾',
        title: 'e-Fatura & e-Arşiv',
        desc: 'GİB standartlarında saniyeler içinde fatura kesme ve otomatik gönderim',
      },
      {
        icon: '🚚',
        title: 'e-İrsaliye & e-SMM',
        desc: 'Sevkiyat ve serbest meslek makbuzlarınızı dijital ortamda güvenle yönetin',
      },
      {
        icon: '💎',
        title: 'Avantajlı Kontör',
        desc: 'İşletmenizin hacmine özel esnek kontör paketleri ve 10 yıl güvenli arşiv',
      },
    ],
    logoSectionLabel: 'RESMİ E-DÖNÜŞÜM MODÜLLERİ',
    logoGridType: 'edonusum',
    footerLeft: '🧾 GİB Uyumlu Resmi E-Dönüşüm & Kontör Paketleri',
    defaultCaption: `🧾 Tüm e-Fatura, e-Arşiv ve e-İrsaliye Süreçleriniz Tek Merkezde!

Kağıt ve kargo maliyetlerini sıfırlayın, işletmenizi dijitalleştirin:

✅ GİB Uyumlu e-Fatura & e-Arşiv Portalı
🚚 e-İrsaliye ve e-SMM Desteği
💎 İşletmenize Özel Ekonomik Kontör Paketleri
🔄 Pazaryeri ve Ön Muhasebe Yazılımları ile Tam Entegrasyon

👉 Paketleri inceleyin: www.tedarikci.org.tr

#eFatura #eArşiv #eİrsaliye #eDönüşüm #KurumsalTedarikçi #ÖnMuhasebe #GİB #KOBİ #Ticaret #Otomasyon`,
  },
  {
    key: 'kep_tebligat',
    title: '3. KEP (Kayıtlı Elektronik Posta) & Resmi Tebligat',
    badge: '📩 RESMİ KEP & E-TEBLİGAT',
    eyebrow: 'KAYITLI ELEKTRONİK POSTA • İK BORDRO • HUKUKİ DELİL',
    headlineTop: 'RESMİ YAZIŞMALARDA',
    headlineHighlight: 'YASAL GÜVENCE: KEP!',
    subheadline: 'Resmi kurum yazışmaları, noter onaylı elektronik iletiler ve İK bordro gönderimleri.',
    voiceoverText:
      'Resmi yazışmalarınızda noter ve posta masraflarını ortadan kaldırın! Kayıtlı Elektronik Posta yani KEP hesabınızı Kurumsal Tedarikçi güvencesiyle dakikalar içinde aktif edin. Detaylar tedarikci.org.tr adresinde!',
    features: [
      {
        icon: '📩',
        title: 'Yasal Geçerlilik',
        desc: 'Hukuken kesin delil niteliğinde, zaman damgalı resmi elektronik yazışma',
      },
      {
        icon: '👔',
        title: 'İK & Bordro Gönderimi',
        desc: 'Personel maaş bordrolarını ve özlük bildirimlerini tek tıkla iletin',
      },
      {
        icon: '⚡',
        title: 'Hızlı Aktivasyon',
        desc: 'Kurumsal ve bireysel KEP adresi tahsisi ve anında kullanıma hazır kurulum',
      },
    ],
    logoSectionLabel: 'KEP • E-İMZA • MALİ MÜHÜR EKOSİSTEMİ',
    logoGridType: 'edonusum',
    footerLeft: '📩 Hukuki Delil Niteliğinde Resmi İletişim',
    defaultCaption: `📩 Resmi Yazışmalarınızda Yasal Güvence: KEP (Kayıtlı Elektronik Posta)!

Posta ve noter süreçlerini beklemeyin, kurumsal iletişiminizi dijitalleştirin:

✅ Hukuken Kesin Delil ve Zaman Damgalı İletim
👔 İK Bordro ve Resmi İhtarname Gönderimleri
🏛️ Kamu Kurumları ve Bankalarla Anında Resmi Yazışma
🔐 e-İmza ile Tam Uyumlu Güvenli Altyapı

👉 Hemen KEP hesabınızı açın: www.tedarikci.org.tr

#KEP #KayıtlıElektronikPosta #eİmza #KurumsalTedarikçi #ResmiYazışma #İK #Bordro #eDönüşüm #Hukuk #Kurumsal`,
  },
  {
    key: 'pazaryeri_entegrasyon',
    title: '4. Pazaryeri & E-Ticaret Tam Entegrasyon Çözümleri',
    badge: '🛒 PAZARYERİ ENTEGRASYONU',
    eyebrow: 'TRENDYOL • HEPSİBURADA • N11 • PAZARAMA • AMAZON',
    headlineTop: 'TÜM PAZARYERİ SİPARİŞLERİ',
    headlineHighlight: 'OTOMATİK FATURALANSIN!',
    subheadline: 'E-Ticaret mağazalarınızı e-Fatura ve stok yönetiminizle tek merkezden senkronize edin.',
    voiceoverText:
      'Trendyol, Hepsiburada, N11, Pazarama ve Amazon siparişlerinize tek tek fatura kesmeye son! Kurumsal Tedarikçi entegrasyon çözümleriyle siparişleriniz anında faturalansın, kargo barkodunuz hazır olsun. Hemen tedarikci.org.tr adresini inceleyin!',
    features: [
      {
        icon: '🛒',
        title: 'Çoklu Pazaryeri',
        desc: 'Trendyol, Hepsiburada, N11, Pazarama, İdefix ve Amazon tek panelde',
      },
      {
        icon: '🧾',
        title: 'Otomatik e-Fatura',
        desc: 'Gelen her sipariş için saniyeler içinde otomatik e-Arşiv / e-Fatura',
      },
      {
        icon: '📦',
        title: 'Stok & Kargo Senkronu',
        desc: 'Anlık stok güncelleme ve tek tıkla kargo barkodu yazdırma',
      },
    ],
    logoSectionLabel: 'ENTEGRE PAZARYERLERİ & E-TİCARET KANALLARI',
    logoGridType: 'marketplaces',
    footerLeft: '🛒 E-Ticaret ve Pazaryeri Otomasyon Çözümleri',
    defaultCaption: `🛒 Tüm Pazaryeri Siparişleriniz Otomatik Faturalansın!

E-Ticaret operasyonunuzu hızlandırın, manuel fatura yükünden kurtulun:

✅ Trendyol, Hepsiburada, N11, Pazarama, İdefix, PTT AVM, Çiçeksepeti & Amazon
🧾 Sipariş Geldiği Anda Otomatik e-Fatura & e-Arşiv Kesimi
📦 Anlık Stok Senkronizasyonu ve Kargo Barkodu Çıktısı
📊 Kârlılık, Komisyon ve Cari Hesap Takibi

👉 Detaylı bilgi için: www.tedarikci.org.tr

#PazaryeriEntegrasyonu #ETicaret #Trendyol #Hepsiburada #N11 #Pazarama #Amazon #eFatura #KurumsalTedarikçi`,
  },
  {
    key: 'kurumsal_it_tedarik',
    title: '5. Kurumsal IT Danışmanlığı, Donanım & Sunucu Tedariği',
    badge: '💻 KURUMSAL IT & TEDARİK',
    eyebrow: 'BİLGİ İŞLEM • SUNUCU • AĞ GÜVENLİĞİ • DONANIM',
    headlineTop: 'İŞLETMENİZ İÇİN UÇTAN UCA',
    headlineHighlight: 'KURUMSAL IT & TEDARİK!',
    subheadline: 'Sunucu altyapısı, kurumsal bilgisayar, barkod/yazarkasa donanımı ve 7/24 bakım anlaşmaları.',
    voiceoverText:
      'Şirketinizin tüm bilgi işlem, sunucu, ağ güvenliği ve donanım ihtiyaçlarında tek muhatap! Kurumsal Tedarikçi ile iş sürekliliğinizi garanti altına alın, profesyonel teklif için hemen tedarikci.org.tr adresini ziyaret edin!',
    features: [
      {
        icon: '💻',
        title: 'Kurumsal Donanım',
        desc: 'İş istasyonları, sunucular, barkod yazıcılar ve POS donanım tedariği',
      },
      {
        icon: '🛡️',
        title: 'Ağ & Siber Güvenlik',
        desc: 'Firewall, VPN, otomatik bulut yedekleme ve KVKK uyumlu altyapı',
      },
      {
        icon: '🤝',
        title: '7/24 Teknik Destek',
        desc: 'Yerinde ve uzaktan kurumsal IT bakım anlaşması ve hızlı müdahale',
      },
    ],
    logoSectionLabel: 'KURUMSAL BİLGİ İŞLEM & ALTYAPI ÇÖZÜMLERİ',
    logoGridType: 'it',
    footerLeft: '💻 Kurumsal IT Danışmanlığı & Teknoloji Tedariği',
    defaultCaption: `💻 İşletmeniz İçin Uçtan Uca Kurumsal IT & Teknoloji Tedariği!

Teknoloji altyapınızı profesyonel ellere emanet edin:

✅ Kurumsal Bilgisayar, Sunucu ve Ağ Donanımı Tedariği
🛡️ Firewall, Yedekleme ve KVKK Uyumlu Siber Güvenlik Çözümleri
🖨️ Barkod Yazıcı, El Terminali ve POS Donanımları
🤝 Yerinde & Uzaktan 7/24 Kurumsal Bakım Anlaşmaları

👉 Kurumsal teklif alın: www.tedarikci.org.tr

#KurumsalIT #Bilgiİşlem #Sunucu #SiberGüvenlik #DonanımTedariği #KurumsalTedarikçi #Teknoloji #B2B`,
  },
];

function renderBottomSectionHtml(topic, logos) {
  if (topic.logoGridType === 'marketplaces') {
    const items = [
      { src: logos.trendyol, alt: 'Trendyol' },
      { src: logos.hepsiburada, alt: 'Hepsiburada' },
      { src: logos.n11, alt: 'N11' },
      { src: logos.pazarama, alt: 'Pazarama' },
      { src: logos.idefix, alt: 'İdefix' },
      { src: logos.pttavm, alt: 'PTT AVM' },
      { src: logos.ciceksepeti, alt: 'Çiçeksepeti' },
      { src: logos.amazon, alt: 'Amazon' },
    ];
    return `
      <div class="section-box">
        <div class="section-label">${topic.logoSectionLabel}</div>
        <div class="logo-grid-4">
          ${items
            .map(
              (item) =>
                `<div class="logo-card">${
                  item.src
                    ? `<img src="${item.src}" alt="${item.alt}"/>`
                    : `<span class="logo-name">${item.alt}</span>`
                }</div>`
            )
            .join('')}
        </div>
      </div>`;
  }

  if (topic.logoGridType === 'it') {
    const pills = [
      { title: 'Kurumsal Sunucu', sub: 'Yedekleme & Sanallaştırma' },
      { title: 'Ağ & Firewall', sub: 'KVKK & VPN Güvenliği' },
      { title: 'Barkod & POS', sub: 'Donanım Tedariği' },
      { title: '7/24 Bakım', sub: 'Yerinde & Uzaktan Destek' },
    ];
    return `
      <div class="section-box">
        <div class="section-label">${topic.logoSectionLabel}</div>
        <div class="carrier-grid">
          ${pills.map((p) => `<div class="carrier-pill">${p.title}<span>${p.sub}</span></div>`).join('')}
        </div>
      </div>`;
  }

  const edonusumPills = [
    { title: 'e-İmza', sub: '1-2-3 Yıl Token' },
    { title: 'Mali Mühür', sub: 'KamuSM & GİB' },
    { title: 'e-Fatura & e-Arşiv', sub: 'Kontör Paketleri' },
    { title: 'KEP Adresi', sub: 'Resmi Tebligat' },
  ];
  return `
    <div class="section-box">
      <div class="section-label">${topic.logoSectionLabel}</div>
      <div class="carrier-grid">
        ${edonusumPills.map((p) => `<div class="carrier-pill">${p.title}<span>${p.sub}</span></div>`).join('')}
      </div>
    </div>`;
}

function buildPosterHtml(
  topic,
  {
    width = 1080,
    height = 1080,
    step = 4,
    websiteUrl = 'www.tedarikci.org.tr',
    brandName = 'Kurumsal Tedarikçi',
    heroImageDataUri = '',
    subtitleText = '',
  } = {}
) {
  const logos = getLogoMap();
  const isVertical = height > width;
  const visualImg = heroImageDataUri || logos.heroVisual || logos.brandLogo;
  const cleanSite = String(websiteUrl || 'www.tedarikci.org.tr')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/$/, '');
  const cleanBrand = String(brandName || 'Kurumsal Tedarikçi').trim();
  const activeFeatureIndex = step === 2 ? 0 : step === 3 ? 1 : step === 4 ? 2 : -1;

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>
    @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800;900&display=swap');
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      width: ${width}px;
      height: ${height}px;
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: radial-gradient(circle at 50% 20%, #172554 0%, #090d16 55%, #050811 100%);
      color: #ffffff;
      overflow: hidden;
      position: relative;
    }
    .glow-orb {
      position: absolute;
      width: 700px;
      height: 700px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(249,115,22,0.25) 0%, transparent 70%);
      top: ${isVertical ? '8%' : '-10%'};
      left: 50%;
      transform: translateX(-50%);
      z-index: 1;
    }
    .container {
      position: relative;
      z-index: 2;
      width: 100%;
      height: 100%;
      padding: ${isVertical ? '64px 52px' : '44px 48px'};
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .top-bar { display: flex; align-items: center; justify-content: space-between; }
    .brand-pill {
      display: flex;
      align-items: center;
      gap: 12px;
      background: #ffffff;
      padding: 10px 22px;
      border-radius: 999px;
      box-shadow: 0 10px 30px rgba(0,0,0,0.45);
    }
    .brand-pill img { height: 42px; width: auto; object-fit: contain; }
    .brand-pill .brand-text { font-size: 20px; font-weight: 900; color: #0f172a; letter-spacing: -0.4px; }
    .tag-badge {
      background: linear-gradient(135deg, #f97316 0%, #ea580c 100%);
      color: #fff;
      font-weight: 800;
      font-size: 15px;
      letter-spacing: 0.8px;
      padding: 12px 24px;
      border-radius: 999px;
      text-transform: uppercase;
      box-shadow: 0 8px 24px rgba(249,115,22,0.4);
    }
    .hero-title { text-align: center; margin-top: ${isVertical ? '10px' : '8px'}; }
    .hero-title .eyebrow {
      display: inline-block;
      color: #fb923c;
      font-size: ${isVertical ? '20px' : '18px'};
      font-weight: 800;
      letter-spacing: 2px;
      text-transform: uppercase;
      margin-bottom: 10px;
    }
    .hero-title h1 {
      font-size: ${isVertical ? '52px' : '46px'};
      font-weight: 900;
      line-height: 1.12;
      letter-spacing: -1px;
      text-shadow: 0 6px 24px rgba(0,0,0,0.6);
    }
    .hero-title h1 span {
      background: linear-gradient(90deg, #ffedd5 0%, #fb923c 50%, #f97316 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
    }
    .hero-title p {
      margin-top: 10px;
      font-size: ${isVertical ? '22px' : '19px'};
      color: #cbd5e1;
      font-weight: 600;
    }
    .showcase-mockup {
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
      height: ${isVertical ? '460px' : '240px'};
      border-radius: 26px;
      overflow: hidden;
      border: 2.5px solid rgba(249,115,22,0.6);
      box-shadow: 0 25px 60px rgba(0,0,0,0.7);
      background: #0f172a;
      transform: scale(${step === 1 ? '0.98' : step === 2 ? '1.0' : '1.01'});
    }
    .showcase-mockup img { width: 100%; height: 100%; object-fit: cover; object-position: center 20%; }
    .showcase-badge {
      position: absolute;
      top: 16px;
      left: 16px;
      background: rgba(15,23,42,0.92);
      border: 1.5px solid #f97316;
      color: #fff;
      font-weight: 800;
      font-size: 15px;
      padding: 8px 18px;
      border-radius: 999px;
    }
    .subtitle-banner {
      display: ${subtitleText ? 'flex' : 'none'};
      position: absolute;
      bottom: 16px;
      left: 18px;
      right: 18px;
      background: rgba(9, 13, 22, 0.92);
      border: 2px solid #f97316;
      border-radius: 18px;
      padding: 12px 20px;
      align-items: center;
      justify-content: center;
      text-align: center;
      box-shadow: 0 12px 32px rgba(0,0,0,0.75);
    }
    .subtitle-banner span { font-size: ${isVertical ? '21px' : '17px'}; font-weight: 800; color: #ffffff; line-height: 1.3; }
    .feature-grid-3 {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
      opacity: ${step >= 2 ? 1 : 0.25};
    }
    .feature-card {
      background: linear-gradient(145deg, rgba(30,41,59,0.94), rgba(15,23,42,0.96));
      border: 1.5px solid rgba(249,115,22,0.35);
      border-radius: 20px;
      padding: 18px;
      display: flex;
      flex-direction: ${isVertical ? 'column' : 'row'};
      align-items: flex-start;
      gap: 12px;
    }
    .feature-card.active-card {
      border: 2.5px solid #ffffff;
      background: linear-gradient(145deg, #ea580c, #0f172a);
      transform: translateY(-4px) scale(1.02);
    }
    .feature-icon {
      width: 48px;
      height: 48px;
      border-radius: 14px;
      background: rgba(249,115,22,0.18);
      border: 1px solid rgba(249,115,22,0.45);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 24px;
      flex-shrink: 0;
    }
    .feature-card h3 { font-size: 18px; font-weight: 800; color: #ffffff; margin-bottom: 4px; }
    .feature-card p { font-size: 13.5px; color: #cbd5e1; font-weight: 600; line-height: 1.35; }
    .section-box {
      background: rgba(15, 23, 42, 0.9);
      border: 1.5px solid rgba(249, 115, 22, 0.45);
      border-radius: 26px;
      padding: 20px 24px;
      box-shadow: 0 20px 50px rgba(0,0,0,0.5);
      opacity: ${step >= 3 ? 1 : 0.2};
    }
    .section-label {
      font-size: 14px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 1.5px;
      color: #fdba74;
      margin-bottom: 14px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
    }
    .section-label::before, .section-label::after {
      content: "";
      height: 2px;
      width: 45px;
      background: linear-gradient(90deg, transparent, #f97316, transparent);
    }
    .logo-grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
    .logo-card {
      background: #ffffff;
      border-radius: 14px;
      height: 76px;
      padding: 8px 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 8px 20px rgba(0,0,0,0.28);
      overflow: hidden;
    }
    .logo-card img { max-height: 46px; max-width: 140px; width: auto; height: auto; object-fit: contain; }
    .logo-card .logo-name { font-size: 13px; font-weight: 800; color: #1e293b; }
    .carrier-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
    .carrier-pill {
      background: linear-gradient(135deg, #ffffff 0%, #f1f5f9 100%);
      color: #0f172a;
      border-radius: 16px;
      padding: 14px 10px;
      text-align: center;
      font-weight: 900;
      font-size: 15px;
      box-shadow: 0 8px 20px rgba(0,0,0,0.25);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
    }
    .carrier-pill span { font-size: 11px; font-weight: 700; color: #ea580c; text-transform: uppercase; }
    .footer-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: linear-gradient(90deg, rgba(249,115,22,0.25) 0%, rgba(15,23,42,0.95) 50%, rgba(249,115,22,0.25) 100%);
      border: 2px solid rgba(249,115,22,0.65);
      border-radius: 999px;
      padding: 14px 28px;
    }
    .footer-left { font-size: 17px; font-weight: 700; color: #f8fafc; }
    .cta-btn {
      background: linear-gradient(135deg, #f97316 0%, #ea580c 100%);
      color: #ffffff;
      font-size: 19px;
      font-weight: 900;
      padding: 12px 26px;
      border-radius: 999px;
      box-shadow: 0 8px 25px rgba(249,115,22,0.5);
    }
  </style></head><body>
    <div class="glow-orb"></div>
    <div class="container">
      <div class="top-bar">
        <div class="brand-pill">
          ${logos.brandLogo ? `<img src="${logos.brandLogo}" alt="Logo"/>` : ''}
          <span class="brand-text">${cleanBrand}</span>
        </div>
        <div class="tag-badge">${topic.badge}</div>
      </div>

      <div class="hero-title">
        <div class="eyebrow">${topic.eyebrow}</div>
        <h1>${topic.headlineTop}<br/><span>${topic.headlineHighlight}</span></h1>
        <p>${topic.subheadline}</p>
      </div>

      <div class="showcase-mockup">
        ${visualImg ? `<img src="${visualImg}" alt="Kurumsal Tedarikçi Önizlemesi"/>` : ''}
        <div class="showcase-badge">🏛️ Yetkili E-Dönüşüm, e-İmza & Kurumsal Tedarik</div>
        <div class="subtitle-banner"><span>🎙️ ${subtitleText}</span></div>
      </div>

      <div class="feature-grid-3">
        ${topic.features
          .map(
            (f, idx) => `
          <div class="feature-card ${idx === activeFeatureIndex ? 'active-card' : ''}">
            <div class="feature-icon">${f.icon}</div>
            <div>
              <h3>${f.title}</h3>
              <p>${f.desc}</p>
            </div>
          </div>`
          )
          .join('')}
      </div>

      ${renderBottomSectionHtml(topic, logos)}

      <div class="footer-bar">
        <div class="footer-left">${topic.footerLeft}</div>
        <div class="cta-btn">${cleanSite}</div>
      </div>
    </div>
  </body></html>`;
}

async function resolveBrowserExecutable() {
  if (process.env.PUPPETEER_EXECUTABLE_PATH && fs.existsSync(process.env.PUPPETEER_EXECUTABLE_PATH)) {
    return process.env.PUPPETEER_EXECUTABLE_PATH;
  }
  const candidates = [
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  return candidates.find((p) => fs.existsSync(p));
}

async function persistMediaBuffer(buffer, { ext = 'jpg', folder = 'tedarikci/social', resourceType = 'image' } = {}) {
  if (HAS_CLOUDINARY) {
    try {
      const uploaded = await new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          { folder, resource_type: resourceType },
          (err, result) => {
            if (err) return reject(err);
            resolve(result);
          }
        );
        stream.end(buffer);
      });
      if (uploaded && uploaded.secure_url) {
        return uploaded.secure_url;
      }
    } catch (err) {
      console.warn('Cloudinary yükleme başarısız, yerel diske kaydediliyor:', err.message);
    }
  }

  // Yerel public/uploads/social/ klasörüne kaydet (Docker volume uploads_data ile kalıcı)
  const socialDir = path.join(PUBLIC_ROOT, 'uploads', 'social');
  fs.mkdirSync(socialDir, { recursive: true });
  const filename = `${Date.now()}-${crypto.randomBytes(5).toString('hex')}.${ext}`;
  const fullPath = path.join(socialDir, filename);
  fs.writeFileSync(fullPath, buffer);

  const baseUrl = String(process.env.PUBLIC_URL || 'https://www.tedarikci.org.tr').replace(/\/$/, '');
  return `${baseUrl}/uploads/social/${filename}`;
}

function fetchTtsChunkBuffer(text) {
  return new Promise((resolve, reject) => {
    const url = `https://translate.googleapis.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(
      text
    )}&tl=tr&client=tw-ob`;
    https
      .get(
        url,
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0.0.0 Safari/537.36',
          },
        },
        (res) => {
          if (res.statusCode !== 200) return reject(new Error(`TTS HTTP ${res.statusCode}`));
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => resolve(Buffer.concat(chunks)));
        }
      )
      .on('error', reject);
  });
}

function createWavFromPcm24kMono(pcmBuffer) {
  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);
  return Buffer.concat([header, pcmBuffer]);
}

async function generateTurkishVoiceover(text, outPath) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `Profesyonel, akıcı, güven veren ve kurumsal bir televizyon reklam spikeri tonuyla Türkçe seslendir: ${text}`,
                  },
                ],
              },
            ],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: 'Charon' },
                },
              },
            },
          }),
        }
      );
      const data = await res.json();
      const inline =
        data &&
        data.candidates &&
        data.candidates[0] &&
        data.candidates[0].content &&
        data.candidates[0].content.parts &&
        data.candidates[0].content.parts[0] &&
        data.candidates[0].content.parts[0].inlineData;
      if (inline && inline.data) {
        const rawBuf = Buffer.from(inline.data, 'base64');
        fs.writeFileSync(outPath, createWavFromPcm24kMono(rawBuf));
        return true;
      }
    } catch (e) {
      console.warn('Gemini Studio TTS fallback devrede:', e.message);
    }
  }

  try {
    const sentences = String(text || '')
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const buffers = [];
    for (const s of sentences) {
      if (s.length <= 180) {
        buffers.push(await fetchTtsChunkBuffer(s));
      } else {
        const parts = s.match(/.{1,170}(\s|$)/g) || [s];
        for (const p of parts) buffers.push(await fetchTtsChunkBuffer(p.trim()));
      }
    }
    if (buffers.length > 0) {
      fs.writeFileSync(outPath, Buffer.concat(buffers));
      return true;
    }
  } catch (err) {
    console.warn('TTS seslendirme oluşturulamadı:', err.message);
  }
  return false;
}

async function generatePhotorealisticPresenterDataUri(topic) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return '';
  try {
    const scenePrompt =
      topic.logoGridType === 'marketplaces'
        ? 'Photorealistic 8k commercial photography of a confident Turkish e-commerce director in a modern glass Istanbul office, smiling towards the camera next to an ultrawide monitor showing analytics charts and packaged shipments in the background, warm cinematic studio lighting, shallow depth of field, Sony A7R V 50mm f1.4, no text or watermark'
        : topic.logoGridType === 'it'
        ? 'Photorealistic 8k commercial photography of a charismatic Turkish IT systems architect in a sleek modern server and enterprise tech office in Istanbul, smiling confidently while holding a tablet, warm cinematic studio lighting, shallow depth of field, Sony A7R V, no text or watermark'
        : 'Photorealistic 8k commercial photography of a charismatic Turkish corporate executive in a modern glass Istanbul office, smiling confidently towards the camera while presenting a sleek laptop and glowing digital e-signature USB token on a minimalist desk, warm cinematic studio lighting, shallow depth of field, Sony A7R V 50mm f1.4 lens, no text or watermark';

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: scenePrompt }] }],
          generationConfig: { responseModalities: ['IMAGE', 'TEXT'] },
        }),
      }
    );
    const data = await res.json();
    const parts =
      (data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) ||
      [];
    const imgPart = parts.find((p) => p.inlineData && p.inlineData.data);
    if (imgPart && imgPart.inlineData && imgPart.inlineData.data) {
      const mime = imgPart.inlineData.mimeType || 'image/png';
      return `data:${mime};base64,${imgPart.inlineData.data}`;
    }
  } catch (e) {
    console.warn('AI Presenter görseli üretilemedi, varsayılan görsel kullanılacak:', e.message);
  }
  return '';
}

async function getAudioDurationSeconds(audioPath) {
  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      audioPath,
    ]);
    const val = parseFloat(String(stdout || '').trim());
    if (Number.isFinite(val) && val > 2) return val;
  } catch {}
  return 16;
}

function applyBrandSiteToText(text, websiteUrl) {
  const cleanSite = String(websiteUrl || 'www.tedarikci.org.tr')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/$/, '');
  if (!text || cleanSite === 'www.tedarikci.org.tr') return text;
  const bareSite = cleanSite.replace(/^www\./i, '');
  return String(text)
    .replace(/www\.tedarikci\.org\.tr/gi, cleanSite)
    .replace(/tedarikci\.org\.tr/gi, bareSite);
}

async function generateCaptionWithGemini(
  topic,
  { websiteUrl = 'www.tedarikci.org.tr', brandName = 'Kurumsal Tedarikçi' } = {}
) {
  const cleanSite = String(websiteUrl || 'www.tedarikci.org.tr')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/$/, '');
  const fallbackCaption = applyBrandSiteToText(topic.defaultCaption, cleanSite);
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return fallbackCaption;

  try {
    const prompt = `Sen ${brandName || 'Kurumsal Tedarikçi'} markasının kurumsal sosyal medya yöneticisisin.
Bugünkü paylaşım konumuz: "${topic.title}" (${topic.eyebrow}).
Öne çıkan hizmetler: ${topic.features.map((f) => f.title + ': ' + f.desc).join(' | ')}.
Alt bölüm kapsamı: ${topic.logoSectionLabel}.

Lütfen Instagram ve Facebook için dikkat çekici, emojili, maddeli, kurumsal ve güven veren profesyonel Türkçe bir paylaşım metni (caption) ve altına 10 adet etkili hashtag yaz.
Web sitemiz: ${cleanSite}
Sadece doğrudan paylaşılacak metni döndür, ekstra açıklama yazma.`;

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.7, maxOutputTokens: 600 },
        }),
      }
    );
    const data = await res.json();
    const text =
      data &&
      data.candidates &&
      data.candidates[0] &&
      data.candidates[0].content &&
      data.candidates[0].content.parts &&
      data.candidates[0].content.parts[0] &&
      data.candidates[0].content.parts[0].text &&
      data.candidates[0].content.parts[0].text.trim();
    return text && text.length > 80 ? applyBrandSiteToText(text, cleanSite) : fallbackCaption;
  } catch {
    return fallbackCaption;
  }
}

async function generateAutonomousSocialMediaPackage({
  topicIndex = null,
  topicKey = null,
  includeVideo = true,
  useAiCaption = true,
  websiteUrl = 'www.tedarikci.org.tr',
  brandName = 'Kurumsal Tedarikçi',
} = {}) {
  let topic = SOCIAL_TOPICS[0];
  let resolvedIndex = 0;

  if (topicKey) {
    const idx = SOCIAL_TOPICS.findIndex((t) => t.key === topicKey);
    if (idx !== -1) {
      topic = SOCIAL_TOPICS[idx];
      resolvedIndex = idx;
    }
  } else if (typeof topicIndex === 'number' && topicIndex >= 0) {
    resolvedIndex = topicIndex % SOCIAL_TOPICS.length;
    topic = SOCIAL_TOPICS[resolvedIndex];
  } else {
    const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0)) / 86400000);
    resolvedIndex = dayOfYear % SOCIAL_TOPICS.length;
    topic = SOCIAL_TOPICS[resolvedIndex];
  }

  const presenterDataUri = await generatePhotorealisticPresenterDataUri(topic);

  const puppeteer = require('puppeteer');
  const executablePath = await resolveBrowserExecutable();
  const browser = await puppeteer.launch({
    headless: 'new',
    ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
  });

  let imageUrl = '';
  let videoUrl = '';

  try {
    const page = await browser.newPage();

    // 1) 1080x1080 HD Poster Üretimi
    await page.setViewport({ width: 1080, height: 1080, deviceScaleFactor: 2 });
    const posterHtml = buildPosterHtml(topic, {
      width: 1080,
      height: 1080,
      step: 4,
      websiteUrl,
      brandName,
      heroImageDataUri: presenterDataUri,
    });
    await page.setContent(posterHtml, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await new Promise((r) => setTimeout(r, 350));
    const imageBuffer = await page.screenshot({ type: 'jpeg', quality: 95 });
    imageUrl = await persistMediaBuffer(imageBuffer, {
      ext: 'jpg',
      folder: 'tedarikci/social/posts',
      resourceType: 'image',
    });

    // 2) 1080x1920 Sesli Dikey Reels Video (MP4) Üretimi
    if (includeVideo) {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tedarikci-reel-'));
      try {
        const voicePath = path.join(tmpDir, 'voice.wav');
        const voiceText = applyBrandSiteToText(topic.voiceoverText || topic.subheadline, websiteUrl);
        const hasVoice = await generateTurkishVoiceover(voiceText, voicePath);
        const voiceDuration =
          hasVoice && fs.existsSync(voicePath) ? await getAudioDurationSeconds(voicePath) : 15;
        const totalVideoDuration = Math.max(12, Math.ceil(voiceDuration + 1.4));
        const frameRate = (4 / totalVideoDuration).toFixed(4);

        const subtitles = [
          topic.subheadline,
          `${topic.features[0]?.icon || '✅'} ${topic.features[0]?.title || ''}: ${topic.features[0]?.desc || ''}`,
          `${topic.features[1]?.icon || '⚡'} ${topic.features[1]?.title || ''}: ${topic.features[1]?.desc || ''}`,
          `${topic.features[2]?.icon || '🚀'} ${topic.features[2]?.title || ''} — ${String(
            websiteUrl || 'www.tedarikci.org.tr'
          ).replace(/^https?:\/\//i, '')}`,
        ];

        await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
        for (let step = 1; step <= 4; step++) {
          const frameHtml = buildPosterHtml(topic, {
            width: 1080,
            height: 1920,
            step,
            websiteUrl,
            brandName,
            heroImageDataUri: presenterDataUri,
            subtitleText: subtitles[step - 1] || '',
          });
          await page.setContent(frameHtml, { waitUntil: 'domcontentloaded', timeout: 15000 });
          await new Promise((r) => setTimeout(r, 220));
          const framePath = path.join(tmpDir, `frame_${step}.jpg`);
          await page.screenshot({ path: framePath, type: 'jpeg', quality: 95 });
        }

        const mp4Path = path.join(tmpDir, 'reel.mp4');
        try {
          if (hasVoice && fs.existsSync(voicePath)) {
            await execFileAsync('ffmpeg', [
              '-y',
              '-framerate',
              String(frameRate),
              '-i',
              path.join(tmpDir, 'frame_%d.jpg'),
              '-i',
              voicePath,
              '-filter_complex',
              `[1:a]highpass=f=80,acompressor=threshold=-18dB:ratio=2.5:attack=15:release=150,volume=1.45,apad=whole_dur=${totalVideoDuration}[aout]`,
              '-map',
              '0:v',
              '-map',
              '[aout]',
              '-c:v',
              'libx264',
              '-r',
              '30',
              '-pix_fmt',
              'yuv420p',
              '-c:a',
              'aac',
              '-b:a',
              '192k',
              '-t',
              String(totalVideoDuration),
              mp4Path,
            ]);
          } else {
            await execFileAsync('ffmpeg', [
              '-y',
              '-framerate',
              '0.25',
              '-i',
              path.join(tmpDir, 'frame_%d.jpg'),
              '-c:v',
              'libx264',
              '-r',
              '30',
              '-pix_fmt',
              'yuv420p',
              '-vf',
              'scale=1080:1920',
              mp4Path,
            ]);
          }

          if (fs.existsSync(mp4Path)) {
            const videoBuffer = fs.readFileSync(mp4Path);
            videoUrl = await persistMediaBuffer(videoBuffer, {
              ext: 'mp4',
              folder: 'tedarikci/social/reels',
              resourceType: 'video',
            });
          }
        } catch (ffmpegErr) {
          console.warn('FFmpeg Reels üretim hatası:', ffmpegErr.message);
        }
      } finally {
        try {
          fs.rmSync(tmpDir, { recursive: true, force: true });
        } catch {}
      }
    }
  } finally {
    await browser.close();
  }

  const caption = useAiCaption
    ? await generateCaptionWithGemini(topic, { websiteUrl, brandName })
    : applyBrandSiteToText(topic.defaultCaption, websiteUrl);

  return {
    topicIndex: resolvedIndex,
    topicKey: topic.key,
    topicTitle: topic.title,
    imageUrl,
    videoUrl,
    caption,
  };
}

module.exports = {
  SOCIAL_TOPICS,
  buildPosterHtml,
  generateCaptionWithGemini,
  generateAutonomousSocialMediaPackage,
};
