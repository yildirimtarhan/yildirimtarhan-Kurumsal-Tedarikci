const fs = require('fs');
const path = require('path');
const publicDir = path.join(__dirname, 'public');
const domain = 'https://www.tedarikci.org.tr';

// 1. Create robots.txt
const robotsTxt = `User-agent: *
Allow: /
Sitemap: ${domain}/sitemap.xml
`;
fs.writeFileSync(path.join(publicDir, 'robots.txt'), robotsTxt);

// 2. Create sitemap.xml
const files = fs.readdirSync(publicDir).filter(f => f.endsWith('.html') && !f.includes('test') && !f.includes('backup') && !f.includes('kurye'));
let sitemapUrls = '';
files.forEach(f => {
  let priority = '0.8';
  if (f === 'index.html') priority = '1.0';
  else if (f === 'urunler.html' || f === 'paketler.html' || f === 'hizmetler.html') priority = '0.9';
  
  sitemapUrls += `  <url>
    <loc>${domain}/${f}</loc>
    <lastmod>${new Date().toISOString().split('T')[0]}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>${priority}</priority>
  </url>\n`;
});

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls}</urlset>`;
fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), sitemapXml);

console.log('robots.txt ve sitemap.xml başarıyla oluşturuldu.');
