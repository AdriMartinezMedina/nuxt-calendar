# Arquitectura de Nuxt Calendar

Aplicación **Nuxt 4 full-stack**: la interfaz (Vue con SSR) y la API (Nitro) viven en el mismo proyecto y comparten
tipos, esquemas Zod y lógica pura a través de `shared/`.

```
Navegador / PWA ──► páginas Vue (app/) ──► $fetch /api/... ──► handlers Nitro (server/api)
                                                                  │  validan (shared/schemas) y delegan
                                                                  ▼
                                                    servicios de dominio (server/services)
                                                                  │  Drizzle ORM
                                                                  ▼
                                               PGlite (local / demo) · PostgreSQL (producción)
```

## Estructura de carpetas

```
app/                     Cliente (Nuxt)
  pages/                 Rutas: /calendars, /calendars/[id]/{settings,shifts,availability,overlap,polls,activity}
  components/            Componentes reutilizables (vistas de calendario, modales de evento/turno/plan, estados)
  composables/           useApiError: traduce errores de la API a mensajes i18n
  layouts/               default (app con menú) y auth (login/registro)
  middleware/            auth / guest
  utils/                 Formato de fechas y errores de cliente
server/                  Backend (Nitro)
  api/                   Un archivo por ruta y método REST (index.get.ts, [eventId].patch.ts...)
  services/              Lógica de dominio y permisos: calendars, events, shifts, availability, polls...
  db/                    Esquema Drizzle, cliente (PGlite o Postgres), migraciones SQL y runner
  middleware/csrf.ts     Bloquea peticiones de escritura de otro origen
  plugins/migrate.ts     Aplica migraciones al arrancar
  utils/                 Guardas de auth, rate limit, hash de contraseñas, helpers HTTP
shared/                  Código común a cliente y servidor
  schemas/               Esquemas Zod con mensajes i18n (mismas reglas en formulario y API)
  utils/                 Lógica pura y testeada: recurrencia, zonas horarias, huecos libres, turnos, privacidad
  types/                 DTOs de la API
i18n/locales/            es.json, en.json
tests/unit/              Vitest: utilidades puras y servicios contra PGlite real
tests/e2e/               Playwright sobre la build de producción (escritorio y móvil)
scripts/                 Iconos PWA, limpieza de BD e2e, datos de demo y arranque de la demo
docs/                    Esta documentación
```

## Decisiones de diseño

- **Handlers finos → servicios.** Un handler solo obtiene la sesión, valida con el esquema de `shared/schemas` y llama
  al servicio. Los servicios comprueban la pertenencia y el rol (`requireMembership`) en cada operación.
- **Lógica pura en `shared/utils`.** Recurrencia, huecos comunes, turnos nocturnos o redacción de privados no
  dependen de la BD, así que se prueban con cientos de casos rápidos (incluido el cambio de hora).
- **Privacidad en el servidor.** `redactEvent`/`isHiddenFrom` se aplican en un único punto antes de responder: el
  título de un evento privado ajeno nunca sale en la API.
- **Mismo SQL en local y en producción.** PGlite es Postgres compilado a WASM: las migraciones de Drizzle valen para
  los dos y no hay diferencias de dialecto.
- **Fechas en UTC + zona del evento.** Se guarda el instante UTC y la zona IANA; la expansión de recurrencias y los
  turnos se calculan en la zona correspondiente.
- **Errores uniformes.** `httpError(status, code, message)` → `{ statusCode, data: { code } }`; el cliente traduce el
  `code` con i18n.
- **Ocurrencias virtuales.** Una serie recurrente es una fila; sus ocurrencias se generan al vuelo con id
  `<serieId>@<inicio ISO>` y las excepciones se guardan como filas enlazadas.
- **Sesión sellada en cookie** (`nuxt-auth-utils`): no hay tabla de sesiones; `NUXT_APP_SECRET` firma y cifra.

## Modelo de datos

`users`, `calendars`, `calendar_members` (rol y color), `invitations`, `events` (con recurrencia y excepciones),
`event_attendees`, `shift_templates`, `shift_assignments`, `availability_blocks`, `polls`, `poll_options`,
`poll_votes` y `activity_log`. Definido en `server/db/schema.ts`; migraciones en `server/db/migrations`.

## Tests

- **Unitarios** (`npm test`): 278 tests de utilidades y servicios contra una BD PGlite en memoria.
- **e2e** (`npm run test:e2e`): 128 tests sobre la build de producción en Chrome de escritorio y Pixel 7, incluidos
  responsive (320/768/1440 px), PWA, privacidad y API.
