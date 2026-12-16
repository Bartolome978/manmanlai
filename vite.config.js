import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // Makes the app installable on a phone and lets it work offline (see docs/deploy-phone.md).
    // The plugin writes the manifest and a service worker into the build. 'autoUpdate' means
    // a new version downloads in the background and takes over by itself; src/main.jsx then
    // shows a short "new version loaded" note.
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon-64x64.png', 'apple-touch-icon.png'],
      manifest: {
        name: '慢慢来 manmanlai',
        short_name: '慢慢来',
        description: 'Chinese study app: HSK flashcards, reading and quizzes',
        lang: 'zh-CN',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#faf6f0',
        theme_color: '#c0392b',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Save the whole build on the phone, so the app opens without a connection
        globPatterns: ['**/*.{js,css,html,svg,png,ico,json,mp3}'],
        // The word lists make the main script large; allow it to be saved too
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        cleanupOutdatedCaches: true,
      },
    }),
  ],
})
