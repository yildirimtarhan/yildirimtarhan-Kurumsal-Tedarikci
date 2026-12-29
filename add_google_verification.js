const fs = require('fs');
const path = require('path');
const publicDir = path.join(__dirname, 'public');

const googleVerificationTag = '<meta name="google-site-verification" content="AvkDnofiYFRI_RWb2p2lHWiGHvPZ10lhO2NW-xWEE2M" />';

const files = fs.readdirSync(publicDir).filter(f => f.endsWith('.html') && !f.includes('test'));

let updated = 0;
files.forEach(f => {
  const filePath = path.join(publicDir, f);
  let content = fs.readFileSync(filePath, 'utf8');

  // Inject if not present
  if (!content.includes('google-site-verification')) {
    // Add right before </head>
    content = content.replace('</head>', `    ${googleVerificationTag}\n</head>`);
    fs.writeFileSync(filePath, content, 'utf8');
    updated++;
  }
});

console.log(`Google site doğrulama etiketi ${updated} HTML dosyasına başarıyla eklendi!`);
