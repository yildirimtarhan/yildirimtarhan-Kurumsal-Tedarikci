const axios = require('axios');

class VapiService {
  constructor() {
    this.apiKey = process.env.VAPI_API_KEY;
    this.phoneNumberId = process.env.VAPI_PHONE_NUMBER_ID;
    this.elevenLabsVoiceId = process.env.ELEVENLABS_VOICE_ID || 'pNInz6obpgnuM0mSAb8D';
  }

  /**
   * Vapi üzerinden giden (outbound) arama başlatır
   * @param {string} to - Aranacak telefon numarası (+90555...)
   * @param {string} projectCode - Aramanın hangi projeye ait olduğunu belirten etiket
   * @param {string} prompt - Yapay zeka asistanının system promptu (senaryosu)
   * @param {string} initialGreeting - Asistanın ilk konuşacağı karşılama mesajı
   * @param {string} leadId - CRM aday ID'si (opsiyonel)
   */
  async startOutboundCall(to, projectCode, prompt, initialGreeting, leadId = null) {
    if (!this.apiKey || !this.phoneNumberId) {
      throw new Error("VAPI_API_KEY veya VAPI_PHONE_NUMBER_ID ortam değişkenleri eksik.");
    }

    try {
      console.log(`📞 Vapi Outbound arama tetikleniyor: ${to} (Proje: ${projectCode})`);
      const response = await axios.post(
        'https://api.vapi.ai/call/phone',
        {
          phoneNumberId: this.phoneNumberId,
          customer: {
            number: to
          },
          assistant: {
            firstMessage: initialGreeting || "Merhaba, size nasıl yardımcı olabilirim?",
            model: {
              provider: "openai",
              model: "gpt-4",
              messages: [
                {
                  role: "system",
                  content: prompt
                }
              ]
            },
            voice: {
              provider: "elevenlabs",
              voiceId: this.elevenLabsVoiceId
            }
          },
          metadata: {
            projectCode: projectCode,
            leadId: leadId
          }
        },
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json'
          }
        }
      );

      return response.data;
    } catch (error) {
      console.error('❌ Vapi Arama Tetikleme Hatası:', error.response?.data || error.message);
      throw new Error(error.response?.data?.message || error.message);
    }
  }
}

module.exports = new VapiService();
