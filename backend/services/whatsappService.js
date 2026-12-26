const axios = require("axios");

const GRAPH_VERSION = process.env.WHATSAPP_GRAPH_VERSION || "v21.0";

function normalizeTrPhone(raw) {
  if (!raw) return null;
  let digits = String(raw).replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith("5")) {
    digits = "90" + digits;
  } else if (digits.length === 11 && digits.startsWith("05")) {
    digits = "9" + digits;
  }
  if (digits.length < 11 || digits.length > 15) return null;
  return digits;
}

class WhatsAppService {
  getConfig() {
    const token =
      process.env.WHATSAPP_TOKEN ||
      process.env.META_WHATSAPP_TOKEN ||
      process.env.WHATSAPP_ACCESS_TOKEN ||
      "";
    const phoneId =
      process.env.WHATSAPP_PHONE_ID ||
      process.env.WHATSAPP_PHONE_NUMBER_ID ||
      "";
    return { token: token.trim(), phoneId: phoneId.trim() };
  }

  isConfigured() {
    const { token, phoneId } = this.getConfig();
    return Boolean(token && phoneId);
  }

  async _postMessage(payload) {
    const { token, phoneId } = this.getConfig();
    if (!token || !phoneId) {
      return { success: false, skipped: true, reason: "WHATSAPP_TOKEN / WHATSAPP_PHONE_ID tanımlı değil" };
    }
    const url = `https://graph.facebook.com/${GRAPH_VERSION}/${phoneId}/messages`;
    const res = await axios.post(url, payload, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      timeout: 15000,
    });
    return { success: true, data: res.data };
  }

  async sendTemplate(toPhone, templateName, bodyParams = [], languageCode = "tr") {
    const to = normalizeTrPhone(toPhone);
    if (!to) return { success: false, skipped: true, reason: "Geçersiz telefon numarası" };
    if (!templateName) return { success: false, skipped: true, reason: "Şablon adı yok" };

    const components =
      Array.isArray(bodyParams) && bodyParams.length > 0
        ? [
            {
              type: "body",
              parameters: bodyParams.map((p) => ({ type: "text", text: String(p ?? "-") })),
            },
          ]
        : [];

    return this._postMessage({
      messaging_product: "whatsapp",
      to,
      type: "template",
      template: {
        name: templateName,
        language: { code: languageCode },
        ...(components.length ? { components } : {}),
      },
    });
  }

  async sendText(toPhone, messageText) {
    const to = normalizeTrPhone(toPhone);
    if (!to) return { success: false, skipped: true, reason: "Geçersiz telefon numarası" };
    return this._postMessage({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "text",
      text: { preview_url: false, body: String(messageText || "") },
    });
  }

  async sendWelcomeWhatsApp(phone, userName) {
    if (!this.isConfigured()) return { success: false, skipped: true };
    const tpl = process.env.WHATSAPP_TEMPLATE_WELCOME;
    if (tpl) {
      return this.sendTemplate(phone, tpl, [userName || "Değerli Üyemiz"]);
    }
    return this.sendText(
      phone,
      `Merhaba ${userName || "Değerli Üyemiz"}, Kurumsal Tedarikçi'ye hoş geldiniz! Sipariş ve destek işlemleriniz için buradan veya www.tedarikci.org.tr üzerinden bize ulaşabilirsiniz.`
    );
  }

  async sendOrderConfirmationWhatsApp(phone, userName, { siparisNo, toplam, status, paymentMethod }) {
    if (!this.isConfigured()) return { success: false, skipped: true };
    const tpl = process.env.WHATSAPP_TEMPLATE_ORDER;
    const tutarStr = `₺${Number(toplam || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2 })}`;
    if (tpl) {
      return this.sendTemplate(phone, tpl, [userName || "Müşterimiz", siparisNo, tutarStr, status || "Alındı"]);
    }
    return this.sendText(
      phone,
      `Merhaba ${userName || "Müşterimiz"}, #${siparisNo} nolu siparişiniz alındı.\nDurum: ${status || "Alındı"}\nÖdeme: ${paymentMethod || "-"}\nTutar: ${tutarStr}\nTakip: https://www.tedarikci.org.tr/siparisler.html`
    );
  }

  async sendCargoNotificationWhatsApp(phone, userName, { siparisNo, firma, takipNo, durum }) {
    if (!this.isConfigured()) return { success: false, skipped: true };
    const tpl = process.env.WHATSAPP_TEMPLATE_CARGO;
    if (tpl) {
      return this.sendTemplate(phone, tpl, [userName || "Müşterimiz", siparisNo, firma || "Kargo", takipNo || "-"]);
    }
    return this.sendText(
      phone,
      `Merhaba ${userName || "Müşterimiz"}, #${siparisNo} nolu siparişinizde kargo güncellemesi:\nDurum: ${durum || "Kargoda"}\nFirma: ${firma || "-"}\nTakip No: ${takipNo || "-"}\nDetay: https://www.tedarikci.org.tr/siparisler.html`
    );
  }

  async sendInvoiceNotificationWhatsApp(phone, userName, { siparisNo, faturaNo, toplamTutar }) {
    if (!this.isConfigured()) return { success: false, skipped: true };
    const tpl = process.env.WHATSAPP_TEMPLATE_INVOICE;
    const tutarStr = `₺${Number(toplamTutar || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2 })}`;
    if (tpl) {
      return this.sendTemplate(phone, tpl, [userName || "Müşterimiz", siparisNo, faturaNo || "-", tutarStr]);
    }
    return this.sendText(
      phone,
      `Merhaba ${userName || "Müşterimiz"}, #${siparisNo} nolu siparişinize ait faturanız oluşturuldu.\nFatura No: ${faturaNo || "-"}\nTutar: ${tutarStr}\nFaturanız e-posta adresinize de gönderilmiştir.`
    );
  }

  async sendOrderStatusUpdateWhatsApp(phone, userName, { siparisNo, status, toplam, paymentMethod }) {
    if (!this.isConfigured()) return { success: false, skipped: true };
    const tpl = process.env.WHATSAPP_TEMPLATE_ORDER_STATUS;
    const tutarStr = `₺${Number(toplam || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2 })}`;
    if (tpl) {
      return this.sendTemplate(phone, tpl, [userName || "Müşterimiz", siparisNo, status || "Güncellendi", tutarStr]);
    }
    return this.sendText(
      phone,
      `Merhaba ${userName || "Müşterimiz"}, #${siparisNo} nolu siparişinizin durumu güncellendi.\nYeni Durum: ${status}\nÖdeme: ${paymentMethod || "-"}\nTutar: ${tutarStr}\nTakip: https://www.tedarikci.org.tr/siparisler.html`
    );
  }
}

module.exports = new WhatsAppService();
module.exports.normalizeTrPhone = normalizeTrPhone;
