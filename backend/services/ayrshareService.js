const axios = require('axios');

class AyrshareService {
  constructor() {
    this.apiKey = process.env.AYRSHARE_API_KEY;
  }

  /**
   * Ayrshare API'si üzerinden sosyal medya ağlarında paylaşım yapar
   * @param {string} text - Gönderilecek açıklama/metin
   * @param {Array<string>} platforms - Paylaşılacak mecralar (örn: ['facebook', 'instagram'])
   * @param {Array<string>} [mediaUrls] - Paylaşılacak resim/video URL listesi (opsiyonel)
   */
  async publishPost(text, platforms = ['facebook', 'instagram'], mediaUrls = []) {
    if (!this.apiKey) {
      throw new Error("AYRSHARE_API_KEY ortam değişkeni tanımlanmamış.");
    }

    try {
      console.log(`📤 Ayrshare üzerinden paylaşım yapılıyor. Platformlar: ${platforms.join(', ')}`);
      
      const payload = {
        post: text,
        platforms: platforms
      };

      if (mediaUrls && mediaUrls.length > 0) {
        payload.mediaUrls = mediaUrls;
      }

      const response = await axios.post(
        'https://api.ayrshare.com/api/post',
        payload,
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json'
          }
        }
      );

      return response.data;
    } catch (error) {
      console.error('❌ Ayrshare Paylaşım Hatası:', error.response?.data || error.message);
      throw new Error(error.response?.data?.message || error.message);
    }
  }
}

module.exports = new AyrshareService();
