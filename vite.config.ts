/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const rootDir = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // "prompt": a new version waits until the owner taps "Restart now" (see src/pwa/updates.ts), so the
      // app's files are never swapped underneath an open book.
      registerType: 'prompt',
      includeAssets: ['favicon.png', 'icons/boundless-icon.png'],
      manifest: {
        id: '/',
        name: 'Boundless',
        short_name: 'Boundless',
        description: 'Private, offline-first reader for your own EPUB, TXT and PDF books',
        lang: 'en',
        theme_color: '#17120a',
        background_color: '#17120a',
        display: 'standalone',
        orientation: 'any',
        scope: '/',
        start_url: '/',
        categories: ['books', 'education'],
        icons: [
          { src: 'icons/boundless-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/boundless-icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/boundless-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // .mjs = the PDF engine's worker; cached so PDFs open offline too.
        // glossaries/*.json.gz = the built-in series glossaries; cached so they can be installed offline too.
        globPatterns: ['**/*.{js,mjs,css,html,ico,png,svg,woff2}', 'glossaries/*.json.gz'],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: '/index.html',
        // The very first install takes control of the page right away, so "ready to work offline" is true immediately.
        clientsClaim: true,
        cleanupOutdatedCaches: true,
      },
      // The dev-time service worker makes "why is my change not showing?" bugs.
      // Installability is checked against `npm run build && npm run preview` (Phase 5).
      devOptions: { enabled: false },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(rootDir, './src'),
    },
  },
  server: { port: 5174, strictPort: true },
  preview: { port: 4174, strictPort: true },
  test: {
    environment: 'node',
    // Pure-logic tests run in plain Node; tests that need a DOM opt in with
    // a `// @vitest-environment happy-dom` comment at the top of the file.
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    setupFiles: ['src/test/setup.ts'],
  },
})
