<div align="center">
  <a href="https://mathrush.nekos.my.id">
    <img src="./public/og-image.png" alt="MathRush Banner" width="100%" style="border-radius: 16px;" />
  </a>

  <h1>⚡ MathRush — Arena Hitung Cepat Semua Kalangan</h1>

  <p>
    Aplikasi latihan hitung cepat lintas platform (<strong>Web PWA & Android APK Offline-First</strong>) dengan <strong>Smart Telemetry AI Coach</strong>, <strong>14+ Perpustakaan Trik Interaktif</strong>, <strong>Adu Link Soal Kembar</strong>, dan <strong>Top 10 Global Anti-Cheat</strong>.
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
    <a href="https://mathrush.nekos.my.id"><strong>🌐 Mainkan di Web</strong></a> ·
    <a href="https://github.com/ShikoChik0/mathrush/releases/latest"><strong>📱 Download APK Android</strong></a> ·
    <a href="#-fitur-utama">Fitur</a> ·
    <a href="#%EF%B8%8F-arsitektur--anti-cheat">Arsitektur</a> ·
    <a href="#-menjalankan-secara-lokal">Instalasi</a>
  </p>
</div>

---

## ✨ Fitur Utama

| Fitur | Deskripsi |
| :--- | :--- |
| **🎮 3 Mode Permainan** | **Mode Waktu** (`15s / 30s / 60s / 120s`), **Mode Sprint** (`10 / 25 / 50 soal` tanpa timer mundur), dan **Latihan Zen** (timer bebas tanpa tekanan poin). |
| **🔥 4 Tingkat Kesulitan** | **Mudah (1x)**, **Sedang (3x)**, **Sulit (8x)**, hingga **Insane (20x)** yang mencakup pangkat (`xʸ`), akar (`√`), persen (`%`), modulo, dan pembagian 2 desimal (`8,33`). |
| **🧠 Smart Telemetry AI Coach** | Menganalisis catatan waktu per soal (ms) dari 30 sesi terakhir secara **100% lokal & offline** untuk mendeteksi operasi terlemah, tren kecepatan, dan merekomendasikan latihan personal. |
| **📚 Perpustakaan Trik (14+ Trik)** | Materi hitung cepat terstruktur (**Dasar, Menengah, Lanjutan, Insane**) lengkap dengan contoh visual dan tombol **Latihan 5 Soal Interaktif** per trik. |
| **⚔️ Adu Link Teman (Live Room Duel 1 vs 1)** | Buat *Live Room Duel 1 vs 1* (**Supabase Realtime**) lewat link (`/?c=...`) dengan soal **100% kembar**, pantau status lawan *live* (**Belum selesai** → skor otomatis muncul), dan bagikan lewat **Native Share Sheet Android**. |
| **🏆 Top 10 Global & Misi WIB** | Papan peringkat terverifikasi server + Misi Harian (`00:00 WIB`) dan Mingguan (`Malam Minggu 00:00 WIB`) dengan deteksi anti-manipulasi jam perangkat. |
| **📱 Offline-First (Web PWA & Android APK)** | Tersedia sebagai Web PWA dan aplikasi Android native (`Capacitor`) dengan Google Sign-In native. Progres lokal tersimpan di **IndexedDB (Dexie.js)** dan otomatis tersinkron ke Cloud saat kembali online. |
| **🌐 Bilingual (ID / EN) & Tema Sistem** | Sistem *i18n zero-dependency* instan (`0 ms`) dengan deteksi bahasa & zona waktu otomatis, tema mengikuti perangkat (*System / Light / Dark*), serta sinkronisasi preferensi *Last Write Wins* lintas Web & Android. |
| **📳 Haptic Feedback 3 Level** | Umpan balik getaran taktil (*Penuh / Ringkas Arena / Mati*) via `@capacitor/haptics` & Web Vibration fallback untuk navigasi, jawaban benar/salah, hitungan mundur, kombo (`5/10/20`), klaim misi, & kemenangan duel. |
| **🔔 Notifikasi Hybrid Anti-Ganggu** | Pengingat lokal Android (`@capacitor/local-notifications` *inexact* agar hemat baterai) & Web Push VAPID (*Service Worker* + *Supabase Edge Functions*) dengan jam tenang (`21:30–07:30`), *auto-skip* jika sudah main hari ini, *auto-taper* bila diabaikan, tips trik AI Coach, & notif Live Duel. |
| **⚡ Ergonomi Hitung Cepat** | *Auto-submit* instan saat jawaban benar, bebas *Backspace*, *Cooldown Skip 0,8d*, efek suara *Web Audio API* (0 KB aset MP3), animasi 60fps, serta Mode Terang & Gelap. |

---

## 🛡️ Arsitektur & Anti-Cheat

MathRush dirancang agar aman digunakan publik tanpa mengorbankan kenyamanan bermain offline:

1. **Verifikasi Server-Side (Supabase PostgreSQL RPC):** Skor dari client tidak pernah dipercaya mentah-mentah. Setiap sesi *Ranked* mengirimkan log operasi & durasi ke fungsi `submit_ranked_session`, di mana PostgreSQL menghitung ulang kebenaran matematika, mengecek konsistensi durasi total, dan menolak anomali bot.
2. **Row Level Security (RLS) Ketat:** Seluruh tabel profil, rekor, dan klaim misi dikunci dari penulisan langsung lewat `anon_key`. Perubahan data hanya diizinkan melalui prosedur RPC tervalidasi (`SECURITY DEFINER`).
3. **Sinkronisasi Zona Waktu Server:** Validasi klaim Misi Harian & Mingguan dikunci pada zona waktu `Asia/Jakarta` (WIB / UTC+7) di server untuk mencegah kecurangan ubah jam perangkat.
4. **Fair Play Duel Link:** Sesi *Adu Link Teman* menghitung Skor Murni secara adil untuk perbandingan *Head-to-Head*, tetapi diisolasi agar tidak masuk ke Top 10 Global.

---

## 🗂️ Struktur Proyek

```text
mathrush/
├── android/                # Proyek native Android hasil Capacitor (nekos.dev.mathrush)
├── public/                 # Ikon PWA, favicon, banner Open Graph, & handler push-sw.js
├── supabase/               # Migrasi SQL, jadwal pg_cron, & Edge Functions Web Push VAPID
├── scripts/                # Skrip generator aset PNG/OG otomatis
├── src/
│   ├── components/         # UI modular (WelcomeGate, LearnView, ChallengesView, PreferencesCard, AudioHapticCard, NotificationsCard, UserAvatar, DownloadApkCard)
│   │   └── DuelRoomView.tsx    # Lobby Room Duel & Layar Hasil Live (1 vs 1)
│   ├── data/               # 14+ materi dwibahasa (ID/EN) & generator soal Perpustakaan Trik
│   ├── db/                 # Skema Dexie.js (IndexedDB), Rolling 30 riwayat, & helper WIB
│   ├── engine/             # Math engine, Seeded RNG, AI Coach (ID/EN), Web Audio SFX, & filter kata
│   ├── i18n/               # Kamus bahasa type-safe (id.ts, en.ts), errorMapper.ts, & AppPreferencesContext
│   ├── lib/                # Inisialisasi client Supabase
│   ├── pages/              # Halaman Kebijakan Privasi (/privacy) & Syarat Ketentuan (/terms)
│   └── services/           # Sinkronisasi Cloud, Google OAuth & Native Sign-In, Antrean Offline, & RPC
│       ├── duelService.ts         # Manajemen Room Duel 1 vs 1 & langganan Supabase Realtime
│       ├── hapticService.ts       # Engine Haptic 3 level (@capacitor/haptics + Web Vibration fallback)
│       ├── notificationService.ts # Notifikasi lokal Android, Web Push VAPID, anti-spam & deep-link
│       └── preferencesService.ts  # Auto-detect bahasa/tema, DOM/StatusBar sync, & Cloud sync LWW
├── .env.example            # Template variabel environment (Supabase, Google Client ID, & VAPID Public Key)
├── capacitor.config.ts     # Konfigurasi Capacitor Android (App ID, HTTPS scheme, & StatusBar)
├── index.html              # Meta SEO, Open Graph, Twitter Card, & viewport-fit safe area
└── vite.config.ts          # Konfigurasi dual-build: Web (Tailwind v4 + Workbox PWA) & mode APK
```

---

## 📱 Instalasi Android (APK)

1. Unduh file `MathRush-v2.4.0-android.apk` dari halaman [**GitHub Releases Terbaru**](https://github.com/ShikoChik0/mathrush/releases/latest).
2. Buka file `.apk` di HP Android kamu (izinkan *Install from unknown sources* jika diminta pertama kali).
3. Aplikasi mendukung **Native Google Sign-In**, penyimpanan **100% offline**, serta update versi menimpa langsung tanpa menghapus data lokal.

---

## 🚀 Menjalankan Secara Lokal

### Prasyarat
- Node.js v20+
- Proyek Supabase *(opsional — aplikasi tetap berjalan penuh dalam mode Guest Offline tanpa konfigurasi .env)*
- **Android Studio** *(opsional — hanya diperlukan jika ingin mengompilasi `.apk` secara lokal)*

### Instalasi
```bash
# 1. Clone repository
git clone https://github.com/ShikoChik0/mathrush.git
cd mathrush

# 2. Install seluruh dependency
npm install

# 3. Salin template environment & isi kunci Supabase kamu
cp .env.example .env

# 4. Jalankan server development
npm run dev
```

### Build Produksi (Web & Android APK)
```bash
# Build versi Web / PWA
npm run build

# Build & sinkronkan aset ke proyek Capacitor Android
npm run build:apk
npx cap open android
```

---

## 🗺️ Roadmap

- [x] Core Math Engine (4 tingkat kesulitan termasuk Mode Insane 20x)
- [x] Anti-Cheat Server-Side (Supabase RPC + RLS) & Google OAuth
- [x] Offline-First PWA (Dexie.js + Service Worker + Auto-Sync)
- [x] Smart Telemetry AI Coach & 14+ Perpustakaan Trik Interaktif
- [x] Mode Adu Link Teman (*Seeded RNG* Soal Kembar)
- [x] Deploy Produksi (`mathrush.nekos.my.id` via Nginx + Cloudflare Tunnel)
- [x] Packaging **Android APK** via Capacitor & publikasi di GitHub Releases
- [x] Dukungan **Google Sign-In Native** di Android (`release.keystore` & SHA-1)
- [x] **Android App Links (`assetlinks.json`)** agar link Adu Teman terbuka langsung di APK
- [x] **Mode Live Duel 1 vs 1 Asinkron** (Supabase Realtime & Native Share)
- [x] **Bilingual ID / EN (`zero-dependency`), Tema Mengikuti Perangkat (`System / Light / Dark`), & Cloud Preferences Sync**
- [x] **Haptic Feedback 3 Level & Notifikasi Hybrid Anti-Ganggu** (Android Local Notifications + Web Push VAPID Supabase)

---

## 📄 Lisensi & Privasi

Dirilis di bawah lisensi MIT. Lihat halaman [Kebijakan Privasi](https://mathrush.nekos.my.id/privacy) dan [Syarat & Ketentuan](https://mathrush.nekos.my.id/terms) untuk detail pengelolaan data pengguna.

Dibuat dengan ⚡ oleh [ShikoChik0](https://github.com/ShikoChik0)
