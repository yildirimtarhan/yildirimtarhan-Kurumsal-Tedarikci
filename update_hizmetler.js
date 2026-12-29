const fs = require('fs');

let html = fs.readFileSync('public/hizmetler.html', 'utf8');

// 1. Replace WhatsApp Entegrasyonu title and description
html = html.replace('WhatsApp Entegrasyonu</h3>', 'WhatsApp Otomasyonu & İçerik Üretimi</h3>');
html = html.replace('Müşterilerinize fatura, sipariş ve hatırlatmaları otomatik olarak gönderen resmi WhatsApp Business API.</p>', 'Müşterilerinizle WhatsApp üzerinden otomatik etkileşim kuran ve marka kimliğinize uygun, satış artırıcı akıllı mesaj içerikleri hazırlayan sistem.</p>');

// 2. Add Google My Business Card after the WhatsApp card (or at the end of the icerik-web block)
const googleCard = `
    <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 16px; padding: 30px; text-align: center;">
        <div style="width: 70px; height: 70px; background: #ea4335; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px; font-size: 28px; color: white;"><i class="fab fa-google"></i></div>
        <h3 style="font-size: 20px; margin-bottom: 12px; color: #1f2937; font-weight: 700;">Google İşletme Yönetimi</h3>
        <p style="color: #6b7280; line-height: 1.6; font-size: 14px;">Google Haritalar kaydınızın SEO optimizasyonu, müşteri yorumlarının yönetilmesi ve yerel aramalarda üst sıralara çıkma garantisi.</p>
    </div>
`;

// Find where icerik-web ends. It ends right before <div id="icerik-eticaret"
let eticaretPos = html.indexOf('<div id="icerik-eticaret"');
let icerikWebEnd = html.lastIndexOf('</div>', eticaretPos);

if (icerikWebEnd !== -1) {
    html = html.substring(0, icerikWebEnd) + googleCard + html.substring(icerikWebEnd);
}

fs.writeFileSync('public/hizmetler.html', html);
console.log('Fixed hizmetler.html with Google and Whatsapp');
