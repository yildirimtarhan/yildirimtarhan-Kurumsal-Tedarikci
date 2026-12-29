const fs = require('fs');
const path = require('path');

const publicDir = path.join(__dirname, 'public');
const domain = 'https://www.tedarikci.org.tr';

// 1. GÜNCEL VE DOĞRU ROBOTS.TXT
const robotsTxt = `User-agent: *
Allow: /
Disallow: /admin/
Disallow: /api/
Disallow: /sepet.html
Disallow: /sepet
Disallow: /odeme.html
Disallow: /odeme
Disallow: /profil.html
Disallow: /profil
Disallow: /siparisler.html
Disallow: /siparisler
Disallow: /faturalar.html
Disallow: /faturalar
Disallow: /faturalarim.html
Disallow: /faturalarim
Disallow: /iade-taleplerim.html
Disallow: /iade-taleplerim
Disallow: /adreslerim.html
Disallow: /adreslerim
Disallow: /sifre-degistir.html
Disallow: /sifre-degistir
Disallow: /test_mobile.html
Disallow: /test_mobile
Disallow: /*_backup*

Sitemap: ${domain}/sitemap.xml
`;
fs.writeFileSync(path.join(publicDir, 'robots.txt'), robotsTxt);
console.log('✅ robots.txt güncellendi (Gizli/Müşteri sayfaları botlardan korundu).');

// 2. TEMİZ VE SADECE DİZİNE EKLENECEK SITEMAP.XML
const publicPages = [
  { url: '', priority: '1.0', changefreq: 'daily' },
  { url: 'urunler.html', priority: '0.9', changefreq: 'daily' },
  { url: 'paketler.html', priority: '0.9', changefreq: 'daily' },
  { url: 'hizmetler.html', priority: '0.9', changefreq: 'weekly' },
  { url: 'kurumsal-cozumler.html', priority: '0.8', changefreq: 'weekly' },
  { url: 'tanitim.html', priority: '0.8', changefreq: 'weekly' },
  { url: 'referanslar.html', priority: '0.8', changefreq: 'weekly' },
  { url: 'iletisim.html', priority: '0.8', changefreq: 'monthly' },
  { url: 'bayilik-basvuru.html', priority: '0.7', changefreq: 'monthly' },
  { url: 'teklif.html', priority: '0.7', changefreq: 'monthly' },
  { url: 'destek-sorularim.html', priority: '0.7', changefreq: 'monthly' },
  { url: 'gizlilik-ve-guvenlik-politikasi.html', priority: '0.5', changefreq: 'yearly' },
  { url: 'kullanim-kosullari.html', priority: '0.5', changefreq: 'yearly' },
  { url: 'cerez-politikasi.html', priority: '0.5', changefreq: 'yearly' },
  { url: 'mesafeli-satis-sozlesmesi.html', priority: '0.5', changefreq: 'yearly' },
  { url: 'iptal-ve-iade-kosullari.html', priority: '0.5', changefreq: 'yearly' },
  { url: 'on-bilgilendirme-formu.html', priority: '0.5', changefreq: 'yearly' }
];

const today = new Date().toISOString().split('T')[0];
let sitemapUrls = '';
publicPages.forEach(p => {
  const fullUrl = p.url ? `${domain}/${p.url}` : `${domain}/`;
  sitemapUrls += `  <url>
    <loc>${fullUrl}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${p.changefreq}</changefreq>
    <priority>${p.priority}</priority>
  </url>\n`;
});

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls}</urlset>`;
fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), sitemapXml);
console.log('✅ sitemap.xml güncellendi (Sadece geçerli kamuya açık sayfalar eklendi).');

// 3. TÜM HTML SAYFALARINA CANONICAL (STANDART SAYFA) ETİKETİ EKLEME
const htmlFiles = fs.readdirSync(publicDir).filter(f => f.endsWith('.html'));

let canonicalCount = 0;
htmlFiles.forEach(file => {
  const filePath = path.join(publicDir, file);
  let content = fs.readFileSync(filePath, 'utf8');

  const canonicalUrl = file === 'index.html' ? `${domain}/` : `${domain}/${file}`;
  const canonicalTag = `<link rel="canonical" href="${canonicalUrl}" />`;

  // Varsa eski canonical'ı temizle
  content = content.replace(/<link\s+rel=["']canonical["'][^>]*>/gi, '');

  // </head> öncesine canonical ekle
  if (content.includes('</head>')) {
    content = content.replace('</head>', `    ${canonicalTag}\n</head>`);
    fs.writeFileSync(filePath, content, 'utf8');
    canonicalCount++;
  }
});
console.log(`✅ ${canonicalCount} adet HTML dosyasına canonical (standart sayfa) etiketi yerleştirildi.`);
