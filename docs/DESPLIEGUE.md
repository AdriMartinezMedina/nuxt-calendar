# Despliegue de Nuxt Calendar

## Vercel

La instancia de Vercel usa el **Container runtime** con [`Dockerfile.vercel`](../Dockerfile.vercel). Desde la 1.1.1
es la instancia de uso real: ya no carga datos de ejemplo ni se reinicia.

- Misma build que producción. Vercel reparte las peticiones entre **varias instancias** del contenedor, así que la
  BD es **Neon** (Postgres, integración del Marketplace de Vercel), compartida por todas. Sin `DATABASE_URL` cae a
  PGlite efímero en `/tmp` por instancia y los datos no se comparten entre ellas.
- Las migraciones se aplican al arrancar con un cerrojo (`pg_advisory_lock`) por la conexión directa
  (`DATABASE_URL_UNPOOLED`), para que dos instancias que arrancan a la vez no choquen. Las consultas van por el pooler
  (`DATABASE_URL`, host `-pooler`, sin sentencias preparadas con nombre).
- El contenedor se apaga cuando no hay tráfico, y la primera visita después espera a que arranque (arranque en frío).
  Por eso arranca directamente el servidor, sin pasos previos: hasta la 1.1.0 un script cargaba los datos de demo en
  cada arranque y retenía las visitas mientras tanto (unos 4 s más de espera).
- Los datos **no se borran nunca de forma automática**. El reinicio diario de la demo (workflow `demo-reset.yml` y
  `POST /api/demo/reset`) se eliminó en la 1.1.1. Para datos de ejemplo en local: `npm run seed:demo`.
- Variables del proyecto en Vercel: `PORT=3000`, `NUXT_APP_SECRET` (secreto aleatorio de 32+ caracteres, el mismo en
  todas las instancias porque sella la sesión) y las que crea la integración de Neon (`DATABASE_URL`,
  `DATABASE_URL_UNPOOLED`...).
- Cada push a `master` (al publicar una versión) despliega en producción. Las demás ramas no despliegan
  (`git.deploymentEnabled` en `vercel.json`): el plan Hobby permite 100 despliegues al día para toda la cuenta y el
  04/12/2026 las vistas previas lo agotaron. Para una vista previa puntual, `vercel` desde la CLI. Ver
  [CONTRIBUTING.md](../CONTRIBUTING.md).
- **Limpieza de imágenes** (`.github/workflows/vercel-image-cleanup.yml`): cada despliegue deja una imagen en el
  Vercel Container Registry y Vercel no borra las antiguas, que acaban llenando el espacio del plan. Tras cada push a
  `master` espera a que ese commit esté en producción y borra las imágenes más antiguas que la de producción (las más
  nuevas, de previews, se conservan). Corre también los lunes a las 05:00 UTC y a mano desde Actions. Necesita el
  secreto `VERCEL_TOKEN` (token de Vercel con acceso al equipo); sin él no hace nada.

## Producción

Con datos reales hace falta un Postgres persistente (Neon, Supabase, RDS...):

```bash
docker build -t nuxt-calendar .
docker run -p 3000:3000 \
  -e DATABASE_URL=postgres://usuario:clave@host/db \
  -e NUXT_APP_SECRET=<secreto-de-32+-caracteres> \
  nuxt-calendar
```

Sin `DATABASE_URL` el contenedor usa PGlite en el volumen `/data`. Las migraciones (`server/db/migrations`, copiadas en la
imagen) se aplican solas al arrancar; mientras tanto, la API retiene las peticiones (`server/middleware/db-ready.ts`).

### Variables de entorno

| Variable                                  | Descripción                                             |
| ----------------------------------------- | ------------------------------------------------------- |
| `DATABASE_URL`                            | Postgres real. Vacío = PGlite embebido                  |
| `DATABASE_URL_UNPOOLED`                   | Conexión directa para migraciones (si hay pooler)       |
| `PGLITE_DIR`                              | Carpeta de PGlite (por defecto `.data/pglite`)          |
| `NUXT_APP_SECRET`                         | Secreto de la sesión (obligatorio, 32+ caracteres)      |
| `NUXT_OAUTH_GOOGLE_CLIENT_ID` / `_SECRET` | Activan el inicio de sesión con Google                  |
| `NUXT_OAUTH_APPLE_CLIENT_ID` / `_TEAM_ID` / `_KEY_ID` / `_PRIVATE_KEY` / `_REDIRECT_URL` | Activan el inicio de sesión con Apple (ver abajo) |
| `NUXT_AUTH_RATE_LIMIT`                    | Intentos de login/registro por ventana (por defecto 10) |
| `NUXT_PUBLIC_DEMO`                        | `1` muestra credenciales de demo en `/login` (solo demos) |
| `NUXT_ADMIN_EMAILS`                       | Emails (separados por comas) con acceso a `/admin`      |

### Panel de administración

`/admin` muestra todos los usuarios, calendarios (con sus miembros) y eventos de la instancia. Solo lo ven los
administradores; a cualquier otro, la página y `/api/admin/*` le responden 404. Un usuario es administrador si:

- su email está en `NUXT_ADMIN_EMAILS` (así se da acceso al primero; no se le puede quitar desde el panel), o
- otro administrador le ha dado el rol desde el panel (columna `users.role`).

El rol se comprueba en la base de datos en cada petición, así que darlo o quitarlo tiene efecto sin volver a iniciar
sesión. Los eventos privados se muestran redactados («Ocupado/a») también en el panel.

### Iniciar sesión con Apple

Requiere una cuenta de Apple Developer de pago:

1. En *Certificates, Identifiers & Profiles* crea un **App ID** con *Sign in with Apple* y un **Services ID** (será `NUXT_OAUTH_APPLE_CLIENT_ID`).
2. En el Services ID configura el dominio y la URL de retorno `https://<dominio>/api/auth/apple`.
3. Crea una **Key** con *Sign in with Apple*, descarga el `.p8` y anota su Key ID (`NUXT_OAUTH_APPLE_KEY_ID`) y tu Team ID (`NUXT_OAUTH_APPLE_TEAM_ID`).
4. Copia el contenido del `.p8` en `NUXT_OAUTH_APPLE_PRIVATE_KEY`. Vale tal cual, con saltos de línea, o en una sola línea con `\n` en su lugar.
5. Define `NUXT_OAUTH_APPLE_REDIRECT_URL` con la **misma** URL de retorno del paso 2 (p. ej. `https://nuxt-calendar-indol.vercel.app/api/auth/apple`). Es obligatoria: al cambiar el código por el token, nuxt-auth-utils envía a Apple esta variable como `redirect_uri` y no la deduce de la petición; si falta o no coincide carácter a carácter con la registrada, Apple responde `invalid_grant` y el inicio de sesión falla al volver.

El botón «Continuar con Apple» solo aparece si `NUXT_OAUTH_APPLE_CLIENT_ID` está definida en el build: tras añadir las variables hay que volver a desplegar. Apple no funciona en `localhost`: pruébalo en un dominio con HTTPS.

### Lista previa

- [ ] HTTPS y `NUXT_APP_SECRET` único por entorno.
- [ ] Postgres con copias de seguridad.
- [ ] Una instancia o rate limit compartido (hoy vive en memoria).
- [ ] Sin `NUXT_PUBLIC_DEMO` ni datos de demo.
