import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const publicDir = path.resolve('public');
fs.mkdirSync(publicDir, { recursive: true });

// 1. Ikon Utama MathRush (Vector Tajam)
const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#6366F1"/>
      <stop offset="100%" stop-color="#4338CA"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="118" fill="url(#bg)"/>
  <path d="M294 84L142 284h104l-26 144 152-200H268l26-144z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="14" stroke-linejoin="round"/>
</svg>`;

// 2. Banner Open Graph 1200x630 untuk WhatsApp, Discord, Telegram & X
const ogSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="ogBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="55%" stop-color="#1E1B4B"/>
      <stop offset="100%" stop-color="#312E81"/>
    </linearGradient>
    <linearGradient id="logoGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#6366F1"/>
      <stop offset="100%" stop-color="#4F46E5"/>
    </linearGradient>
  </defs>

  <rect width="1200" height="630" fill="url(#ogBg)"/>
  <circle cx="1040" cy="110" r="240" fill="#6366F1" fill-opacity="0.18"/>
  <circle cx="140" cy="560" r="200" fill="#10B981" fill-opacity="0.12"/>

  <!-- Dekorasi simbol matematika halus di sisi kanan -->
  <text x="900" y="250" font-family="Segoe UI, Arial, sans-serif" font-size="110" font-weight="800" fill="#FFFFFF" fill-opacity="0.07">+ −</text>
  <text x="875" y="380" font-family="Segoe UI, Arial, sans-serif" font-size="110" font-weight="800" fill="#FFFFFF" fill-opacity="0.07">× ÷</text>
  <text x="910" y="495" font-family="Segoe UI, Arial, sans-serif" font-size="82" font-weight="800" fill="#FFFFFF" fill-opacity="0.07">x² √</text>

  <!-- Logo Box -->
  <rect x="84" y="88" width="104" height="104" rx="28" fill="url(#logoGrad)"/>
  <path d="M144 105L112 147h22l-5 30 32-42h-22l5-30z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="3" stroke-linejoin="round"/>

  <!-- Brand (version-agnostic, clean global identity) -->
  <text x="212" y="148" font-family="Plus Jakarta Sans, Segoe UI, Arial, sans-serif" font-size="60" font-weight="800" fill="#FFFFFF">MathRush</text>
  <text x="212" y="186" font-family="Plus Jakarta Sans, Segoe UI, Arial, sans-serif" font-size="24" font-weight="600" fill="#A5B4FC">mathrush.nekos.my.id</text>

  <!-- Headline -->
  <text x="84" y="286" font-family="Plus Jakarta Sans, Segoe UI, Arial, sans-serif" font-size="56" font-weight="800" fill="#FFFFFF">Mental Math Arena</text>
  <text x="84" y="350" font-family="Plus Jakarta Sans, Segoe UI, Arial, sans-serif" font-size="56" font-weight="800" fill="#818CF8">for Everyone</text>

  <!-- Subheadline -->
  <text x="84" y="408" font-family="Plus Jakarta Sans, Segoe UI, Arial, sans-serif" font-size="23.5" font-weight="500" fill="#CBD5E1">Train your brain reflexes from Basic to Insane. Free, Bilingual &amp; 100% Offline-Ready.</text>

  <!-- 4 Feature Pills -->
  <rect x="84" y="468" width="172" height="52" rx="16" fill="#1E293B" stroke="#475569" stroke-width="2"/>
  <text x="170" y="502" text-anchor="middle" font-family="Plus Jakarta Sans, Segoe UI, Arial, sans-serif" font-size="21" font-weight="700" fill="#F8FAFC">AI Coach</text>

  <rect x="276" y="468" width="244" height="52" rx="16" fill="#1E293B" stroke="#475569" stroke-width="2"/>
  <text x="398" y="502" text-anchor="middle" font-family="Plus Jakarta Sans, Segoe UI, Arial, sans-serif" font-size="21" font-weight="700" fill="#34D399">14+ Quick Tricks</text>

  <rect x="540" y="468" width="222" height="52" rx="16" fill="#1E293B" stroke="#475569" stroke-width="2"/>
  <text x="651" y="502" text-anchor="middle" font-family="Plus Jakarta Sans, Segoe UI, Arial, sans-serif" font-size="21" font-weight="700" fill="#FBBF24">Live 1v1 Duel</text>

  <rect x="782" y="468" width="224" height="52" rx="16" fill="#1E293B" stroke="#475569" stroke-width="2"/>
  <text x="894" y="502" text-anchor="middle" font-family="Plus Jakarta Sans, Segoe UI, Arial, sans-serif" font-size="21" font-weight="700" fill="#A5B4FC">Global Top 10</text>

  <!-- Subtle bottom-right attribution -->
  <text x="1116" y="592" text-anchor="end" font-family="Plus Jakarta Sans, Segoe UI, Arial, sans-serif" font-size="16" font-weight="600" fill="#94A3B8" fill-opacity="0.72">by nekos dev</text>
</svg>`;

async function run() {
  fs.writeFileSync(path.join(publicDir, 'icon.svg'), iconSvg, 'utf8');

  const iconBuf = Buffer.from(iconSvg);
  await sharp(iconBuf).resize(32, 32).png().toFile(path.join(publicDir, 'favicon-32x32.png'));
  await sharp(iconBuf).resize(180, 180).png().toFile(path.join(publicDir, 'apple-touch-icon.png'));
  await sharp(iconBuf).resize(192, 192).png().toFile(path.join(publicDir, 'pwa-192x192.png'));
  await sharp(iconBuf).resize(512, 512).png().toFile(path.join(publicDir, 'pwa-512x512.png'));

  // Kompresi palette agar ukuran PNG selalu ringan (< 80 KB) dan langsung lolos limit WhatsApp
  await sharp(Buffer.from(ogSvg))
    .png({ compressionLevel: 9, palette: true, quality: 90 })
    .toFile(path.join(publicDir, 'og-image.png'));

  const ogSizeKb = (fs.statSync(path.join(publicDir, 'og-image.png')).size / 1024).toFixed(1);
  console.log(`Sukses! Semua ikon & og-image.png (${ogSizeKb} KB) berhasil dibuat di folder public/`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
