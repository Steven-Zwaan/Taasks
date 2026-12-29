// https://nuxt.com/docs/api/configuration/nuxt-config
import { fileURLToPath } from 'url'
import { dirname, resolve } from 'path'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  // Everything is behind a client-side login, so there is nothing to render on the server.
  // The start page is stored as a file, which lets the service worker open the app offline.
  ssr: false,
  nitro: {
    prerender: { routes: ['/'] },
    // When the next reminder is due, so the hourly check can leave the database asleep
    storage: { reminders: { driver: 'vercel-runtime-cache', base: 'taasks' } },
    devStorage: { reminders: { driver: 'memory' } },
  },

  modules: [
    '@nuxtjs/tailwindcss',
    '@vite-pwa/nuxt',
  ],

  // Alias for shared folder
  alias: {
    '#shared': resolve(__dirname, './shared'),
  },

  // Runtime config for Auth0 and the daily reminder
  runtimeConfig: {
    vapidPrivateKey: process.env.NUXT_VAPID_PRIVATE_KEY || '',
    cronSecret: process.env.NUXT_CRON_SECRET || '',
    auth0: {
      domain: process.env.NUXT_AUTH0_DOMAIN || '',
      clientId: process.env.NUXT_AUTH0_CLIENT_ID || '',
      clientSecret: process.env.NUXT_AUTH0_CLIENT_SECRET || '',
      audience: process.env.NUXT_AUTH0_AUDIENCE || '',
    },
    public: {
      vapidPublicKey: process.env.NUXT_PUBLIC_VAPID_PUBLIC_KEY || '',
      auth0: {
        domain: process.env.NUXT_PUBLIC_AUTH0_DOMAIN || '',
        clientId: process.env.NUXT_PUBLIC_AUTH0_CLIENT_ID || '',
        audience: process.env.NUXT_PUBLIC_AUTH0_AUDIENCE || '',
      },
    },
  },

  // App configuration with iOS PWA meta tags
  app: {
    head: {
      title: 'Taasks',
      charset: 'utf-8',
      viewport: 'width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no',
      meta: [
        { name: 'description', content: 'Offline-first todo app with sync' },
        { name: 'theme-color', content: '#ffffff' },
        // iOS PWA meta tags
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        // Not black-translucent: recent iOS versions then leave a gap below the app.
        // An iPhone reads this when the app is added to the home screen.
        { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
        { name: 'apple-mobile-web-app-title', content: 'Taasks' },
        // Prevent phone number detection
        { name: 'format-detection', content: 'telephone=no' },
        // PWA safe area
        { name: 'mobile-web-app-capable', content: 'yes' },
      ],
      // Before the first paint, or a dark app would flash white. Same rules as useTheme.
      script: [
        { innerHTML: "var t=localStorage.getItem('theme');if(t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')" },
      ],
      link: [
        { rel: 'manifest', href: '/manifest.webmanifest' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png', sizes: '180x180' },
      ],
    },
  },

  // PWA configuration
  pwa: {
    registerType: 'prompt',
    manifest: {
      name: 'Taasks',
      short_name: 'Taasks',
      description: 'Offline-first todo app with sync',
      theme_color: '#ffffff',
      background_color: '#ffffff',
      display: 'standalone',
      orientation: 'portrait',
      start_url: '/',
      icons: [
        {
          src: '/pwa-192x192.png',
          sizes: '192x192',
          type: 'image/png',
        },
        {
          src: '/pwa-512x512.png',
          sizes: '512x512',
          type: 'image/png',
        },
        {
          src: '/pwa-maskable-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
    },
    workbox: {
      navigateFallback: '/',
      navigateFallbackDenylist: [/^\/api\//],
      // Pre-cache all static assets including icons
      globPatterns: ['**/*.{js,css,html,png,svg,ico,woff,woff2,ttf,eot,webp,jpg,jpeg,gif}'],
      importScripts: ['/sw-notifications.js'],
      cleanupOutdatedCaches: true,
    },
    client: {
      installPrompt: true,
      periodicSyncForUpdates: 3600,
    },
    devOptions: {
      enabled: false,
    },
  },

  // Tailwind configuration (cssPath handles injecting the CSS file)
  tailwindcss: {
    cssPath: '~/assets/css/main.css',
    exposeConfig: false,
  },

  // Vite configuration for CJS module compatibility
  vite: {
    optimizeDeps: {
      include: ['dexie'],
    },
    ssr: {
      noExternal: ['dexie'],
    },
  },
})
