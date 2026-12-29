const fs = require('fs');
const path = require('path');
const publicDir = path.join(__dirname, 'public');

const seoTags = `
    <!-- SEO & Social Meta Tags -->
    <meta name="keywords" content="e-fatura, e-imza, mali mühür, e-defter, kep, e-dönüşüm, kurumsal tedarikçi">
    <meta name="author" content="Kurumsal Tedarikçi">
    <meta name="robots" content="index, follow">
    <meta property="og:title" content="Kurumsal Tedarikçi - Dijital Dönüşümde Güvenilir Çözüm Ortağınız">
    <meta property="og:description" content="E-Fatura, E-İmza, Mali Mühür ve kurumsal IT çözümleriyle işletmenizi geleceğe taşıyoruz.">
    <meta property="og:type" content="website">
    <meta property="og:url" content="https://www.tedarikci.org.tr">
    <meta property="og:image" content="https://www.tedarikci.org.tr/kurumsal-tedarikci-logo.jpeg">
    <meta name="twitter:card" content="summary_large_image">
`;

const files = fs.readdirSync(publicDir).filter(f => f.endsWith('.html') && !f.includes('test'));

let updated = 0;
files.forEach(f => {
  const filePath = path.join(publicDir, f);
  let content = fs.readFileSync(filePath, 'utf8');

  // Avoid injecting twice
  if (!content.includes('name="keywords"')) {
    // Inject right before </head>
    content = content.replace('</head>', `${seoTags}\n</head>`);
    fs.writeFileSync(filePath, content, 'utf8');
    updated++;
  }
});

console.log(`${updated} dosyaya SEO meta etiketleri eklendi.`);
