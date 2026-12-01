/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

import pkg from './package.json' with { type: 'json' };

// Veröffentlicht unter https://cft5v9c8yf-stack.github.io/stundenbuch/ – daher der Pfad /stundenbuch/.
// Nicht ändern, ohne an die Daten zu denken: IndexedDB hängt an der Adresse.
const base = process.env.BASE_PATH ?? '/stundenbuch/';

export default defineConfig({
  base,
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    react(),
    VitePWA({
      // Eine neue Version wartet, bis du „Neu laden“ tippst – nie ein Neuladen mitten in einer Eingabe.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon-64.png'],
      manifest: {
        id: base,
        name: 'Stundenbuch',
        short_name: 'Stundenbuch',
        description: 'Zeiterfassung für den Arbeitstag',
        lang: 'de',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'any',
        background_color: '#f6f4ef',
        theme_color: '#1d2330',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Alles, was die App braucht, liegt im Paket, auch die Schriften: vollständig offline.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: `${base}index.html`,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  test: {
    environment: 'node',
    // Feste Zeitzone, damit Datums- und Sommerzeittests überall gleich laufen.
    env: { TZ: 'Europe/Berlin' },
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
