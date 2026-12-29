const { GoogleGenerativeAI } = require("@google/generative-ai");

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const MODEL_CANDIDATES = [
  "gemini-2.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-2.5-flash",
  "gemini-flash-latest",
  "gemini-2.5-pro"
];

async function generateWithFallback(prompt) {
  let lastErr = null;
  for (const modelName of MODEL_CANDIDATES) {
    try {
      const m = genAI.getGenerativeModel({ model: modelName });
      const result = await m.generateContent(prompt);
      const response = await result.response;
      const text = response.text();
      if (text && text.trim()) return text.trim();
    } catch (err) {
      lastErr = err;
      console.warn(`Gemini model (${modelName}) başarısız:`, err?.status || err?.message);
    }
  }
  throw lastErr || new Error("Gemini modeli yanıt vermedi.");
}

/**
 * Firmaya özel teklif metni üretir
 */
async function generateBusinessProposal(leadData) {
  const prompt = `
    Sen profesyonel bir B2B Satış ve Pazarlama Uzmanısın. 
    "Kurumsal Tedarikçi" (www.tedarikci.org.tr) isimli firma adına çalışıyorsun.
    Aşağıdaki firma bilgilerine dayanarak, onlara neden bizimle çalışmaları gerektiğini anlatan, ikna edici ve profesyonel bir kurumsal satış teklifi e-postası yaz.
    
    KURUMSAL TEDARİKÇİ HAKKINDA:
    - 5070 Sayılı Kanun & GİB Uyumlu, ETBİS Kayıtlı kurumsal e-Dönüşüm ve IT çözüm ortağıyız.
    - Hizmetlerimiz: 1-2-3 yıllık Nitelikli e-İmza, Mali Mühür, e-Fatura, e-Arşiv, e-Defter, KEP, Sanal POS Entegrasyonu, Pazaryeri & Bulut ERP Entegrasyonu, Yapay Zeka Asistanı ve Kurumsal Sunucu/Donanım Tedariği.
    - Aynı gün uzaktan kurulum ve 7/24 teknik destek sunuyoruz.
    - Web: www.tedarikci.org.tr | Telefon/WhatsApp: 0505 911 27 49
    
    HEDEF FİRMA BİLGİLERİ:
    Firma Adı: ${leadData.firmaAdi}
    Sektör: ${leadData.sektor || 'Genel'}
    Yetkili: ${leadData.yetkiliAdSoyad || 'Sayın Yetkili'}
    Web Sitesi: ${leadData.webSitesi || 'Belirtilmedi'}
    
    YAZIM KURALLARI:
    1. Konu başlığı dikkat çekici ve profesyonel olsun.
    2. Mail içeriği firma özelinde olsun (sektörüne atıfta bulun).
    3. Avantajlarımızı net maddeler halinde sun.
    4. Mail sonuna kısa bir demo / teklif görüşmesi daveti ve iletişim bilgilerimizi ekle.
    5. Dil: Akıcı, nazik ve kurumsal Türkçe.
  `;

  try {
    return await generateWithFallback(prompt);
  } catch (error) {
    console.error("Gemini teklif üretme hatası:", error);
    throw new Error("Teklif metni üretilemedi: " + (error?.message || "Gemini API hatası"));
  }
}

/**
 * Sosyal medya içeriği ve Video senaryosu üretir
 */
async function generateSocialContent(platform, productInfo) {
  const prompt = `
    Sen dünyanın en iyi Sosyal Medya İçerik Üreticisi ve Kreatif Direktörüsün.
    "${platform.toUpperCase()}" platformu için "${productInfo}" hakkında bir içerik planı hazırla.
    
    İÇERİK TİPLERİ:
    1. Etkileşim odaklı bir açıklama (Caption).
    2. Trend olan 10 hashtag.
    3. 15-30 saniyelik bir REELS/VIDEO senaryosu (Sahneleri görsel olarak betimle).
    
    DİL: Türkçe, modern, enerjik ve "Kurumsal Tedarikçi" markasının (tedarikci.org.tr) kimliğine uygun olsun.
    FORMAT: Sadece geçerli JSON formatında yanıt ver: { "caption": "...", "hashtags": ["..."], "video_script": { "scenes": ["..."], "voiceover": "..." } }
  `;

  try {
    const raw = await generateWithFallback(prompt);
    const text = raw.replace(/```json|```/g, "").trim();
    return JSON.parse(text);
  } catch (error) {
    console.error("Sosyal medya üretim hatası:", error);
    return { error: "Yapay zeka içeriği oluşturamadı: " + (error?.message || "") };
  }
}

module.exports = { generateBusinessProposal, generateSocialContent };
