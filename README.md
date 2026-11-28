<div align="center">
  <a href="https://mathrush.nekos.my.id">
    <img src="./public/og-image.png?v=240" alt="MathRush Banner" width="100%" style="border-radius: 16px;" />
  </a>

  <h1>⚡ MathRush — Mental Math Arena for Everyone</h1>

  <p>
    Cross-platform mental math training app (<strong>Offline-First Web PWA &amp; Android APK</strong>) with a <strong>Smart Telemetry AI Coach</strong>, <strong>14+ Quick Tricks Library</strong>, <strong>Live 1v1 Duels</strong>, and a server-verified <strong>Global Top 10 Leaderboard</strong>.
  </p>

  <p>
    <a href="https://mathrush.nekos.my.id">
      <img src="https://img.shields.io/badge/Live_Demo-mathrush.nekos.my.id-4F46E5?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Live Demo" />
    </a>
    <a href="https://github.com/ShikoChik0/mathrush/releases/latest">
      <img src="https://img.shields.io/badge/Download_APK-Android_v2.4-10B981?style=for-the-badge&logo=android&logoColor=white" alt="Download Android APK" />
    </a>
    <img src="https://img.shields.io/badge/PWA-Offline_Ready-F59E0B?style=for-the-badge&logo=pwa&logoColor=white" alt="PWA Ready" />
    <a href="https://github.com/ShikoChik0/mathrush/blob/main/LICENSE">
      <img src="https://img.shields.io/badge/License-MIT-slate?style=for-the-badge" alt="License" />
    </a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB" />
    <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" />
    <img src="https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white" />
    <img src="https://img.shields.io/badge/Tailwind_CSS_v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" />
    <img src="https://img.shields.io/badge/Capacitor_Android-119EFF?style=flat-square&logo=capacitor&logoColor=white" />
    <img src="https://img.shields.io/badge/Supabase-3ECF8E?style=flat-square&logo=supabase&logoColor=white" />
    <img src="https://img.shields.io/badge/IndexedDB_(Dexie)-1E293B?style=flat-square" />
  </p>

  <p>
    <a href="https://mathrush.nekos.my.id"><strong>🌐 Play on Web</strong></a> ·
    <a href="https://github.com/ShikoChik0/mathrush/releases/latest"><strong>📱 Download Android APK</strong></a> ·
    <a href="#-key-features">Features</a> ·
    <a href="#%EF%B8%8F-architecture--anti-cheat">Architecture</a> ·
    <a href="#-running-locally">Setup</a>
  </p>
</div>

---

## ✨ Key Features

| Feature | Description |
| :--- | :--- |
| **🎮 3 Game Modes** | **Timed Mode** (`15s / 30s / 60s / 120s`), **Sprint Mode** (`10 / 25 / 50` questions race), and **Zen Practice** (custom timer with zero score pressure). |
| **🔥 4 Difficulty Tiers** | **Basic (1x)**, **Medium (3x)**, **Hard (8x)**, up to **Insane (20x)** covering exponents (`xʸ`), square roots (`√`), percentages (`%`), modulo, and 2-decimal division (`8.33`). |
| **🧠 Smart Telemetry AI Coach** | Analyzes per-question timing (ms) across your rolling last 30 sessions **100% locally & offline** to detect weak operations, track speed trends, and recommend tailored drills. |
| **📚 14+ Quick Tricks Library** | Structured mental math guides (**Basic, Intermediate, Advanced, Insane**) complete with step-by-step visual breakdowns and interactive **5-Question Trick Drills**. |
| **⚔️ Live 1v1 Asynchronous Duels** | Create live duel rooms (**Supabase Realtime**) via shareable links (`/?c=...`) with **100% identical seeded questions**, live opponent tracking, and Android **Native Share Sheet** support. |
| **🏆 Global Top 10 & WIB Quests** | Server-verified global leaderboards plus Daily (`00:00 WIB`) and Weekly (`Sunday 00:00 WIB`) quests protected against device-clock tampering. |
| **📱 100% Offline-First PWA & Android APK (`v2.4`)** | Available as an installable Web PWA and native Android app (`Capacitor`) with Google Sign-In. Progress is persisted locally in **IndexedDB (Dexie.js)** and synced automatically when online. |
| **🌐 Bilingual (`EN / ID`) & System Theme** | Instant `0 ms` zero-dependency i18n with automatic device locale & timezone detection, system-synced theming (`System / Light / Dark`), and Last-Write-Wins cloud preferences sync. |
| **📳 3-Level Haptic Feedback** | Configurable tactile feedback (`Full / Gameplay Only / Off`) powered by `@capacitor/haptics` and Web Vibration fallback for navigation, answers, countdowns, combos (`5/10/20`), quest claims, and duel wins. |
| **🔔 Smart Anti-Spam Notifications** | Hybrid Android local notifications (`@capacitor/local-notifications`, inexact battery-safe scheduling) + Web Push VAPID (`Service Worker` + `Supabase Edge Functions`) with `21:30–07:30` quiet hours, auto-skip if played today, auto-taper backoff, AI Coach tips, and Live Duel alerts. |
| **⚡ Speed-Focused Ergonomics** | Instant answer auto-submit, backspace-free flow, `0.8s` skip cooldown, synthesized Web Audio SFX (`0 KB` audio assets), and crisp 60fps light/dark UI. |

---

## 🛡️ Architecture & Anti-Cheat

MathRush is built for public competitive play while remaining responsive and offline-ready:

1. **Server-Side Score Verification (Supabase PostgreSQL RPC):** Client scores are never trusted directly. Every Ranked session submits operation logs and durations to `submit_ranked_session`, where PostgreSQL verifies math answers, timing consistency, and rejects bot anomalies.
2. **Strict Row Level Security (RLS):** Profile, record, subscription, and quest-claim tables block raw client writes via `anon_key`. Mutations happen exclusively through validated `SECURITY DEFINER` RPCs.
3. **Server-Locked Quest Timestamps:** Daily and Weekly quest validation is anchored to `Asia/Jakarta` (WIB / UTC+7) on the server to prevent local clock manipulation.
4. **Fair-Play Isolated Duels:** Live 1v1 duels compute Pure Score consistently for fair head-to-head comparison while remaining isolated from Global Top 10 rankings.

---

## 🗂️ Project Structure

```text
mathrush/
├── android/                # Native Android project via Capacitor (nekos.dev.mathrush)
├── public/                 # PWA icons, favicon, Open Graph banner, & push-sw.js handler
├── supabase/               # SQL migrations, pg_cron schedule, & Web Push Edge Functions
├── scripts/                # Automated PNG icon & OG banner generator script
├── src/
│   ├── components/         # Modular UI (WelcomeGate, LearnView, ChallengesView, PreferencesCard, AudioHapticCard, NotificationsCard, UserAvatar, DownloadApkCard)
│   │   └── DuelRoomView.tsx    # Live 1v1 Duel Room lobby & real-time comparison screen
│   ├── data/               # 14+ bilingual tricks (EN/ID) & dynamic drill generators
│   ├── db/                 # Dexie.js IndexedDB schema, rolling-30 store, & WIB quest helpers
│   ├── engine/             # Math engine, seeded RNG, AI Coach, Web Audio SFX, & profanity filter
│   ├── i18n/               # Type-safe dictionaries (id.ts, en.ts), errorMapper.ts, & AppPreferencesContext
│   ├── lib/                # Supabase client initialization
│   ├── pages/              # Privacy Policy (/privacy) & Terms of Service (/terms)
│   └── services/           # Cloud sync, OAuth & native Google Sign-In, offline queue, & RPCs
│       ├── duelService.ts         # 1v1 Duel room lifecycle & Supabase Realtime subscriptions
│       ├── hapticService.ts       # 3-level haptic engine (@capacitor/haptics + Web Vibration)
│       ├── notificationService.ts # Android local notifications, Web Push VAPID & deep links
│       └── preferencesService.ts  # Auto language/theme detection, DOM/StatusBar & LWW sync
├── .env.example            # Environment variable template (Supabase, Google Client ID, & VAPID Public Key)
├── capacitor.config.ts     # Capacitor Android config (App ID, HTTPS scheme, & StatusBar)
├── index.html              # SEO meta tags, Open Graph, Twitter Card, & viewport-fit safe area
└── vite.config.ts          # Dual-target config: Web (Tailwind v4 + Workbox PWA) & APK build
```

---

## 📱 Android APK Installation (`v2.4`)

1. Download `MathRush-v2.4.0-android.apk` from [**Latest GitHub Releases**](https://github.com/ShikoChik0/mathrush/releases/latest).
2. Open the `.apk` file on your Android device (allow *Install from unknown sources* if prompted).
3. Supports **Native Google Sign-In**, **100% offline local storage**, haptic feedback, smart local notifications, and seamless in-place updates without wiping local data.

---

## 🚀 Running Locally

### Prerequisites
- Node.js v20+
- A Supabase project *(optional — works out-of-the-box in Guest Offline mode without `.env`)*
- **Android Studio** *(optional — only needed to compile local `.apk` builds)*

### Setup
```bash
# 1. Clone the repository
git clone https://github.com/ShikoChik0/mathrush.git
cd mathrush

# 2. Install dependencies
npm install

# 3. Copy the environment template and configure keys
cp .env.example .env

# 4. Start the local dev server
npm run dev
```

### Production Builds (Web PWA & Android APK)
```bash
# Build Web / PWA bundle
npm run build

# Build & sync assets into Capacitor Android
npm run build:apk
npx cap open android
```

---

## 🗺️ Roadmap

- [x] Core Math Engine (4 difficulty tiers including Insane 20x)
- [x] Server-Side Anti-Cheat (Supabase RPC + RLS) & Google OAuth
- [x] Offline-First PWA (Dexie.js + Service Worker + Auto-Sync)
- [x] Smart Telemetry AI Coach & 14+ Interactive Quick Tricks Library
- [x] Twin-Seeded Friend Challenge Mode (*Seeded RNG*)
- [x] Production Deployment (`mathrush.nekos.my.id`)
- [x] **Android APK** Packaging via Capacitor & GitHub Releases
- [x] Native **Google Sign-In** on Android (`release.keystore` & SHA-1)
- [x] **Android App Links (`assetlinks.json`)** for direct in-app challenge links
- [x] **Live 1v1 Asynchronous Duels** (Supabase Realtime & Native Share)
- [x] **Bilingual EN / ID (`zero-dependency`), System Theme (`System / Light / Dark`), & Cloud Preferences Sync**
- [x] **3-Level Haptic Feedback & Hybrid Anti-Spam Notifications** (Android Local + Web Push VAPID)

---

## 📄 License & Privacy

Released under the MIT License. Review the [Privacy Policy](https://mathrush.nekos.my.id/privacy) and [Terms & Conditions](https://mathrush.nekos.my.id/terms) for user data handling details.

Built with ⚡ by [ShikoChik0](https://github.com/ShikoChik0)
