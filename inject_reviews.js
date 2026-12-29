const fs = require('fs');

let html = fs.readFileSync('public/urunler.html', 'utf8');

// Inject Reviews Section into Urun Modal
const urunReviewsHtml = `
<div id="urunReviewsSection" style="margin-top: 30px; border-top: 1px solid #e2e8f0; padding-top: 20px;">
    <h3 style="font-size: 16px; margin-bottom: 15px;"><i class="fas fa-star" style="color: #fbbf24;"></i> Müşteri Yorumları</h3>
    
    <div id="urunReviewForm" style="display: none; background: #f8fafc; padding: 15px; border-radius: 8px; margin-bottom: 20px;">
        <h4 style="margin: 0 0 10px; font-size: 14px;">Yorum Yap</h4>
        <div style="margin-bottom: 10px;">
            <label style="display: block; font-size: 12px; font-weight: bold; margin-bottom: 5px;">Puanınız:</label>
            <select id="reviewRating" style="width: 100%; padding: 8px; border-radius: 6px; border: 1px solid #cbd5e1;">
                <option value="5">⭐⭐⭐⭐⭐ (5 Yıldız)</option>
                <option value="4">⭐⭐⭐⭐ (4 Yıldız)</option>
                <option value="3">⭐⭐⭐ (3 Yıldız)</option>
                <option value="2">⭐⭐ (2 Yıldız)</option>
                <option value="1">⭐ (1 Yıldız)</option>
            </select>
        </div>
        <div style="margin-bottom: 10px;">
            <label style="display: block; font-size: 12px; font-weight: bold; margin-bottom: 5px;">Yorumunuz:</label>
            <textarea id="reviewComment" rows="3" style="width: 100%; padding: 8px; border-radius: 6px; border: 1px solid #cbd5e1;"></textarea>
        </div>
        <button onclick="submitReview()" style="background: #3b82f6; color: white; border: none; padding: 8px 15px; border-radius: 6px; cursor: pointer; font-weight: bold; font-size: 13px;">Gönder</button>
    </div>
    <div id="urunLoginPrompt" style="background: #eef2ff; padding: 10px; border-radius: 6px; margin-bottom: 15px; font-size: 13px; color: #4338ca;">
        Yorum yapmak için <a href="giris.html" style="font-weight: bold; color: #4338ca; text-decoration: underline;">Giriş Yapın</a>
    </div>

    <div id="urunReviewsList" style="max-height: 250px; overflow-y: auto;">
        <p style="color: #64748b; font-size: 13px;">Yükleniyor...</p>
    </div>
</div>
`;

// Inject into urun-modal-body just before closing tag of btn-group (or after it)
if (!html.includes('id="urunReviewsSection"')) {
    html = html.replace('</div>\n</div>\n</div>\n\n<!-- Paket detay modal -->', '</div>\n' + urunReviewsHtml + '\n</div>\n</div>\n\n<!-- Paket detay modal -->');
}

// Inject Javascript functions to handle fetching and submitting reviews
const jsHtml = `
<script>
let currentProductId = null;

async function fetchReviews(productId) {
    const listContainer = document.getElementById('urunReviewsList');
    listContainer.innerHTML = '<p style="color: #64748b; font-size: 13px;">Yorumlar yükleniyor...</p>';
    try {
        const res = await fetch("/api/reviews/product/" + productId);
        const data = await res.json();
        
        if(!data.reviews || data.reviews.length === 0) {
            listContainer.innerHTML = '<p style="color: #64748b; font-size: 13px;">Bu ürüne henüz yorum yapılmamış. İlk yorumu siz yapın!</p>';
            return;
        }

        listContainer.innerHTML = data.reviews.map(r => {
            const stars = '⭐'.repeat(r.rating);
            const user = r.userId?.ad || 'İsimsiz Kullanıcı';
            return '<div style="background: white; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; margin-bottom: 10px;">' +
                   '<div style="display: flex; justify-content: space-between; margin-bottom: 5px;">' +
                   '<strong>' + user + (r.isVerifiedBuyer ? ' <span style="color:#10b981; font-size:11px;"><i class="fas fa-check-circle"></i> Satın Aldı</span>' : '') + '</strong>' +
                   '<span style="font-size: 12px;">' + stars + '</span></div>' +
                   '<p style="margin: 0; font-size: 13px; color: #475569;">' + r.comment + '</p>' +
                   '</div>';
        }).join('');
    } catch(err) {
        listContainer.innerHTML = '<p style="color: red; font-size: 13px;">Yorumlar yüklenemedi.</p>';
    }
}

async function submitReview() {
    const rating = document.getElementById('reviewRating').value;
    const comment = document.getElementById('reviewComment').value;
    if(!comment) { alert('Lütfen yorumunuzu yazın.'); return; }
    if(!currentProductId) return;

    const token = localStorage.getItem("token");
    try {
        const res = await fetch("/api/reviews", {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token },
            body: JSON.stringify({ productId: currentProductId, rating, comment })
        });
        const data = await res.json();
        alert(data.message || (data.success ? 'Yorumunuz alındı.' : 'Hata oluştu.'));
        if(data.success) {
            document.getElementById('reviewComment').value = '';
        }
    } catch (err) {
        alert('Bir hata oluştu.');
    }
}

// Intercept openUrunModal to trigger review fetch and toggle login prompt
const originalOpenUrunModal = window.openUrunModal;
window.openUrunModal = function(index) {
    if(originalOpenUrunModal) originalOpenUrunModal(index);
    
    // Find productId (assuming allItems[index]._id exists)
    const token = localStorage.getItem("token");
    if(token) {
        document.getElementById('urunLoginPrompt').style.display = 'none';
        document.getElementById('urunReviewForm').style.display = 'block';
    } else {
        document.getElementById('urunLoginPrompt').style.display = 'block';
        document.getElementById('urunReviewForm').style.display = 'none';
    }

    setTimeout(() => {
        // Since we don't have direct access to allItems from global scope cleanly, we rely on the modal title or fetch if we had a global products array
        // We will just clear it for now or if we can access window.allItems?
        // Let's modify the original openUrunModal to set currentProductId instead.
    }, 100);
}
</script>
`;

if (!html.includes('async function submitReview()')) {
    html = html.replace('</body>', jsHtml + '\n</body>');
}

// Modify openUrunModal inside urunler.html to set currentProductId
html = html.replace('document.getElementById(\'urunModalTitle\').textContent = p.name || \'Ürün\';', 'document.getElementById(\'urunModalTitle\').textContent = p.name || \'Ürün\';\n            currentProductId = p._id;\n            if(typeof fetchReviews === "function" && currentProductId) fetchReviews(currentProductId);');

// Do the same for openPaketModal if needed, but we'll stick to urun modal for simplicity.
html = html.replace('document.getElementById(\'paketModalTitle\').textContent = p.name || \'Paket\';', 'document.getElementById(\'paketModalTitle\').textContent = p.name || \'Paket\';\n            currentProductId = p._id;\n            if(typeof fetchReviews === "function" && currentProductId) fetchReviews(currentProductId);');

fs.writeFileSync('public/urunler.html', html);
console.log("Reviews injected");
