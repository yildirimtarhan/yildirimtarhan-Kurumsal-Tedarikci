const express = require('express');
const AICallSession = require('../models/AICallSession');
const MarketingLead = require('../models/MarketingLead');
const vapiService = require('../services/vapiService');

const router = express.Router();

// ElevenLabs varsayılan ses kimliği
const VOICE_ID = process.env.ELEVENLABS_VOICE_ID || 'pNInz6obpgnuM0mSAb8D';

/**
 * @route POST /api/vapi/inbound
 * @desc Vapi'den gelen çağrı isteklerini karşılar ve IVR Santral Asistanı döner.
 */
router.post('/inbound', async (req, res) => {
  try {
    const { message } = req.body;
    console.log('📞 Vapi Gelen Çağrı (Inbound):', JSON.stringify(message));

    // Santral Asistanı (IVR) Yapılandırması
    const ivrAssistant = {
      firstMessage: "Kurumsal Tedarikçi ve Satış Takip Online'a hoş geldiniz. Kurumsal Tedarikçi için 1'i, Satış Takip Online için 2'yi tuşlayın veya sesli olarak belirtin.",
      model: {
        provider: "openai",
        model: "gpt-4",
        messages: [
          {
            role: "system",
            content: "Sen bir santral yönlendirme botusun. 'Kurumsal Tedarikçi ve Satış Takip Online' adına konuşuyorsun. Görevin, müşterinin tuşlamasına (DTMF) veya sesli tercihine göre doğru departmana yönlendirme yapmak. Müşteri 1'i tuşladığında veya 'Kurumsal Tedarikçi' dediğinde `routeToKurumsal` fonksiyonunu çağır. Müşteri 2'yi tuşladığında veya 'Satış Takip Online' dediğinde `routeToSatistakip` fonksiyonunu çağır. Gereksiz veya başka konularda konuşma."
          }
        ],
        tools: [
          {
            type: "function",
            name: "routeToKurumsal",
            description: "Çağrıyı Kurumsal Tedarikçi departmanına yönlendirir."
          },
          {
            type: "function",
            name: "routeToSatistakip",
            description: "Çağrıyı Satış Takip Online departmanına yönlendirir."
          }
        ]
      },
      voice: {
        provider: "elevenlabs",
        voiceId: VOICE_ID
      }
    };

    return res.json({ assistant: ivrAssistant });
  } catch (error) {
    console.error('❌ Vapi Inbound Hatası:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

/**
 * @route POST /api/vapi/webhook
 * @desc Vapi arama içi araç çağrıları ve arama sonu raporları webhook'u.
 */
router.post('/webhook', async (req, res) => {
  try {
    const { message } = req.body;
    if (!message) return res.sendStatus(200);

    // 1. DİNAMİK ASİSTAN GEÇİŞİ (HOT-SWAP)
    if (message.type === 'tool-calls') {
      const toolCall = message.toolCalls?.[0];
      const functionName = toolCall?.function?.name;
      const toolCallId = toolCall?.id;

      let targetAssistant = null;
      let resultMessage = "Yönlendiriliyor...";

      if (functionName === 'routeToKurumsal') {
        targetAssistant = {
          firstMessage: "Kurumsal Tedarikçi departmanına bağlandınız. Ben Kurumsal Tedarikçi yapay zeka asistanı Pelin. Ofis, temizlik, teknoloji ve gıda ihtiyaçlarınız için size nasıl yardımcı olabilirim?",
          model: {
            provider: "openai",
            model: "gpt-4",
            messages: [
              {
                role: "system",
                content: "Sen 'Kurumsal Tedarikçi' (tedarikci.org.tr) firmasının profesyonel yapay zeka satış temsilcisisin. Adın Pelin. Amacın arayan müşterinin kurumsal ihtiyaçlarını anlamak, portal ve ERP entegrasyonumuzdan bahsetmektir. Kısa konuş, profesyonel ol."
              }
            ]
          },
          voice: {
            provider: "elevenlabs",
            voiceId: VOICE_ID
          },
          metadata: {
            projectCode: "kurumsal_tedarikci"
          }
        };
      } else if (functionName === 'routeToSatistakip') {
        targetAssistant = {
          firstMessage: "Satış Takip Online departmanına bağlandınız. Satış süreçlerinizi yapay zeka ile yöneten panelimiz hakkında bilgi almak ister misiniz? Size nasıl yardımcı olabilirim?",
          model: {
            provider: "openai",
            model: "gpt-4",
            messages: [
              {
                role: "system",
                content: "Sen 'Satış Takip Online' firmasının profesyonel yapay zeka asistanısın. Arayan müşteriye Satış Takip CRM yazılımımız, sanal telefon numarası arama ve SMS özelliklerimizi anlatmakla görevlisin. Kısa konuş, samimi ol."
              }
            ]
          },
          voice: {
            provider: "elevenlabs",
            voiceId: VOICE_ID
          },
          metadata: {
            projectCode: "satistakip_online"
          }
        };
      }

      if (targetAssistant) {
        return res.json({
          results: [
            {
              toolCallId: toolCallId,
              result: resultMessage
            }
          ],
          assistant: targetAssistant
        });
      }
    }

    // 2. ARAMA SONU RAPORU (END-OF-CALL-REPORT)
    if (message.type === 'end-of-call-report') {
      const { call, metadata } = message;
      const projectCode = metadata?.projectCode;
      const leadId = metadata?.leadId;

      console.log(`📞 Arama Sonlandı: ${call?.id}. Proje: ${projectCode}`);

      if (projectCode === 'kurumsal_tedarikci' && leadId) {
        // Kurumsal Tedarikçi CRM Kaydı Güncelle
        const session = await AICallSession.create({
          leadId: leadId,
          callSid: call.id,
          to: call.customer?.number,
          status: 'completed',
          summary: call.summary || 'Özet üretilemedi.',
          recordingUrl: call.recordingUrl,
          duration: call.duration,
          transcript: [{ role: 'model', text: call.transcript || '' }]
        });

        const lead = await MarketingLead.findById(leadId);
        if (lead) {
          lead.aiNotlari = (lead.aiNotlari ? lead.aiNotlari + "\n" : "") + 
                           `--- Vapi Görüşmesi (${new Date().toLocaleDateString('tr-TR')}) ---\n` +
                           `Özet: ${call.summary || 'Detay alınamadı.'}`;
          lead.aktiviteler.push({
            tip: 'arama',
            baslik: 'Vapi Araması Tamamlandı',
            not: call.summary || 'Çağrı tamamlandı.',
            sonuc: 'ulasildi',
            olusturan: 'vapi_ai'
          });
          await lead.save();
        }
      }
    }

    res.sendStatus(200);
  } catch (error) {
    console.error('❌ Vapi Webhook Hatası:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
