import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { GOOGLE_API, GOOGLE_SIGN_IN, isGoogleConfigured } from './src/config/google.ts'
import { APP_DESCRIPTION, APP_NAME, APP_SHORT_NAME, BACKGROUND_COLOR, BRAND_COLOR } from './src/config/app.ts'

// Limits what the built app can contact: itself, plus Google only when Google backup is set up.
const google = (path: string) => (isGoogleConfigured ? ` ${path}` : '')
const CSP = [
  "default-src 'self'",
  `script-src 'self'${google(`${GOOGLE_SIGN_IN}client`)}`,
  `style-src 'self' 'unsafe-inline'${google(`${GOOGLE_SIGN_IN}style`)}`,
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${google(GOOGLE_SIGN_IN)}${google(GOOGLE_API)}`,
  `frame-src ${isGoogleConfigured ? GOOGLE_SIGN_IN : "'none'"}`,
  "worker-src 'self'",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

function htmlMeta(): Plugin {
  let isBuild = false
  return {
    name: 'app-html-meta',
    configResolved(config) {
      isBuild = config.command === 'build'
    },
    transformIndexHtml(html) {
      return html
        .replaceAll('%APP_NAME%', APP_NAME)
        .replaceAll('%APP_SHORT_NAME%', APP_SHORT_NAME)
        .replaceAll('%APP_DESCRIPTION%', APP_DESCRIPTION)
        .replaceAll('%BRAND_COLOR%', BRAND_COLOR)
        .replace('<!--CSP-->', isBuild ? `<meta http-equiv="Content-Security-Policy" content="${CSP}" />` : '')
    },
  }
}

export default defineConfig({
  // Relative paths let the same build run at a domain root or in a sub-folder such as GitHub Pages.
  base: './',
  define: { __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
  plugins: [
    react(),
    tailwindcss(),
    htmlMeta(),
    VitePWA({
      // src/components/AppUpdate.tsx decides when to reload, so an update never discards a half-typed expense.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png', 'theme-init.js'],
      manifest: {
        id: './',
        name: APP_NAME,
        short_name: APP_SHORT_NAME,
        description: APP_DESCRIPTION,
        lang: 'en-IN',
        start_url: './',
        scope: './',
        display: 'standalone',
        theme_color: BRAND_COLOR,
        background_color: BACKGROUND_COLOR,
        categories: ['finance', 'productivity'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Add expense', url: './#/add', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        // App files only. Expenses live in IndexedDB and never enter this cache.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
})
