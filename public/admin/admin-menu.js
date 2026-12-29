(() => {
  const MENU = [
    { href: "index.html", icon: "fa-home", label: "Dashboard" },
    
    { type: "dropdown", label: "Cari & Müşteri", icon: "fa-users", open: false, children: [
        { href: "cari-yonetim.html", icon: "fa-address-book", label: "Cari Hesaplar" },
        { href: "cari-ekstre.html", icon: "fa-file-invoice", label: "Cari Ekstre" },
        { href: "bayilik-basvurulari.html", icon: "fa-handshake", label: "Bayilik Başvuruları" },
        { href: "destek.html", icon: "fa-headset", label: "Destek Talepleri" },
        { href: "users.html", icon: "fa-user-cog", label: "Kullanıcılar" }
    ]},

    { type: "dropdown", label: "Stok & Ürünler", icon: "fa-box", open: false, children: [
        { href: "products.html", icon: "fa-list", label: "Ürünler Listesi" },
        { href: "products-manage.html", icon: "fa-plus", label: "Ürün Ekle / Yönet" },
        { href: "kategori-yonetim.html", icon: "fa-tags", label: "Kategori Yönetimi" },
        { href: "paket-yonetim.html", icon: "fa-box-open", label: "Paket Yönetimi" },
        { href: "urun-alisi.html", icon: "fa-truck-loading", label: "Ürün Alışı" },
        { href: "alis-listesi.html", icon: "fa-clipboard-list", label: "Alış Listesi" }
    ]},

    { type: "dropdown", label: "Satış & Siparişler", icon: "fa-shopping-cart", open: false, children: [
        { href: "orders.html", icon: "fa-shopping-bag", label: "Siparişler" },
        { href: "kargo-bildirim.html", icon: "fa-shipping-fast", label: "Kargo Bildirim" },
        { href: "satislar.html", icon: "fa-cash-register", label: "Satış Geçmişi" },
        { href: "teklif-formu.html", icon: "fa-file-pdf", label: "Teklif Formu" },
        { href: "teklifler.html", icon: "fa-file-signature", label: "Teklifler Listesi" }
    ]},

    { type: "dropdown", label: "Finans & Fatura", icon: "fa-money-bill-wave", open: false, children: [
        { href: "fatura-yonetim.html", icon: "fa-file-invoice-dollar", label: "Fatura Yönetimi" },
        { href: "fatura-olustur.html", icon: "fa-plus-circle", label: "Yeni Fatura Kes" },
        { href: "tahsilat-yonetim.html", icon: "fa-hand-holding-usd", label: "Tahsilatlar" },
        { href: "kasa-banka.html", icon: "fa-piggy-bank", label: "Kasa & Banka" },
        { href: "gider-takip.html", icon: "fa-chart-line", label: "Gider Takibi" }
    ]},

    { type: "dropdown", label: "Muhasebe & Rapor", icon: "fa-calculator", open: false, children: [
        { href: "muhasebe.html", icon: "fa-calculator", label: "Ön Muhasebe" },
        { href: "mali-musavir.html", icon: "fa-file-export", label: "Mali Müşavir Aktarım" },
        { href: "raporlar.html", icon: "fa-chart-bar", label: "Raporlar" }
    ]},

    { type: "dropdown", label: "AI Ajans & İletişim", icon: "fa-robot", open: false, children: [
        { href: "ai-ajans.html", icon: "fa-wand-magic-sparkles", label: "AI Ajans Merkezi" },
        { href: "musteri-iletisim.html", icon: "fa-headset", label: "İletişim & Prospekt" },
        { href: "sosyal-medya.html", icon: "fa-share-alt", label: "Otonom Sosyal Medya" },
        { href: "pazarlama.html", icon: "fa-funnel-dollar", label: "AI Satış Hunisi" }
    ]},

    { type: "dropdown", label: "Sistem & Ayarlar", icon: "fa-cogs", open: false, children: [
        { href: "veri-aktar.html", icon: "fa-cloud-upload-alt", label: "Veri İçe Aktarma" },
        { href: "yasal-loglar.html", icon: "fa-shield-alt", label: "Yasal Onay & IP Logları" }
    ]}
  ];

  const LOGIN_PAGES = new Set(["login.html"]);

  function currentFileName() {
    const parts = String(window.location.pathname || "").split("/");
    const last = parts[parts.length - 1] || "";
    return last || "index.html";
  }

  function ensureAuth() {
    const file = currentFileName();
    if (LOGIN_PAGES.has(file)) return;

    const token = localStorage.getItem("adminToken") || localStorage.getItem("token");
    if (!token) {
      window.location.href = "login.html";
    }
  }

  function ensureLogout() {
    if (typeof window.logout === "function") return;
    window.logout = function logout() {
      localStorage.removeItem("adminToken");
      localStorage.removeItem("token");
      localStorage.removeItem("adminUser");
      window.location.href = "login.html";
    };
  }

  function isTailwindSidebar(navEl) {
    const hasTailwindScript = document.querySelector('script[src*="tailwindcss"]');
    const isTailwindSidebar = document.querySelector('.sidebar')?.classList.contains('bg-slate-900');
    return Boolean(hasTailwindScript || isTailwindSidebar);
  }

  function buildTailwindLink(item, currentFile) {
    if (item.type === "dropdown") {
      const isActiveChild = item.children.some(child => child.href === currentFile);
      const isOpen = isActiveChild || item.open ? 'open' : '';
      
      let html = `<details class="group mb-1" ${isOpen}>`;
      html += `<summary class="flex items-center justify-between px-4 py-2.5 rounded-lg cursor-pointer text-gray-400 hover:bg-slate-800 hover:text-white transition-colors select-none list-none [&::-webkit-details-marker]:hidden">
        <div class="flex items-center gap-3">
          <i class="fas ${item.icon} w-5 text-center"></i>
          <span class="menu-text font-medium text-sm">${item.label}</span>
        </div>
        <i class="fas fa-chevron-down text-xs transition-transform group-open:rotate-180"></i>
      </summary>`;
      html += `<div class="mt-1 ml-4 pl-4 border-l border-slate-700/50 flex flex-col gap-1">`;
      item.children.forEach(child => {
        const active = child.href === currentFile;
        const baseCls = active 
          ? "text-blue-400 font-bold bg-blue-500/10 rounded-md px-3 py-1.5" 
          : "text-gray-400 hover:text-gray-200 px-3 py-1.5 rounded-md hover:bg-slate-800/50 transition-colors";
        html += `<a href="${child.href}" class="flex items-center gap-2 text-sm ${baseCls}">
          <i class="fas ${child.icon} w-4 text-center opacity-70"></i> ${child.label}
        </a>`;
      });
      html += `</div></details>`;
      return html;
    }
    
    // Normal Link
    const active = item.href === currentFile;
    const base = "flex items-center gap-3 px-4 py-2.5 rounded-lg mb-1 " +
      (active ? "bg-blue-600 text-white shadow-md shadow-blue-500/20" : "text-gray-400 hover:bg-slate-800 hover:text-white transition-colors");
    return `
      <a href="${item.href}" class="${base}">
        <i class="fas ${item.icon} w-5 text-center"></i>
        <span class="menu-text font-medium text-sm">${item.label}</span>
      </a>
    `;
  }

  function buildSimpleLink(item, currentFile) {
    if (item.type === "dropdown") {
      const isActiveChild = item.children.some(child => child.href === currentFile);
      const isOpen = isActiveChild || item.open ? 'open' : '';
      
      let html = `<details class="simple-dropdown" ${isOpen} style="margin-bottom: 5px;">`;
      html += `<summary style="padding: 10px 15px; color: #ddd; cursor: pointer; border-radius: 5px; list-style: none; display: flex; justify-content: space-between; align-items: center; background: rgba(255,255,255,0.05);">
        <div><i class="fas ${item.icon}" style="width: 25px; text-align: center;"></i> ${item.label}</div>
        <i class="fas fa-chevron-down" style="font-size: 10px;"></i>
      </summary>`;
      html += `<div style="padding-left: 15px; margin-top: 5px; border-left: 2px solid rgba(255,255,255,0.1); margin-left: 20px;">`;
      item.children.forEach(child => {
        const active = child.href === currentFile;
        const color = active ? "#4dabf7" : "#bbb";
        const fontWeight = active ? "bold" : "normal";
        html += `<a href="${child.href}" style="display: block; padding: 8px 10px; color: ${color}; text-decoration: none; font-size: 14px; font-weight: ${fontWeight};"><i class="fas ${child.icon}" style="width: 20px; font-size:12px;"></i> ${child.label}</a>`;
      });
      html += `</div></details>`;
      
      // Inline style injection to hide native details arrow for simple menu
      if (!window.__ktSimpleDropdownCSS) {
        html += `<style>details.simple-dropdown summary::-webkit-details-marker { display:none; }</style>`;
        window.__ktSimpleDropdownCSS = true;
      }
      return html;
    }
    
    // Normal link
    const cls = item.href === currentFile ? "active" : "";
    return `<a href="${item.href}" class="${cls}"><i class="fas ${item.icon}"></i> ${item.label}</a>`;
  }

  function renderMenu() {
    const file = currentFileName();
    if (LOGIN_PAGES.has(file)) return;

    const sidebarById = document.getElementById("sidebar");
    const sidebarByClass = document.querySelector(".sidebar");

    const nav =
      (sidebarById && sidebarById.querySelector("nav")) ||
      (sidebarByClass && sidebarByClass.querySelector("nav")) ||
      null;

    if (!nav) {
      if (!sidebarByClass) return;
      const h2 = sidebarByClass.querySelector("h2");
      const titleHtml = h2 ? `<h2>${h2.textContent || "Kurumsal Tedarikçi"}</h2>` : `<h2>Kurumsal Tedarikçi</h2>`;
      const links = MENU.map((it) => buildSimpleLink(it, file)).join("\n");
      const logout = `<a href="#" onclick="logout()" style="margin-top:20px; border-top:1px solid #333; padding-top:15px;"><i class="fas fa-sign-out-alt"></i> Çıkış Yap</a>`;
      sidebarByClass.innerHTML = `${titleHtml}\n${links}\n${logout}`;
      return;
    }

    const useTailwind = isTailwindSidebar(nav);
    const html = MENU.map((it) =>
      useTailwind ? buildTailwindLink(it, file) : buildSimpleLink(it, file)
    ).join("\n");

    if (useTailwind) {
      nav.innerHTML =
        html +
        `
        <div class="mt-auto pt-4 border-t border-slate-700/50">
          <a href="#" onclick="logout()" class="flex items-center gap-3 px-4 py-2.5 text-red-400 hover:bg-red-500/10 hover:text-red-300 rounded-lg transition-colors">
            <i class="fas fa-sign-out-alt w-5 text-center"></i>
            <span class="menu-text font-medium text-sm">Çıkış Yap</span>
          </a>
        </div>
      `;
    } else {
      nav.innerHTML = html + `\n<a href="#" onclick="logout()" style="margin-top:20px; border-top:1px solid #333; padding-top:15px;"><i class="fas fa-sign-out-alt"></i> Çıkış Yap</a>`;
    }
  }

  ensureLogout();
  ensureAuth();
  
  function initAdminPwa() {
    if (!document.querySelector('link[rel="manifest"]')) {
      const m = document.createElement('link');
      m.rel = 'manifest';
      m.href = '/manifest.json';
      document.head.appendChild(m);
    }
    if (!document.querySelector('meta[name="theme-color"]')) {
      const t = document.createElement('meta');
      t.name = 'theme-color';
      t.content = '#0f172a';
      document.head.appendChild(t);
    }
    if (!document.querySelector('link[rel="apple-touch-icon"]')) {
      const a = document.createElement('link');
      a.rel = 'apple-touch-icon';
      a.href = '/images/pwa-icon.png';
      document.head.appendChild(a);
    }
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }

  function initResponsive() {
    initAdminPwa();
    if (document.getElementById('kt-mobile-style')) return;

    const style = document.createElement('style');
    style.id = 'kt-mobile-style';
    style.innerHTML = `
      .sidebar { overflow-y: auto !important; }
      .kt-admin-mobile-bar { display: none; }
      @media (max-width: 1024px) {
        html, body { max-width: 100vw !important; overflow-x: hidden !important; }
        body { padding-top: 56px !important; }
        .menu-btn { display: none !important; }
        .kt-admin-mobile-bar {
          display: flex !important;
          position: fixed;
          top: 0; left: 0; right: 0;
          height: 54px;
          background: #0f172a;
          color: #ffffff;
          z-index: 10002;
          align-items: center;
          justify-content: space-between;
          padding: 0 10px;
          gap: 8px;
          box-shadow: 0 2px 10px rgba(0,0,0,0.2);
        }
        .kt-admin-mob-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          background: rgba(255,255,255,0.12);
          color: #ffffff;
          border: none;
          border-radius: 8px;
          padding: 7px 10px;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          white-space: nowrap;
        }
        .kt-admin-mob-btn.logout { background: rgba(239,68,68,0.22); color: #fecaca; }
        .kt-admin-mob-title {
          flex: 1;
          text-align: center;
          font-size: 14px;
          font-weight: 700;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .sidebar {
          transform: translateX(-100%) !important;
          z-index: 10005 !important;
          top: 0 !important;
          height: 100vh !important;
          transition: transform 0.3s ease-in-out !important;
        }
        div.sidebar.fixed { left: 0 !important; }
        .sidebar.mobile-open, .sidebar.active {
          transform: translateX(0) !important;
          box-shadow: 2px 0 15px rgba(0,0,0,0.5);
        }
        .main-content, .content-area, .main, main, .main-container {
          margin-left: 0 !important;
          padding: 14px !important;
          width: 100% !important;
          max-width: 100vw !important;
          box-sizing: border-box !important;
        }
        .header, .top-bar, .page-header, .filters, .filter-bar, .toolbar, .actions {
          flex-wrap: wrap !important;
          gap: 8px !important;
        }
        .stats-grid, .grid, .grid-cols-2, .grid-cols-3, .grid-cols-4, .form-grid {
          grid-template-columns: 1fr !important;
        }
        .modal-content, .modal-box, .card {
          max-width: 100% !important;
          box-sizing: border-box !important;
        }
        table, .overflow-x-auto {
          display: block;
          overflow-x: auto;
          -webkit-overflow-scrolling: touch;
          white-space: nowrap;
          width: 100%;
        }
      }
      .mobile-toggle-btn { display: none !important; }
      .mobile-overlay {
        display: none;
        position: fixed;
        top: 0; left: 0; right: 0; bottom: 0;
        background: rgba(0,0,0,0.5);
        z-index: 10003;
        backdrop-filter: blur(2px);
      }
      .mobile-overlay.active { display: block; }
    `;
    document.head.appendChild(style);

    const file = currentFileName();
    const isDash = file === 'index.html';
    const topBar = document.createElement('div');
    topBar.className = 'kt-admin-mobile-bar';
    topBar.innerHTML = `
      <div style="display:flex;align-items:center;gap:6px;">
        <button type="button" class="kt-admin-mob-btn" id="ktAdminMenuBtn"><i class="fas fa-bars"></i> Menü</button>
        ${isDash ? '' : '<button type="button" class="kt-admin-mob-btn" id="ktAdminBackBtn"><i class="fas fa-arrow-left"></i> Geri</button>'}
      </div>
      <div class="kt-admin-mob-title">Kurumsal Admin</div>
      <button type="button" class="kt-admin-mob-btn logout" id="ktAdminLogoutBtn"><i class="fas fa-sign-out-alt"></i> Çıkış</button>
    `;
    document.body.appendChild(topBar);

    const overlay = document.createElement('div');
    overlay.className = 'mobile-overlay';
    document.body.appendChild(overlay);

    const menuBtn = document.getElementById('ktAdminMenuBtn');
    const backBtn = document.getElementById('ktAdminBackBtn');
    const logoutBtn = document.getElementById('ktAdminLogoutBtn');

    function toggleMenu() {
      const sidebar = document.querySelector('.sidebar');
      if (sidebar) {
        const isOpen = sidebar.classList.toggle('mobile-open');
        sidebar.classList.toggle('active', isOpen);
        overlay.classList.toggle('active', isOpen);
        if (menuBtn) menuBtn.innerHTML = isOpen ? '<i class="fas fa-times"></i> Kapat' : '<i class="fas fa-bars"></i> Menü';
        document.body.style.overflow = isOpen ? 'hidden' : '';
      }
    }

    if (menuBtn) menuBtn.addEventListener('click', toggleMenu);
    if (backBtn) backBtn.addEventListener('click', () => {
      if (window.history.length > 1) window.history.back();
      else window.location.href = 'index.html';
    });
    if (logoutBtn) logoutBtn.addEventListener('click', () => window.logout && window.logout());
    overlay.addEventListener('click', toggleMenu);
  }

  // Wait for DOM (some pages put scripts in <head>)
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      renderMenu();
      initResponsive();
    });
  } else {
    renderMenu();
    initResponsive();
  }
})();

