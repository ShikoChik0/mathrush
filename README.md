<div align="center">
  <a href="https://mathrush.nekos.my.id">
    <img src="./public/og-image.png?v=241" alt="MathRush Banner — Mental Math Arena for Everyone" width="100%" style="border-radius: 16px;" />
  </a>

  <h1>⚡ MathRush — Mental Math Arena for Everyone</h1>

  <p>
    Cross-platform mental math training app (<strong>Offline-First Web PWA &amp; Android APK</strong>) powered by a <strong>Smart Telemetry AI Coach</strong>, <strong>14+ Quick Tricks Library</strong>, <strong>Live 1v1 Duels</strong>, and a server-verified <strong>Global Top 10 Leaderboard</strong>.
  </p>

  <p>
    <a href="https://mathrush.nekos.my.id">
      <img src="https://img.shields.io/badge/Live_Demo-mathrush.nekos.my.id-4F46E5?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Live Demo" />
    </a>
    <a href="https://github.com/shikochik0/mathrush/releases/latest">
      <img src="https://img.shields.io/badge/Download_APK-Android_v2.5.0-10B981?style=for-the-badge&logo=android&logoColor=white" alt="Download APK Android v2.5.0" />
    </a>
    <img src="https://img.shields.io/badge/PWA-Offline_Ready-F59E0B?style=for-the-badge&logo=pwa&logoColor=white" alt="PWA Offline Ready" />
    <a href="https://github.com/shikochik0/mathrush/blob/main/LICENSE">
      <img src="https://img.shields.io/badge/License-MIT-slate?style=for-the-badge" alt="MIT License" />
    </a>
    <a href="https://buymeacoffee.com/shikochikom">
      <img src="https://img.shields.io/badge/Buy_Me_a_Coffee-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black" alt="Buy Me a Coffee" />
    </a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB" alt="React" />
    <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite" />
    <img src="https://img.shields.io/badge/Tailwind_CSS_v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS v4" />
    <img src="https://img.shields.io/badge/Capacitor_Android-119EFF?style=flat-square&logo=capacitor&logoColor=white" alt="Capacitor Android" />
    <img src="https://img.shields.io/badge/Supabase-3ECF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase" />
    <img src="https://img.shields.io/badge/IndexedDB_(Dexie)-1E293B?style=flat-square" alt="IndexedDB Dexie" />
  </p>

  <p>
    <a href="https://mathrush.nekos.my.id"><strong>🌐 Play on Web</strong></a> ·
    <a href="https://github.com/shikochik0/mathrush/releases/latest"><strong>📱 Download Android APK</strong></a> ·
    <a href="#-core-features-v250">Features</a> ·
    <a href="#-android-apk-installation--security-note">Android APK</a> ·
    <a href="#-feedback-bug-reports--contributions">Contribute</a> ·
    <a href="#-tech-stack-legal-developer--support">Support</a>
  </p>
</div>

---

## ✨ Core Features (`v2.5.0`)

| Feature | Description |
| :--- | :--- |
| **📅 Global Daily Challenge** | Daily 15-question progressive challenge (Easy → Insane) synced to a deterministic `UTC+7` (WIB) seed worldwide, strictly 1 attempt/day, daily streak tracking, cloud percentile, and spoiler-free Wordle-style emoji grid sharing (`🟩🟨🟥`). |
| **🎮 3 Classic Modes + Custom Zen** | **Timed Mode** (`15s / 30s / 60s / 120s`), **Sprint Mode** (`10 / 25 / 50` questions race), and **Zen Practice** with customizable basic operations (`+`, `−`, `×`, `÷`). |
| **🔁 Mistake Bank Review** | Automatically saves up to 30 recent missed/skipped questions offline, links matching Quick Tricks, and lets you drill mistakes until solved. |
| **📊 Visual Stats & 12-Week Heatmap** | Pure SVG 84-day GitHub-style calendar heatmap with interactive day details and per-operation (`+ − × ÷`) accuracy & average-time bars in Profile. |
| **🖼️ 1080×1350 PNG Score Cards** | Zero-dependency HTML5 Canvas score posters with Daily grid tiles and Live Duel result banners saved cleanly via `@capacitor/filesystem` + Native Share Sheet or web PNG download. |
| **🔥 4 Difficulty Tiers** | **Basic (1x)**, **Medium (3x)**, **Hard (8x)**, and **Insane (20x)** covering exponents (`xʸ`), square roots (`√`), percentages (`%`), modulo, and 2-decimal division (`8.33`). |
| **🌐 Bilingual (`EN / ID`)** | Zero-dependency `0 ms` localization with automatic device language & timezone detection plus Last-Write-Wins cloud-synced preferences across Web & Android. |
| **🎨 System-Synced Theme** | Automatic `System / Light / Dark` theme synchronized in real time with your OS preference, browser `theme-color`, and Android native `StatusBar`. |
| **⚔️ Live 1v1 Asynchronous Duels** | Create live duel rooms (**Supabase Realtime**) via shareable links (`/?c=...`) with **100% identical twin seeded questions**, real-time score updates, PNG score cards, and Android **Native Share Sheet** integration. |
| **📳 3-Level Haptic Feedback** | Configurable tactile feedback (`Full / Gameplay Only / Off`) via `@capacitor/haptics` and Web Vibration fallback for UI navigation, right/wrong cues, countdowns, combos (`5/10/20`), quest claims, Daily shares, and duel wins. |
| **🔔 Smart Anti-Spam Notifications** | Hybrid Android local notifications (`@capacitor/local-notifications`, battery-safe inexact scheduling) + Supabase Web Push VAPID (`Service Worker` + Edge Functions) featuring `21:30–07:30` quiet hours, auto-skip if played today, auto-taper backoff, AI Coach tips, and Live Duel alerts. |
| **🧠 Smart Telemetry AI Coach** | Evaluates per-question response timing (ms) across your rolling last 30 sessions **100% locally & offline** to pinpoint weak operations, measure speed trends, and recommend targeted drills. |
| **📚 14+ Interactive Quick Tricks** | Categorized mental math guides (**Basic, Intermediate, Advanced, Insane**) complete with visual step-by-step breakdowns and 5-question practice drills. |
| **📱 In-App APK Update Checker** | Silent GitHub Releases check (at most once every 24h) inside the Android APK showing a non-intrusive update banner when a newer release ships. |
| **🏆 Global Top 10 & Anti-Cheat** | Server-verified ranked leaderboards, daily/weekly WIB quests with device clock-tampering checks, and **100% Offline-First PWA & Android APK** persistence via IndexedDB (Dexie.js). |

---

## 📱 Android APK Installation & Security Note

1. Download **`MathRush-v2.5.0-android.apk`** from [**Latest GitHub Releases**](https://github.com/shikochik0/mathrush/releases/latest).
2. Open the `.apk` file on your Android device and allow **Install unknown apps** when prompted.
3. Supports **Native Google Sign-In**, **100% offline gameplay & storage**, tactile haptics, smart local reminders, and seamless in-place upgrades without losing local history.

> **Transparency & Security Note:**
> MathRush Android APKs are **self-signed and distributed directly through GitHub Releases** (outside Google Play Store). Because apps distributed outside Play Store are not pre-vetted through Play Console, Android's *Install Unknown Apps* or *Google Play Protect* warning is normal. The full source code, signing setup, and build pipeline are completely open in this repository for independent inspection.

---

## 🛡️ Architecture & Anti-Cheat

- **Server-Side Score Validation (Supabase PostgreSQL RPC):** Client scores are never trusted blindly. Every Ranked run submits raw question telemetry to `submit_ranked_session`, where PostgreSQL recalculates correctness, verifies total duration consistency, and rejects anomalous payloads.
- **Strict Row Level Security (RLS):** Profile, personal best, push subscription, and quest-claim tables deny raw client writes via `anon_key`; mutations occur exclusively through validated `SECURITY DEFINER` RPCs.
- **Fair-Play Duel Isolation:** Live 1v1 duels calculate Pure Score accurately for head-to-head comparison while remaining isolated from Global Top 10 leaderboards.

---

## 🗂️ Project Structure

```text
mathrush/
├── android/                # Native Android project via Capacitor (nekos.dev.mathrush)
├── public/                 # PWA icons, favicon, Open Graph banner, & push-sw.js handler
├── supabase/               # SQL migrations, pg_cron schedule, & Web Push Edge Functions
├── scripts/                # Automated PNG icon & OG banner generator script
├── src/
│   ├── components/         # DailyChallengeCard, StatsVisualCard, LearnView, ChallengesView, DuelRoomView, PreferencesCard, AudioHapticCard, NotificationsCard, ProfileFooter, UserAvatar, DownloadApkCard, WelcomeGate
│   ├── config/             # Canonical app version constant (appVersion.ts)
│   ├── data/               # 14+ bilingual tricks (EN/ID) & dynamic drill generators
│   ├── db/                 # Dexie.js IndexedDB schema (sessions, dailyAttempts, mistakes, & WIB quest helpers)
│   ├── engine/             # Math engine, seeded RNG, AI Coach, Web Audio SFX, & profanity filter
│   ├── i18n/               # Type-safe dictionaries (id.ts, en.ts), errorMapper.ts, & AppPreferencesContext
│   ├── lib/                # Supabase client initialization
│   ├── pages/              # Privacy Policy (/privacy) & Terms of Service (/terms)
│   └── services/           # Daily Challenge, Mistake Bank, PNG Score Card, APK Update Checker, cloud sync, OAuth & native Google Sign-In, duel room, haptics, notifications, & preferences
├── .env.example            # Environment variable template (Supabase, Google Client ID, & VAPID Public Key)
├── capacitor.config.ts     # Capacitor Android config (App ID, HTTPS scheme, & StatusBar)
├── index.html              # SEO meta tags, Open Graph, Twitter Card, & viewport-fit safe area
└── vite.config.ts          # Dual-target config: Web (Tailwind v4 + Workbox PWA) & APK build
```

---

## 🚀 Running Locally

```bash
# 1. Clone the repository
git clone https://github.com/shikochik0/mathrush.git
cd mathrush

# 2. Install dependencies
npm install

# 3. Configure environment variables (optional — works offline in Guest mode without .env)
cp .env.example .env

# 4. Run development server / production builds
npm run dev
npm run build
npm run build:apk
```

---

## 🤝 Feedback, Bug Reports & Contributions

Found an edge case, visual glitch, or have an idea for a new mental math trick?

- 🐛 [**Report a Bug**](https://github.com/shikochik0/mathrush/issues/new)
- 💡 [**Feature Requests & Discussions**](https://github.com/shikochik0/mathrush/issues)
- 🌍 **Contributions Welcome:** Pull requests are warmly appreciated — including adding new community languages inside the type-safe [`src/i18n/`](./src/i18n/) module (`TranslationDictionary` enforces compile-time parity across keys!).

---

## 🛠️ Tech Stack, Legal, Developer & Support

- **Built With:** React · TypeScript · Vite · Tailwind CSS · Capacitor · Supabase · Dexie.js
- **Legal:** [Privacy Policy](https://mathrush.nekos.my.id/privacy) · [Terms & Conditions](https://mathrush.nekos.my.id/terms)
- **Developer:** [**nekos dev**](https://nekos.my.id) — built by [**nekos**](https://github.com/shikochik0)
- **Support the Project:** If MathRush helps sharpen your mental math reflexes, consider giving the repo a ⭐ on GitHub or buying me a coffee!

<p>
  <a href="https://buymeacoffee.com/shikochikom">
    <img src="https://img.shields.io/badge/Buy_Me_a_Coffee-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black" alt="Buy Me a Coffee" />
  </a>
</p>

## 📄 License

Released under the **MIT License**. See [`LICENSE`](./LICENSE) for details.
