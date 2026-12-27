/**
 * Kurumsal yasal bilgiler — tek kaynak.
 * ETBİS doğrulama: etbisDogrulamaUrl
 */
(function (global) {
  const DEFAULT = {
    unvan: 'KURUMSAL TEDARİKÇİ - YILDIRIM AYLUÇTARHAN',
    adres: 'Hacı Yusuf Mah. Eser Sokak No:4/10 Bandırma/Balıkesir',
    telefon: '0505 911 27 49 / 0266 225 52 54',
    telefonDisplay: '+90 505 911 27 49 / +90 266 225 52 54',
    email: 'iletisim@tedarikci.org.tr',
    kep: 'yildirim.ayluctarhan@hs03.kep.tr',
    vergiDairesi: 'BANDIRMA',
    vkn: '1230162474',
    etbisKayitli: true,
    etbisNo: '',
    etbisSiteId: '4974d453-abbd-4891-bfaa-fb75ec124785',
    etbisDogrulamaUrl: 'https://etbis.ticaret.gov.tr/tr/SiteSorgulamaSonuc?siteId=4974d453-abbd-4891-bfaa-fb75ec124785',
    website: 'www.tedarikci.org.tr',
    websiteUrl: 'https://www.tedarikci.org.tr',
    etbisSorguUrl: 'https://etbis.ticaret.gov.tr/',
  };

  let corp = { ...DEFAULT };

  function esc(s) {
    if (s == null) return '';
    const d = document.createElement('div');
    d.textContent = String(s);
    return d.innerHTML;
  }

  function etbisUrl() {
    return corp.etbisDogrulamaUrl || corp.etbisSorguUrl;
  }

  async function loadFromApi() {
    try {
      const base = typeof global.KT_API_URL === 'string' ? global.KT_API_URL : '/api';
      const res = await fetch(base + '/public/corp-info');
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.success && data.corp) {
        Object.assign(corp, data.corp);
      }
    } catch (_) { /* statik varsayılanlar */ }
  }

  /** Tıklanabilir ETBİS linki — resmi kayıt sayfası */
  function etbisLinkHtml(label) {
    const text = label || 'ETBİS';
    return '<a href="' + etbisUrl() + '" target="_blank" rel="noopener noreferrer" class="etbis-official-link">' +
      esc(text) + '</a>';
  }

  function etbisLineHtml() {
    return etbisLinkHtml('ETBİS kayıtlı site doğrulama') +
      ' <span style="font-weight:400;opacity:.85">(Ticaret Bakanlığı)</span>';
  }

  function sellerInfoHtml() {
    return (
      '<p><strong>Ünvan:</strong> ' + esc(corp.unvan) + '</p>' +
      '<p><strong>Adres:</strong> ' + esc(corp.adres) + '</p>' +
      '<p><strong>Telefon:</strong> ' + esc(corp.telefon) + '</p>' +
      '<p><strong>E-posta:</strong> <a href="mailto:' + esc(corp.email) + '">' + esc(corp.email) + '</a></p>' +
      '<p><strong>KEP:</strong> ' + esc(corp.kep) + '</p>' +
      '<p><strong>Vergi Dairesi / No:</strong> ' + esc(corp.vergiDairesi) + ' / ' + esc(corp.vkn) + '</p>' +
      '<p><strong>ETBİS:</strong> ' + etbisLineHtml() + '</p>' +
      '<p><strong>Web:</strong> <a href="' + esc(corp.websiteUrl) + '" target="_blank" rel="noopener">' + esc(corp.website) + '</a></p>'
    );
  }

  function sellerTableRows() {
    return (
      '<tr><td>Ünvan</td><td>' + esc(corp.unvan) + '</td></tr>' +
      '<tr><td>Adres</td><td>' + esc(corp.adres) + '</td></tr>' +
      '<tr><td>Telefon</td><td>' + esc(corp.telefon) + '</td></tr>' +
      '<tr><td>E-posta</td><td>' + esc(corp.email) + '</td></tr>' +
      '<tr><td>KEP</td><td>' + esc(corp.kep) + '</td></tr>' +
      '<tr><td>Vergi Dairesi / No</td><td>' + esc(corp.vergiDairesi) + ' / ' + esc(corp.vkn) + '</td></tr>' +
      '<tr><td>ETBİS</td><td>' + etbisLineHtml() + '</td></tr>' +
      '<tr><td>Web sitesi</td><td><a href="' + esc(corp.websiteUrl) + '" target="_blank" rel="noopener">' + esc(corp.website) + '</a></td></tr>'
    );
  }

  function footerLegalHtml() {
    return (
      '<p class="corp-legal-line">' +
      esc(corp.unvan) + ' · ' + etbisLinkHtml('ETBİS Kayıtlı') + ' · ' +
      'VKN: ' + esc(corp.vkn) + ' · Vergi Dairesi: ' + esc(corp.vergiDairesi) + '<br>' +
      esc(corp.adres) + ' · Tel: ' + esc(corp.telefon) + ' · KEP: ' + esc(corp.kep) +
      '</p>'
    );
  }

  function applyDataCorpAttributes() {
    document.querySelectorAll('[data-corp]').forEach(function (el) {
      const key = el.getAttribute('data-corp');
      if (key === 'etbisNo' || key === 'etbisLink') {
        el.innerHTML = etbisLinkHtml('ETBİS kayıt bilgilerini görüntüle');
        return;
      }
      const val = corp[key];
      if (val != null && val !== '') el.textContent = val;
    });
    document.querySelectorAll('[data-corp-href]').forEach(function (el) {
      const key = el.getAttribute('data-corp-href');
      if (corp[key]) el.href = corp[key];
    });
    document.querySelectorAll('[data-corp-mail]').forEach(function (el) {
      const key = el.getAttribute('data-corp-mail');
      if (corp[key]) el.href = 'mailto:' + corp[key];
    });
    document.querySelectorAll('[data-etbis-link]').forEach(function (el) {
      el.href = etbisUrl();
      el.target = '_blank';
      el.rel = 'noopener noreferrer';
      if (!el.textContent.trim()) el.textContent = 'ETBİS kayıt doğrulama';
    });
  }

  function injectEtbisLogoStyles() {
    if (document.getElementById('etbis-logo-card-style')) return;
    const style = document.createElement('style');
    style.id = 'etbis-logo-card-style';
    style.textContent =
      '.etbis-logo-card{display:inline-flex;align-items:center;gap:12px;background:#ffffff;color:#0f172a;padding:10px 14px;border-radius:12px;text-decoration:none;border:1px solid rgba(255,255,255,0.22);box-shadow:0 8px 24px rgba(0,0,0,0.28);transition:transform .18s ease,box-shadow .18s ease;margin-bottom:10px;text-align:left;}' +
      '.etbis-logo-card:hover{transform:translateY(-2px);box-shadow:0 12px 28px rgba(0,0,0,0.38);color:#0f172a;}' +
      '.etbis-logo-qr{width:56px;height:56px;border-radius:6px;border:1px solid #e2e8f0;padding:2px;background:#fff;flex-shrink:0;display:block;}' +
      '.etbis-logo-meta{display:flex;flex-direction:column;gap:2px;line-height:1.15;}' +
      '.etbis-logo-ministry{font-size:9px;font-weight:700;letter-spacing:.4px;color:#b91c1c;text-transform:uppercase;}' +
      '.etbis-logo-title{display:flex;align-items:center;gap:6px;font-size:17px;font-weight:900;letter-spacing:.5px;color:#0f172a;}' +
      '.etbis-logo-dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:#dc2626;}' +
      '.etbis-logo-sub{font-size:10.5px;font-weight:700;color:#047857;}' +
      '.etbis-logo-hint{font-size:9.5px;font-weight:600;color:#475569;margin-top:1px;}';
    document.head.appendChild(style);
  }

  function enhanceEtbisFooter() {
    const url = etbisUrl();
    injectEtbisLogoStyles();

    document.querySelectorAll('.etbis-footer-badge').forEach(function (badge) {
      if (badge.dataset.etbisLinked) return;
      badge.dataset.etbisLinked = '1';
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.className = 'etbis-logo-card';
      a.setAttribute('aria-label', 'ETBİS Kayıt Bilgilerini Görüntüle — ' + corp.website);
      a.title = 'T.C. Ticaret Bakanlığı ETBİS Kayıt Bilgilerini Görüntüle — ' + corp.website;
      a.innerHTML =
        '<img src="/images/etbis-qr.svg" alt="ETBİS QR Kod" class="etbis-logo-qr" width="56" height="56" loading="lazy" />' +
        '<span class="etbis-logo-meta">' +
          '<span class="etbis-logo-ministry">T.C. TİCARET BAKANLIĞI</span>' +
          '<span class="etbis-logo-title"><span class="etbis-logo-dot"></span>ETBİS</span>' +
          '<span class="etbis-logo-sub">✓ ETBİS\'e Kayıtlıdır</span>' +
          '<span class="etbis-logo-hint">Kayıt bilgilerini görüntüle ↗</span>' +
        '</span>';
      badge.replaceWith(a);
    });

    document.querySelectorAll('.etbis-footer-text').forEach(function (el) {
      el.dataset.corpEnhanced = '1';
      el.innerHTML =
        'Bu site, T.C. Ticaret Bakanlığı Elektronik Ticaret Bilgi Sistemi (' +
        etbisLinkHtml('ETBİS') + ') kapsamında kayıtlı bir elektronik ticaret ortamıdır.';
    });
  }

  function injectFooterLegal() {
    document.querySelectorAll('[data-corp-legal-block]').forEach(function (el) {
      el.innerHTML = footerLegalHtml();
    });
    enhanceEtbisFooter();
  }

  function enhanceLegalLinks() {
    document.querySelectorAll('.legal-links').forEach(function (wrap) {
      if (wrap.querySelector('a[href="cerez-politikasi.html"]')) return;
      const a = document.createElement('a');
      a.href = 'cerez-politikasi.html';
      a.textContent = 'Çerez Politikası';
      wrap.appendChild(a);
    });
  }

  /** Doğrulanmış kurumsal sosyal medya hesapları (otonom Meta entegrasyonundan) */
  const SOCIAL_LINKS = {
    instagram: 'https://www.instagram.com/kurumsal.tedarikci/',
    facebook: 'https://www.facebook.com/1460953260433186',
    linkedin: '',
    youtube: '',
    x: '',
  };

  function injectSocialStyles() {
    if (document.getElementById('kt-social-pro-style')) return;
    const style = document.createElement('style');
    style.id = 'kt-social-pro-style';
    style.textContent =
      '.footer-social{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:16px;}' +
      '.footer-social .social-link{width:40px;height:40px;border-radius:11px;display:inline-flex;align-items:center;justify-content:center;font-size:17px;transition:transform .18s ease,box-shadow .18s ease,background .18s ease;text-decoration:none;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.08);color:#e2e8f0 !important;}' +
      '.footer-social .social-link:hover{transform:translateY(-2px);box-shadow:0 8px 18px rgba(0,0,0,0.28);color:#ffffff !important;}' +
      '.footer-social .social-link.kt-soc-ig:hover{background:linear-gradient(135deg,#f58529,#dd2a7b,#8134af);border-color:transparent;}' +
      '.footer-social .social-link.kt-soc-fb:hover{background:#1877f2;border-color:transparent;}' +
      '.footer-social .social-link.kt-soc-wa:hover{background:#25d366;border-color:transparent;}' +
      '.footer-social .social-link.kt-soc-mail:hover{background:#4f46e5;border-color:transparent;}' +
      '.kt-drawer-social{margin-top:auto;padding-top:18px;border-top:1px solid #e2e8f0;}' +
      '.kt-drawer-social-title{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:#94a3b8;margin-bottom:10px;display:block;}' +
      '.kt-drawer-social-row{display:flex;gap:10px;flex-wrap:wrap;}' +
      '.kt-drawer-social-btn{display:inline-flex;align-items:center;gap:7px;padding:9px 13px;border-radius:10px;font-size:13px;font-weight:700;text-decoration:none;color:#ffffff !important;transition:transform .15s ease;}' +
      '.kt-drawer-social-btn:active{transform:scale(0.95);}' +
      '.kt-drawer-social-btn.ig{background:linear-gradient(135deg,#f58529,#dd2a7b,#8134af);}' +
      '.kt-drawer-social-btn.fb{background:#1877f2;}' +
      '.kt-drawer-social-btn.wa{background:#25d366;}';
    document.head.appendChild(style);
  }

  function enhanceSocialLinks() {
    injectSocialStyles();
    document.querySelectorAll('.footer-social').forEach(function (wrap) {
      if (wrap.dataset.socialEnhanced) return;
      wrap.dataset.socialEnhanced = '1';
      wrap.innerHTML =
        '<a href="' + SOCIAL_LINKS.instagram + '" target="_blank" rel="noopener noreferrer" class="social-link kt-soc-ig" title="Instagram — @kurumsal.tedarikci" aria-label="Instagram"><i class="fab fa-instagram"></i></a>' +
        '<a href="' + SOCIAL_LINKS.facebook + '" target="_blank" rel="noopener noreferrer" class="social-link kt-soc-fb" title="Facebook — Kurumsal Tedarikçi" aria-label="Facebook"><i class="fab fa-facebook-f"></i></a>' +
        '<a href="https://wa.me/905059112749" target="_blank" rel="noopener noreferrer" class="social-link kt-soc-wa" title="WhatsApp Destek" aria-label="WhatsApp"><i class="fab fa-whatsapp"></i></a>' +
        '<a href="mailto:' + esc(corp.email) + '" class="social-link kt-soc-mail" title="E-posta Gönder" aria-label="E-posta"><i class="fas fa-envelope"></i></a>';
    });

    // Mobil menü çekmecesine "Bizi Takip Edin" şeridi ekle
    const panel = document.querySelector('#mobileMenu .mobile-menu-panel');
    if (panel && !panel.querySelector('.kt-drawer-social')) {
      const box = document.createElement('div');
      box.className = 'kt-drawer-social';
      box.innerHTML =
        '<span class="kt-drawer-social-title">Bizi Takip Edin</span>' +
        '<div class="kt-drawer-social-row">' +
          '<a href="' + SOCIAL_LINKS.instagram + '" target="_blank" rel="noopener noreferrer" class="kt-drawer-social-btn ig"><i class="fab fa-instagram"></i> Instagram</a>' +
          '<a href="' + SOCIAL_LINKS.facebook + '" target="_blank" rel="noopener noreferrer" class="kt-drawer-social-btn fb"><i class="fab fa-facebook-f"></i> Facebook</a>' +
        '</div>';
      panel.appendChild(box);
    }
  }

  function replaceHardcodedNumbers() {
    const elements = document.querySelectorAll('span, p, a, td, div');
    elements.forEach(function (el) {
      if (el.children.length === 0) {
        if (el.textContent.includes('+90 505 911 27 49') && !el.textContent.includes('0266')) {
          el.innerHTML = el.innerHTML.replace('+90 505 911 27 49', '+90 505 911 27 49 / +90 266 225 52 54');
        } else if (el.textContent.includes('0505 911 27 49') && !el.textContent.includes('0266')) {
          el.innerHTML = el.innerHTML.replace('0505 911 27 49', '0505 911 27 49 / 0266 225 52 54');
        }
      }
    });
  }

  async function init() {
    await loadFromApi();
    applyDataCorpAttributes();
    injectFooterLegal();
    enhanceLegalLinks();
    enhanceSocialLinks();
    replaceHardcodedNumbers();
    const seller = document.getElementById('seller-info-block');
    if (seller) seller.innerHTML = sellerInfoHtml();
    const sellerTable = document.getElementById('seller-info-table-body');
    if (sellerTable) sellerTable.innerHTML = sellerTableRows();
  }

  global.KT_CORP = {
    get: function () { return { ...corp }; },
    load: loadFromApi,
    init: init,
    esc: esc,
    etbisUrl: etbisUrl,
    etbisLinkHtml: etbisLinkHtml,
    sellerInfoHtml: sellerInfoHtml,
    sellerTableRows: sellerTableRows,
    footerLegalHtml: footerLegalHtml,
    apply: applyDataCorpAttributes,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
