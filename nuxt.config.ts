export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  modules: ['@nuxt/ui', '@nuxt/eslint', '@nuxtjs/i18n', 'nuxt-auth-utils', '@vite-pwa/nuxt'],
  pwa: {
    registerType: 'autoUpdate',
    manifest: {
      name: 'Nuxt Calendar',
      short_name: 'Calendar',
      description: 'Calendario compartido para parejas, familias y amigos',
      lang: 'es',
      theme_color: '#1c1917',
      background_color: '#f5f5f4',
      display: 'standalone',
      start_url: '/calendars',
      scope: '/',
      icons: [
        { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
        { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
        {
          src: 'maskable-icon-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
    },
    workbox: {
      navigateFallback: null,
      globPatterns: ['**/*.{js,css,ico,png,svg,woff2}'],
      runtimeCaching: [
        {
          urlPattern: ({ url, request }: { url: URL; request: Request }) =>
            request.method === 'GET' &&
            url.pathname.startsWith('/api/') &&
            !url.pathname.startsWith('/api/auth/'),
          // Sin tiempo límite: con red siempre se espera a datos frescos (si la red tarda, una
          // copia guardada mostraría un calendario sin los últimos cambios); la copia solo se
          // usa cuando no hay conexión.
          handler: 'NetworkFirst',
          options: {
            cacheName: 'api-read',
            expiration: { maxEntries: 100, maxAgeSeconds: 604800 },
          },
        },
        {
          urlPattern: ({ request }: { request: Request }) => request.mode === 'navigate',
          handler: 'NetworkFirst',
          options: { cacheName: 'pages', networkTimeoutSeconds: 4, expiration: { maxEntries: 30 } },
        },
      ],
    },
    client: { installPrompt: true },
    devOptions: { enabled: false },
  },
  css: ['~/assets/css/main.css'],
  // Fuentes del design system, servidas desde el propio dominio (sirven también sin conexión)
  fonts: {
    defaults: { weights: [400, 500, 600, 700], styles: ['normal', 'italic'] },
  },
  build: { transpile: ['vue-router'] },
  typescript: { strict: true },
  i18n: {
    defaultLocale: 'es',
    strategy: 'no_prefix',
    locales: [
      { code: 'es', language: 'es-ES', name: 'Español', file: 'es.json' },
      { code: 'en', language: 'en-US', name: 'English', file: 'en.json' },
    ],
  },
  app: {
    head: {
      title: 'Nuxt Calendar',
      htmlAttrs: { lang: 'es' },
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'theme-color', content: '#f5f5f4', media: '(prefers-color-scheme: light)' },
        { name: 'theme-color', content: '#0c0a09', media: '(prefers-color-scheme: dark)' },
      ],
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      ],
    },
  },
  runtimeConfig: {
    authRateLimit: 10,
    // NUXT_TRUST_PROXY=true solo si un proxy de confianza sobrescribe X-Forwarded-For
    trustProxy: false,
    // NUXT_ADMIN_EMAILS=a@x.com,b@y.com da acceso a /admin sin tocar la base de datos
    adminEmails: '',
    oauth: {
      google: {
        clientId: '',
        clientSecret: '',
      },
      apple: {
        clientId: '',
        teamId: '',
        keyId: '',
        privateKey: '',
      },
    },
    public: {
      // NUXT_PUBLIC_DEMO=1 muestra en /login las credenciales de la demo pública
      demo: false,
      googleEnabled: Boolean(process.env.NUXT_OAUTH_GOOGLE_CLIENT_ID),
      appleEnabled: Boolean(process.env.NUXT_OAUTH_APPLE_CLIENT_ID),
    },
  },
})
