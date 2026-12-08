# Nuxt Calendar

[![CI](https://github.com/AdriMartinezMedina/nuxt-calendar/actions/workflows/ci.yml/badge.svg)](https://github.com/AdriMartinezMedina/nuxt-calendar/actions/workflows/ci.yml)
![Nuxt 4](https://img.shields.io/badge/Nuxt-4-00DC82)
![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178C6)
![PWA](https://img.shields.io/badge/PWA-instalable-5A0FC8)

**Calendario compartido (PWA) para parejas, familias y amigos**, con turnos laborales. Muestra de un vistazo cuándo
coincidís libres, quién trabaja cuándo y qué planes hay: calendarios con roles, 4 vistas, recurrencia con excepciones,
turnos con patrones, eventos privados, disponibilidad, buscador de huecos comunes y planes con votación. Acceso con
email, Google o Apple, y temas y colores a elegir por cada usuario.

🌐 **Demo:** [nuxt-calendar-indol.vercel.app](https://nuxt-calendar-indol.vercel.app) · `ana@demo.dev` / `luis@demo.dev`,
contraseña `demo-calendar` (los datos se reinician periódicamente).

## Capturas

![Vista mes del calendario «Casa» con eventos y turnos de Ana y Luis](docs/screenshots/calendar-month-desktop.webp)

| Turnos con paleta de brocha | ¿Cuándo coincidimos? |
| --- | --- |
| ![Turnos del mes pintados con plantillas](docs/screenshots/shifts-desktop.webp) | ![Huecos libres comunes con su puntuación](docs/screenshots/overlap-desktop.webp) |
| **Plan con votación** | **Modo oscuro** |
| ![Opciones de fecha de un plan con votos](docs/screenshots/poll-detail-desktop.webp) | ![Vista mes en modo oscuro](docs/screenshots/calendar-month-desktop-dark.webp) |
| **Semana** | **Acceso** |
| ![Vista semana con carriles de turno](docs/screenshots/calendar-week-desktop.webp) | ![Inicio de sesión a dos paneles](docs/screenshots/login-desktop.webp) |
| **Temas y colores** | **Mi cuenta** |
| ![Vista mes con fondo rosa, acento fucsia y eventos coloreados por categoría](docs/screenshots/calendar-month-themed-desktop.webp) | ![Página Mi cuenta con el fondo rosa elegido entre los fondos tintados y el personalizado](docs/screenshots/account-desktop.webp) |

En el móvil:

| Mes | Agenda | Turnos | Disponibilidad |
| --- | --- | --- | --- |
| ![Mes en móvil con próximos eventos](docs/screenshots/calendar-month-mobile.webp) | ![Agenda en móvil](docs/screenshots/calendar-agenda-mobile.webp) | ![Turnos en móvil](docs/screenshots/shifts-mobile.webp) | ![Disponibilidad en móvil](docs/screenshots/availability-mobile.webp) |

Capturas de la demo con los datos de ejemplo. El diseño y el antes/después de cada página están en
[docs/REDISENO.md](docs/REDISENO.md).

## Documentación

| Documento                                            | Contenido                                     |
| ---------------------------------------------------- | --------------------------------------------- |
| [docs/FUNCIONALIDADES.md](./docs/FUNCIONALIDADES.md) | Todas las funcionalidades                     |
| [docs/TECNOLOGIAS.md](./docs/TECNOLOGIAS.md)         | Lenguajes, stack y herramientas               |
| [docs/ARQUITECTURA.md](./docs/ARQUITECTURA.md)       | Carpetas, capas, modelo de datos y decisiones |
| [docs/DESPLIEGUE.md](./docs/DESPLIEGUE.md)           | Vercel, Docker y variables de entorno         |
| [docs/ESPECIFICACION.md](./docs/ESPECIFICACION.md)   | Requisitos de producto de partida             |
| [docs/ESTANDARES.md](./docs/ESTANDARES.md)           | Reglas de calidad del proyecto                |
| [docs/ROADMAP.md](./docs/ROADMAP.md)                 | Estado y pendiente tras la 1.0                |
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
| `test`                          | Vitest (304 tests unitarios y de servicios)                                              |
| `test:e2e`                      | Playwright, 154 tests en escritorio y móvil (requiere `npx playwright install chromium`) |
| `db:generate` / `db:migrate`    | Migraciones Drizzle                                                                      |
| `seed:demo`                     | Datos de demostración vía API                                                            |

## Autor

**Adrián Martínez Medina** · [Portfolio](https://adrimartinezmedina.github.io/react-portfolio-cv/) ·
[GitHub](https://github.com/AdriMartinezMedina) · Licencia [MIT](./LICENSE)
