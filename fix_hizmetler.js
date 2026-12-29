const fs = require('fs');

let html = fs.readFileSync('public/hizmetler.html', 'utf8');

if (!html.includes('<head>')) {
    const header = `<!DOCTYPE html>
<html lang="tr">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Hizmetlerimiz | Kurumsal Tedarikçi</title>
    <meta name="description" content="E-fatura, E-imza, pazaryeri entegrasyonları, kurumsal IT ve web çözümlerimizle işletmenizi dijitale taşıyoruz.">
    <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" rel="stylesheet"/>
    <link href="css/style.css?v=2" rel="stylesheet"/>
</head>
<body style="background: var(--bg-main);">

<!-- Navbar -->
<nav class="navbar glass">
    <a href="index.html" class="logo">Kurumsal<span>Tedarikçi</span></a>
    
    <button aria-label="Menüyü Aç" class="mobile-menu-btn" onclick="toggleMenu()">
        <i class="fas fa-bars" id="menuIcon"></i>
    </button>
    
    <ul class="nav-links" id="navLinks">
        <li><a href="index.html">Anasayfa</a></li>
        <li><a href="hizmetler.html" class="active">Hizmetler</a></li>
        <li><a href="paketler.html">Paketler</a></li>
        <li><a href="urunler.html">Ürünler</a></li>
        <li><a href="teklif.html" style="color: var(--accent); font-weight: 700;">Teklif Al</a></li>
    </ul>
    
    <div class="nav-right" id="navUserArea">
        <a class="login-btn" href="giris.html">Giriş Yap</a>
        <a class="register-btn" href="kayit.html">Kayıt Ol</a>
    </div>
</nav>

<section class="hizmetler-hero" style="background: var(--grad-primary); padding: 120px 20px 80px; text-align: center; color: white;">
    <h1 style="font-size: 2.8rem; margin-bottom: 20px; font-weight: 800;">Hizmetlerimiz</h1>
    <p style="color: #cbd5e1; max-width: 600px; margin: 0 auto; font-size: 1.1rem; line-height: 1.6;">Tüm dijital dönüşüm ihtiyaçlarınız için tek adres: E-Fatura, pazaryeri yönetimi, web & yazılım ve kurumsal IT desteği.</p>
</section>

`;
    html = header + html;
}

// Fix Footer unstyled links if needed
const unstyledFooterStart = html.indexOf('<div class="footer-container" style="display: flex; gap: 30px;">');
if (unstyledFooterStart !== -1) {
    // Replace old footer with new generic footer
    const newFooter = `<footer>
    <div style="text-align: center; padding: 40px; background: var(--primary); color: white;">
        <p>© 2025 Kurumsal Tedarikçi. Tüm hakları saklıdır.</p>
    </div>
</footer>`;
    const oldFooterStart = html.indexOf('<footer');
    if (oldFooterStart !== -1) {
        const oldFooterEnd = html.indexOf('</footer>') + 9;
        html = html.substring(0, oldFooterStart) + newFooter + html.substring(oldFooterEnd);
    }
}

fs.writeFileSync('public/hizmetler.html', html);
console.log("hizmetler.html fixed.");
