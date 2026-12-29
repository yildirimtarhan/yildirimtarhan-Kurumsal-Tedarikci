const fs = require('fs');

let html = fs.readFileSync('public/siparisler.html', 'utf8');

const modalHTML = `
<!-- RETURN MODAL -->
<div id="returnModal" style="display: none; position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.5); z-index: 10000; align-items: center; justify-content: center;">
    <div style="background: white; padding: 25px; border-radius: 12px; max-width: 400px; width: 90%;">
        <h3 style="margin-top: 0;">İade / İptal Talebi Oluştur</h3>
        <p id="returnProductName" style="color: #64748b; font-size: 14px;"></p>
        <div style="margin-top: 15px;">
            <label style="display: block; font-size: 13px; font-weight: bold; margin-bottom: 5px;">Talep Türü:</label>
            <select id="returnType" style="width: 100%; padding: 10px; border-radius: 8px; border: 1px solid #e2e8f0;">
                <option value="return">Ürün İadesi</option>
                <option value="cancellation">Sipariş İptali</option>
            </select>
        </div>
        <div style="margin-top: 15px;">
            <label style="display: block; font-size: 13px; font-weight: bold; margin-bottom: 5px;">Açıklama / Neden:</label>
            <textarea id="returnReason" rows="3" style="width: 100%; padding: 10px; border-radius: 8px; border: 1px solid #e2e8f0; resize: vertical;" placeholder="Lütfen nedenini kısaca belirtin..."></textarea>
        </div>
        <input type="hidden" id="returnOrderId">
        <div style="margin-top: 20px; display: flex; justify-content: flex-end; gap: 10px;">
            <button onclick="closeReturnModal()" style="padding: 10px 15px; border-radius: 8px; border: 1px solid #e2e8f0; background: white; cursor: pointer;">Vazgeç</button>
            <button onclick="submitReturnRequest()" style="padding: 10px 15px; border-radius: 8px; border: none; background: #ef4444; color: white; cursor: pointer; font-weight: bold;">Talebi Gönder</button>
        </div>
    </div>
</div>
<script>
function openReturnModal(orderId, productName) {
    document.getElementById('returnOrderId').value = orderId;
    document.getElementById('returnProductName').textContent = "Ürün: " + productName;
    document.getElementById('returnModal').style.display = 'flex';
}
function closeReturnModal() {
    document.getElementById('returnModal').style.display = 'none';
    document.getElementById('returnReason').value = '';
}
async function submitReturnRequest() {
    const orderId = document.getElementById('returnOrderId').value;
    const requestType = document.getElementById('returnType').value;
    const reason = document.getElementById('returnReason').value;

    if(!reason) { alert("Lütfen açıklama giriniz."); return; }

    const token = localStorage.getItem("token");
    try {
        const res = await fetch("/api/returns", {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token },
            body: JSON.stringify({ orderId, requestType, reason })
        });
        const data = await res.json();
        if(data.success) {
            alert("Talebiniz başarıyla alındı.");
            closeReturnModal();
        } else {
            alert(data.message || "Hata oluştu.");
        }
    } catch(err) {
        console.error(err);
        alert("Bir hata oluştu.");
    }
}
</script>
`;

if (!html.includes('id="returnModal"')) {
    html = html.replace('</body>', modalHTML + '\n</body>');
    fs.writeFileSync('public/siparisler.html', html);
    console.log("Modal injected");
} else {
    console.log("Modal already exists");
}
