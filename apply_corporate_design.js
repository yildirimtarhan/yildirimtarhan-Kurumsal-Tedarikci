const fs = require('fs');

// 1. Update style.css
let css = fs.readFileSync('public/css/style.css', 'utf8');

// Replace Root Colors
css = css.replace(/--primary:\s*#8b5cf6;/g, '--primary: #0f172a;');
css = css.replace(/--secondary:\s*#06b6d4;/g, '--secondary: #2563eb;');
css = css.replace(/--text:\s*#f3f4f6;/g, '--text: #1e293b;');
css = css.replace(/--text-muted:\s*#9ca3af;/g, '--text-muted: #64748b;');

// Replace body background
css = css.replace(/background-color:\s*var\(--bg-main\);/g, 'background-color: #f8fafc;');

// Remove glow shadows from cards
css = css.replace(/box-shadow:\s*0\s*10px\s*20px\s*rgba\(0,\s*0,\s*0,\s*0\.6\),\s*var\(--glow-purple\);/g, 'box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);');

// Clean up hero section to look premium white/navy
css = css.replace(/\.hero\s*{[^}]+}/g, `.hero { padding: 120px 5% 80px; background: linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%); position: relative; overflow: hidden; display: flex; align-items: center; justify-content: center; min-height: 85vh; border-bottom: 1px solid #cbd5e1; }`);

css = css.replace(/\.hero-content h1\s*{[^}]+}/g, `.hero-content h1 { font-size: clamp(2.5rem, 4vw, 3.5rem); font-weight: 800; line-height: 1.15; margin-bottom: 20px; color: #0f172a; letter-spacing: -1px; }`);

css = css.replace(/\.hero-content p\s*{[^}]+}/g, `.hero-content p { font-size: 1.15rem; color: #475569; margin-bottom: 35px; line-height: 1.6; max-width: 600px; font-weight: 400; }`);

fs.writeFileSync('public/css/style.css', css);

// 2. Update index.html
let indexHtml = fs.readFileSync('public/index.html', 'utf8');

// Remove intro-overlay
let introStart = indexHtml.indexOf('<!-- ===== TANITIM INTRO OVERLAY ===== -->');
let introEnd = indexHtml.indexOf('<!-- ===== /TANITIM INTRO OVERLAY ===== -->');
if (introStart !== -1 && introEnd !== -1) {
    indexHtml = indexHtml.substring(0, introStart) + indexHtml.substring(introEnd + 43);
}

// Update Hero text colors to match white background
indexHtml = indexHtml.replace(/<span class="gradient-text">Sınırları Ortadan Kaldırın<\/span>/g, '<span style="color: #2563eb;">Sınırları Ortadan Kaldırın</span>');
indexHtml = indexHtml.replace(/<span class="badge">/g, '<span class="badge" style="background: rgba(37, 99, 235, 0.1); color: #2563eb; border-color: #2563eb;">');

fs.writeFileSync('public/index.html', indexHtml);

// 3. Update hizmetler.html Hero background
let hizHtml = fs.readFileSync('public/hizmetler.html', 'utf8');
hizHtml = hizHtml.replace(/background:\s*linear-gradient\(135deg,\s*#667eea\s*0%,\s*#764ba2\s*100%\)/g, 'background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%)');
fs.writeFileSync('public/hizmetler.html', hizHtml);

console.log('Premium design applied successfully');
