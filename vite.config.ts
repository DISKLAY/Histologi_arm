import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// base './' — приложение открывается из файлов APK (Capacitor) и с любого пути сайта.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'PDF-инструменты',
        short_name: 'PDF',
        description: 'Офлайн-работа с PDF: объединение, разделение, сжатие и OCR',
        lang: 'ru',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#1f4e79',
        icons: [{ src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: {
        // Весь билд, включая WASM и языковые данные OCR, доступен офлайн.
        globPatterns: ['**/*.{js,css,html,svg,wasm,ttf,woff2,gz,json,webmanifest}'],
        maximumFileSizeToCacheInBytes: 40 * 1024 * 1024,
      },
    }),
  ],
});
