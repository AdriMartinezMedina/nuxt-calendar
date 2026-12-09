# Tecnologías de Nuxt Calendar

## Lenguajes

| Lenguaje                          | Dónde se usa                                                                |
| --------------------------------- | --------------------------------------------------------------------------- |
| **TypeScript** (modo estricto)    | Todo el código: servidor, cliente, esquemas y utilidades compartidas, tests |
| **Vue 3 (SFC, `<script setup>`)** | Páginas, layouts y componentes                                              |
| **SQL (PostgreSQL)**              | Migraciones generadas por Drizzle (`server/db/migrations`)                  |
| **CSS** (Tailwind v4)             | Estilos vía Nuxt UI y utilidades de Tailwind                                |
| **JSON**                          | Traducciones es/en (`i18n/locales`)                                         |

## Stack

| Capa          | Tecnología                                                                  | Por qué                                                                              |
| ------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Framework     | **Nuxt 4** (Vue 3 + Nitro)                                                  | SSR, rutas de API y PWA en una sola aplicación                                       |
| UI            | **Nuxt UI 4** + **Tailwind CSS 4** + iconos Lucide                          | Componentes accesibles, modo claro/oscuro y mobile-first                             |
| ORM           | **Drizzle ORM** + drizzle-kit                                               | Esquema tipado en TypeScript y migraciones SQL versionadas                           |
| Base de datos | **PGlite** (Postgres embebido) en local · **PostgreSQL** en producción      | Mismo dialecto y migraciones en los dos entornos, sin instalar nada para desarrollar |
| Autenticación | **nuxt-auth-utils** (sesión en cookie sellada) + contraseñas con **scrypt** | Sesiones sin estado en servidor; OAuth de Google opcional                            |
| Validación    | **Zod 4**                                                                   | Esquemas compartidos cliente/servidor (`shared/schemas`) con mensajes i18n           |
| Fechas        | **date-fns 4** + **@date-fns/tz**                                           | Zonas horarias y cambios de horario (DST) correctos                                  |
| Recurrencia   | **rrule**                                                                   | Reglas RFC 5545 con excepciones por ocurrencia                                       |
| i18n          | **@nuxtjs/i18n**                                                            | Español por defecto e inglés                                                         |
| PWA           | **@vite-pwa/nuxt** (Workbox)                                                | Instalable y con lectura sin conexión                                                |

## Calidad y herramientas

| Herramienta                                | Uso                                                                       |
| ------------------------------------------ | ------------------------------------------------------------------------- |
| **Vitest** + @nuxt/test-utils + happy-dom  | Tests unitarios y de servicios (contra PGlite real)                       |
| **Playwright**                             | e2e sobre la build de producción en escritorio (Chrome) y móvil (Pixel 7) |
| **ESLint** (`@nuxt/eslint`) + **Prettier** | Lint y formato comunes a mis proyectos Nuxt                               |
| **vue-tsc** (`nuxt typecheck`)             | Comprobación de tipos                                                     |
| **GitHub Actions**                         | CI: lint, typecheck, tests unitarios y build en cada push                 |
| **Docker**                                 | `Dockerfile` (producción fuera de Vercel)                                 |
| **Vercel** (Nuxt nativo, Fluid compute)    | Hosting de la instancia en uso                                            |
