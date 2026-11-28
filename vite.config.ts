import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const isApk = mode === 'apk';

  return {
    plugins: [
      react(),
      tailwindcss(),
      ...(!isApk
        ? [
            VitePWA({
              registerType: 'autoUpdate',
              includeAssets: ['icon.svg', 'favicon-32x32.png', 'apple-touch-icon.png', 'og-image.png'],
              manifest: {
                name: 'MathRush — Arena Hitung Cepat',
                short_name: 'MathRush',
                description:
                  'Aplikasi latihan hitung cepat dengan AI Coach, Perpustakaan Trik, Adu Link Teman, dan Top 10 Global.',
                theme_color: '#4F46E5',
                background_color: '#F8FAFC',
                display: 'standalone',
                orientation: 'portrait',
                start_url: '/',
                lang: 'id',
                icons: [
                  { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
                  { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
                  { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
                ],
              },
              workbox: {
                globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
                importScripts: ['/push-sw.js'],
                navigateFallback: '/index.html',
                navigateFallbackDenylist: [/^\/\.well-known\//],
              },
            }),
          ]
        : []),
    ],
  };
});
