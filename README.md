# Nuxt Calendar

[![CI](https://github.com/AdriMartinezMedina/nuxt-calendar/actions/workflows/ci.yml/badge.svg)](https://github.com/AdriMartinezMedina/nuxt-calendar/actions/workflows/ci.yml)
![Nuxt 4](https://img.shields.io/badge/Nuxt-4-00DC82)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178C6)
![PWA](https://img.shields.io/badge/PWA-instalable-5A0FC8)

**Calendario compartido (PWA) para parejas, familias y amigos**, con turnos laborales. Muestra de un vistazo cuándo
coincidís libres, quién trabaja cuándo y qué planes hay: calendarios con roles, 4 vistas, recurrencia con excepciones,
turnos con patrones, eventos privados, disponibilidad, buscador de huecos comunes y planes con votación.

🌐 **Demo:** [nuxt-calendar-indol.vercel.app](https://nuxt-calendar-indol.vercel.app) · `ana@demo.dev` / `luis@demo.dev`,
contraseña `demo-calendar` (los datos se reinician periódicamente).

## Documentación

| Documento                                            | Contenido                                     |
| ---------------------------------------------------- | --------------------------------------------- |
| [docs/FUNCIONALIDADES.md](./docs/FUNCIONALIDADES.md) | Todas las funcionalidades                     |
| [docs/TECNOLOGIAS.md](./docs/TECNOLOGIAS.md)         | Lenguajes, stack y herramientas               |
| [docs/ARQUITECTURA.md](./docs/ARQUITECTURA.md)       | Carpetas, capas, modelo de datos y decisiones |
| [docs/DESPLIEGUE.md](./docs/DESPLIEGUE.md)           | Vercel, Docker y variables de entorno         |
| [docs/ESPECIFICACION.md](./docs/ESPECIFICACION.md)   | Requisitos de producto de partida             |
| [docs/ESTANDARES.md](./docs/ESTANDARES.md)           | Reglas de calidad del proyecto                |
| [docs/ROADMAP.md](./docs/ROADMAP.md)                 | Plan de evolución a producto                  |
| [CHANGELOG.md](./CHANGELOG.md)                       | Cambios por hito (H0–H11)                     |
| [CONTRIBUTING.md](./CONTRIBUTING.md) | Ramas (`master`, `develop`, `feature/*`) y cómo publicar |

## Puesta en marcha

Requisitos: Node 22+ y npm.

```bash
npm install
cp .env.example .env     # en Windows: copy .env.example .env
npm run dev              # http://localhost:3000 (las migraciones se aplican solas)
npm run seed:demo        # opcional, con el servidor en marcha: datos de demostración
```

Sin `DATABASE_URL` se usa PGlite (Postgres embebido) en `.data/pglite`; con `DATABASE_URL=postgres://...`, Postgres
real con el mismo esquema. Tras cambiar `server/db/schema.ts`: `npm run db:generate`.

## Scripts

| Script                          | Acción                                                                                   |
| ------------------------------- | ---------------------------------------------------------------------------------------- |
| `dev` / `build` / `preview`     | Nuxt                                                                                     |
| `lint` / `format` / `typecheck` | Calidad                                                                                  |
| `test`                          | Vitest (278 tests unitarios y de servicios)                                              |
| `test:e2e`                      | Playwright, 128 tests en escritorio y móvil (requiere `npx playwright install chromium`) |
| `db:generate` / `db:migrate`    | Migraciones Drizzle                                                                      |
| `seed:demo`                     | Datos de demostración vía API                                                            |

## Autor

**Adrián Martínez Medina** · [Portfolio](https://adrimartinezmedina.github.io/react-portfolio-cv/) ·
[GitHub](https://github.com/AdriMartinezMedina) · Licencia [MIT](./LICENSE)
