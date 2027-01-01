import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'pwa-icon.svg', 'pwa-maskable.svg', 'pwa-icon-192.png', 'pwa-icon-512.png', 'pwa-maskable-512.png'],
      manifest: {
        id: '/',
        name: 'Nammadukaan - Your Shop. Your Digital World.',
        short_name: 'NammaDukaan',
        description: 'Simple billing and point of sale for independent businesses.',
        lang: 'en-IN',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        theme_color: '#176745',
        background_color: '#f6f7f5',
        categories: ['business', 'finance', 'productivity'],
        icons: [
          { src: '/pwa-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        globPatterns: ['**/*.{html,js,css,svg,woff2}'],
      },
      devOptions: { enabled: false },
    }),
  ],
})
