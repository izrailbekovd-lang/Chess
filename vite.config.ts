/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// base './' lets the app be hosted from any sub-path (e.g. GitHub Pages)
export default defineConfig({
  base: './',
  // unit tests only; browser tests in e2e/ run with Playwright
  test: { include: ['src/**/*.test.{ts,tsx}'] },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'DebutAtlas — шахматный атлас дебютов',
        short_name: 'DebutAtlas',
        description: 'Библиотека шахматных дебютов, свой репертуар и тренировка с интервальным повторением. Работает офлайн.',
        lang: 'ru',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#16181d',
        theme_color: '#16181d',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest,woff2}'],
        // the opening library chunk is ~0.8 MB
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: 'index.html',
      },
    }),
  ],
});
