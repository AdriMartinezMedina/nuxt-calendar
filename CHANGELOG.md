# Changelog

Registro de cambios por hito. Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/). Se actualiza al cerrar cada hito.

## [Sin publicar]

## [1.1.4] – 2026-12-09

#### Corregido

- Conexión con Postgres más robusta en Vercel: si la BD no responde, la petición falla a los 10 s en lugar de a los 30 (`connect_timeout`), y las conexiones sin uso se cierran a los 5 s (`idle_timeout`) para no reutilizar una conexión rota tras congelarse la función.

## [1.1.3] – 2026-12-09

#### Cambiado

- Servidor y base de datos en **Fráncfort** (`fra1`) en lugar de Washington (`iad1`): cada petición se ahorra el viaje de ida y vuelta a EE. UU. Nueva BD de Neon en `fra1` con los datos copiados de la anterior.

## [1.1.2] – 2026-12-09

#### Cambiado

- Vercel pasa del contenedor (Container runtime) al **despliegue nativo de Nuxt** con Fluid compute: los estáticos se sirven desde el CDN y el servidor es una función de Node, con arranques en frío más cortos. Las migraciones se aplican en el build (`buildCommand` de `vercel.json`) y no en cada arranque.

#### Eliminado

- `Dockerfile.vercel` y el workflow de limpieza de imágenes del Vercel Container Registry, que ya no se usa. El `Dockerfile` de producción fuera de Vercel no cambia.

## [1.1.1] – 2026-12-09

#### Cambiado

- La instancia de Vercel pasa a ser de **uso real**: el contenedor arranca directamente el servidor, sin cargar datos de demo ni retener las visitas mientras tanto. La primera carga tras un arranque en frío baja unos 4 s (de ~5,5 s a ~2 s medidos en el servidor). Ya no se muestran las credenciales de demo en `/login`.

#### Eliminado

- Reinicio diario de la demo: workflow `demo-reset.yml`, `POST /api/demo/reset`, `scripts/demo-start.mjs` y el middleware `demo-seeding`. Los datos ya no se borran de forma automática.

## [1.1.0] – 2026-12-08

#### Añadido

- **Panel de administración** en `/admin`, solo para administradores: resumen de la instancia, usuarios (rol, accesos, calendarios y eventos), calendarios con sus miembros y próximos eventos, y listado de eventos con búsqueda y filtros. Los administradores se definen con `NUXT_ADMIN_EMAILS` o desde el propio panel (nueva columna `users.role`, migración `0011_admin`). Los eventos privados siguen redactados también para el administrador.

## [1.0.5] – 2026-12-08

#### Documentación

- Capturas «Temas y colores» y «Mi cuenta» del README rehechas con fondo rosa y acento fucsia. `scripts/screenshots.mjs` acepta `--prefs` para fijar el tema de las capturas (se restaura al terminar).

#### Corregido

- El icono de «Personalizado» en el selector de fondo se encogía hasta casi no verse.

## [1.0.4] – 2026-12-08

#### Añadido

- Fondos tintados (Rosa, Lavanda, Menta, Cielo, Melocotón) y **fondo personalizado**: un selector de color tiñe el fondo, las tarjetas y los grises de la interfaz, en claro y en oscuro. Nuevo acento Fucsia. Contraste auditado con axe.

#### Corregido

- En escritorio, pulsar en cualquier parte de un día de la vista mensual abre su vista de día (antes solo el número).
- «Nuevo evento» en las vistas de día y semana propone el día que se está viendo, no hoy (salvo que hoy esté en el periodo visible de la semana o el mes).
- La caché del service worker ya no sirve datos antiguos de la API cuando la red tarda: con conexión siempre se piden datos frescos, y la caché solo se usa sin red. Podía hacer que un evento recién creado no apareciera en otras vistas hasta recargar.
- Contraste de las insignias de «Mi cuenta» con acentos y fondos no predeterminados.

## [1.0.3] – 2026-12-08

#### Documentación

- `docs/ROADMAP.md` revisado tras la 1.0.2: estado de cada tarea (hecho, parcial con lo que falta, pendiente), resumen priorizado de lo pendiente, nueva tarea C8 (activar Apple en producción) y lo que falta para el hito «beta pública». Cifras de tests del README actualizadas.

## [1.0.2] – 2026-12-08

#### Documentación

- Inicio de sesión con Apple: `NUXT_OAUTH_APPLE_REDIRECT_URL` es obligatoria (nuxt-auth-utils la envía como `redirect_uri` al pedir el token) y se añade a `DESPLIEGUE.md` y `.env.example`. Corregido el paso de la clave `.p8`, que se leía partido.

## [1.0.1] – 2026-12-08

#### Corregido

- Modo oscuro con el acento «Tinta»: el avatar del menú de usuario y la muestra de «Tinta» en «Mi cuenta» no se distinguían del fondo.

#### Documentación

- Capturas del README rehechas con el diseño de la 1.0 y dos nuevas: «Temas y colores» (acento turquesa, fondo frío, color por categoría) y «Mi cuenta». `scripts/screenshots.mjs` captura también `/account`.

## [1.0.0] – 2026-12-08

Primera versión estable: cuentas con email, Google o Apple; calendarios compartidos con roles e invitaciones; eventos,
turnos, disponibilidad, huecos comunes y planes con votación; PWA instalable; y temas y colores a elegir por cada
usuario.

### Cuenta, temas y colores

#### Añadido

- **Iniciar sesión con Apple** (`/api/auth/apple`, opcional con `NUXT_OAUTH_APPLE_*`). Apple vuelve por POST desde su dominio, así que esa ruta queda fuera del control de origen CSRF; la protege el `state` de nuxt-auth-utils. Enlaza con una cuenta existente solo si Apple ha verificado el email. Columna `users.apple_id`.
- **Página «Mi cuenta»** (`/account`, desde el menú de usuario):
  - Perfil: nombre, zona horaria e idioma.
  - Acceso: estado de email/contraseña, Google y Apple; cambiar la contraseña (pide la actual) o crearla en cuentas que solo usaban Google/Apple.
  - Tus datos: descarga en JSON de la cuenta, calendarios, eventos, asistencia y turnos (`GET /api/me/export`).
  - Borrar la cuenta con confirmación por email. Antes muestra qué pasará: los calendarios en los que es el único propietario pasan al miembro de mayor rol y antigüedad, y los que no tienen más miembros se borran. Sus eventos, planes e invitaciones se eliminan también en calendarios compartidos.
- **Temas elegibles**: modo claro/oscuro/sistema, 8 colores de acento (Tinta, Índigo, Violeta, Rosa, Ámbar, Esmeralda, Turquesa, Cielo) y 3 tonos de fondo (cálido, frío, neutro). Se guardan en la cuenta (`users.preferences`) y viajan en la sesión, así que el HTML llega ya con `data-accent`/`data-surface` y no hay parpadeo. Cada acento usa en claro el tono con contraste AA sobre texto blanco (axe con ámbar y rosa en `a11y.spec.ts`).
- **Colorear eventos por** color del evento, persona o categoría, desde la barra del calendario o la cuenta, con leyenda bajo la barra. Colores propios por categoría. Los eventos privados ajenos siguen en gris: el DTO añade `customColor` y `memberColor`, que también se redactan.
- Selector de color con paleta ampliada (12 tonos) y color libre en eventos y categorías.
- Preferencias de calendario: la semana empieza en lunes o domingo (mes, semana y turnos) y vista por defecto al abrir un calendario.
- Acceso rápido a «Mi cuenta» y a modo claro/oscuro en el menú de usuario; el avatar toma el color de acento.
- API: `GET/PATCH/DELETE /api/me`, `PUT /api/me/password`, `GET /api/me/deletion-plan`, `GET /api/me/export`.
- Tests: `account.service.test.ts` (perfil, preferencias concurrentes, contraseña, Apple, borrado con traspaso, exportación), `preferences.test.ts` y `account.spec.ts` (tema persistido y pintado en servidor, preferencias aplicadas al calendario, contraseña, borrado y exportación).

#### Cambiado

- Las preferencias se fusionan en la base de datos (`preferences || patch`) y el cliente encola los guardados: dos cambios seguidos no se pisan.
- Los errores de OAuth ya no mencionan solo a Google.

## [0.12.3] – 2026-12-06

#### Cambiado

- Vercel solo despliega `master`: `develop` y las demás ramas ya no crean vistas previas (`git.deploymentEnabled` en `vercel.json`), porque el plan Hobby permite 100 despliegues al día para toda la cuenta y el 04/12 se agotaron.
- Un workflow borra tras cada despliegue las imágenes antiguas del Vercel Container Registry, que llenaban los 10 GB del plan.
- Prompt para el rediseño de la interfaz en `docs/`.

## [0.12.2] – 2026-12-04

#### Corregido

- Barra del calendario en móvil y tablet: el interruptor «Turnos» quedaba desalineado respecto a su etiqueta.

#### Cambiado

- La 0.12.1 incluyó, sin anotarlo, objetivos táctiles de 44 px en móvil y tablet: los botones Mes·Semana·Día·Agenda pasan a 44 px, el número de día del mes tiene más área táctil y `responsive.spec.ts` comprueba los 44 px.
- Capturas «después» de las vistas del calendario rehechas con la build de producción.

## [0.12.1] – 2026-12-04

### Documentación

#### Añadido

- Sección «Capturas» en el README con imágenes del nuevo diseño tomadas de la demo (escritorio, modo oscuro y móvil), en `docs/screenshots/`.

## [0.12.0] – 2026-12-04

### Rediseño de la interfaz: «Tinta y personas»

#### Cambiado

- Nuevo design system: neutros cálidos (stone) y un primario negro tinta; el color queda reservado a miembros, turnos y eventos. Bricolage Grotesque para títulos e Inter para el resto. Tokens claro/oscuro en `main.css` y `app.config.ts` e iconos de la PWA en tinta.
- Estructura: barra superior común. Dentro de un calendario hay cabecera con migas y pestañas de sección (Calendario, Turnos, Coincidir, Disponibilidad, Planes, Actividad, Ajustes) en todos los tamaños, en lugar del menú «Más secciones». En móvil, «Nuevo evento» es un botón flotante.
- Portada nueva, acceso y registro a dos paneles, lista de calendarios en tarjetas e invitación con permisos.
- Vistas del calendario:
  - píldoras de turno con el color del miembro;
  - barra de herramientas en una fila en escritorio;
  - lista de «Próximos eventos» bajo el mes en móvil;
  - agenda con bloque de fecha.
- Páginas de sección:
  - Turnos: paleta de brocha que hace de leyenda.
  - Coincidir: dos columnas con tarjetas de hueco.
  - Disponibilidad: tarjetas de estado.
  - Planes: barra de votos y voto segmentado.
  - Actividad: línea de tiempo agrupada (Hoy, Ayer…).
  - Ajustes: dos columnas con zona de peligro.
- Modales: en móvil, hojas a pantalla completa con pie fijo; las confirmaciones, hoja inferior. Formulario de evento por secciones y detalle con filas de iconos.
- Colores de estado (éxito, aviso, error) un tono más oscuros en claro para un contraste AA.

#### Añadido

- `docs/REDISENO.md` (análisis, diseños, desviaciones) y `scripts/screenshots.mjs`, que captura todas las páginas en escritorio, tablet y móvil, en claro y oscuro (`docs/screenshots/before` y `after`).
- Auditoría de accesibilidad `tests/e2e/a11y.spec.ts` con axe (WCAG 2.1 AA, claro y oscuro): sin infracciones graves ni críticas.
- Título del documento («Nuxt Calendar») en todas las páginas.

## [0.11.0] – 2026-12-03

### Repositorio y despliegue

#### Añadido

- Git Flow: ramas `master` (producción) y `develop` (integración) protegidas, `feature/*` por pull request y guía en `CONTRIBUTING.md`.
- Repositorio en GitHub con CI (lint, typecheck, tests unitarios y build) y demo pública en Vercel (`Dockerfile.vercel`, PGlite efímero y datos de demostración con `npm run seed:demo`).
- Aviso de demo en `/login` (`NUXT_PUBLIC_DEMO=1`) con las credenciales de prueba (i18n es/en).
- Documentación en `docs/`: funcionalidades, tecnologías, arquitectura, despliegue, especificación, estándares y roadmap.

#### Corregido

- e2e de votaciones: buscaba el evento confirmado en junio de 2030, pero las opciones del formulario parten de hoy; ahora compara con la opción confirmada.

### H11 – Planes con votación (Fase 2)

#### Añadido

- Tablas `polls`, `poll_options` y `poll_votes` (migración `0009`) y servicio `server/services/polls.ts`.
- Un editor propone un plan con 2–10 fechas candidatas (y cierre opcional); cualquier miembro vota sí / quizá / no.
- Se marca la mejor opción y quién falta por votar. El autor o el propietario confirma una fecha: se crea el evento con los asistentes según su voto (reserva atómica contra confirmaciones dobles), y el plan queda cerrado a votos. También se puede cancelar o borrar.
- API `/api/calendars/:id/polls` (listar, crear, detalle, editar, borrar, votar y confirmar) y páginas `/calendars/[id]/polls` y `/polls/[pollId]`.
- Tests: `polls.test.ts` y `polls-service.test.ts` (unitarios) y `polls.spec.ts` (5 e2e × 2 proyectos). 278 unitarios y 128 e2e.

### H10 – ¿Cuándo coincidimos? (Fase 2)

#### Añadido

- Util puro `shared/utils/free-slots.ts` (`findFreeSlots`): huecos comunes ≥ duración dentro de una ventana horaria diaria (08:00–22:00 por defecto), máx. 31 días y 30 min–12 h. Ocupado = eventos con asistencia ≠ `not_going` (también privados ajenos, solo su horario), turnos con horario (con continuación nocturna), turnos de día completo y bloques `busy`/`dnd`; `available` no anula nada. Zona horaria de consulta con DST (tests 29/3 y 25/10).
- Puntuación 0–100 (documentada en el util): base 40, fin de semana +20, tarde (17–22 h) +15 / mediodía +10 / mañana +5, cercanía hasta +15 en 14 días, holgura hasta +10. Orden por puntuación y luego fecha; por defecto 10 mejores.
- `shift_templates.blocks_time` (migración `0008`, por defecto `true`): `false` en "Libre" de `DEFAULT_SHIFT_TEMPLATES`; interruptor en `ShiftTemplatesModal` (solo plantillas de día completo). Vacaciones bloquea.
- Servicio `server/services/free-slots.ts` + `GET /api/calendars/:id/free-slots?from=&to=&duration=&members=&windowStart=&windowEnd=&limit=&tz=` (viewer+; 401/404/422 `invalid_free_slots`; miembro desconocido 404). Solo devuelve huecos, nunca títulos ni contenido. `listBusyEvents` en `events.ts`.
- UI `/calendars/[id]/overlap` ("¿Cuándo coincidimos?"): selección de miembros, rango, duración y ventana; lista con fecha, hora, duración y barra de puntuación; "Crear evento" (editor+) abre `EventFormModal` con inicio y fin precargados (`initialEnd` nuevo). Estados de carga, vacío y error. Botón `calendar-overlap`.
- Tests: `free-slots.test.ts` (44), `free-slots-service.test.ts` (24) y `blocksTime` en `shifts.test.ts`; `overlap.spec.ts` (4 e2e × 2 proyectos) y la página en `responsive.spec.ts`. 253 unitarios y 118 e2e. `AppPageHeader` apila las acciones hasta `lg` (a 768 px la cabecera con 6 botones aplastaba el título).

#### Decisiones

- Los horarios de turno se interpretan en la zona de la consulta. Una plantilla con horario siempre bloquea; una de día completo bloquea salvo `blocksTime=false`.
- No se puede detectar por nombre una plantilla "Libre" ya existente: queda bloqueando (default `true`) hasta desmarcarla en el modal.

### H9 – Disponibilidad rápida (Fase 2)

#### Añadido

- Tabla `availability_blocks` (migración `0007`, índice calendario + usuario + inicio) y servicio `server/services/availability.ts`: `listAvailability` (todos los miembros; la nota ajena nunca sale del servidor), `setAvailability`, `deleteAvailability` (solo el autor) y `currentStatuses` (estado "ahora" por miembro para otras features).
- API: `GET /api/calendars/:id/availability?from=&to=` (ISO, máx. 100 días), `POST` (201) y `DELETE /:blockId`; 401/403 (borrar franja ajena)/404/422 (`invalid_range`, `availability_limit`, validación). Cualquier miembro, también un lector, gestiona solo lo suyo.
- Util puro `shared/utils/availability.ts`: `resolveStatus` (prioridad dnd > busy > available; inicio incluido, fin excluido; sin bloques = disponible), `planOverlap` y `quickBlock`. Schema zod `shared/schemas/availability.ts` (fin > inicio, ≤ 31 días, nota ≤ 80).
- UI: página `/calendars/[id]/availability` ("Disponibilidad"): chips de estado por miembro sin detalles, acciones rápidas (Ocupado 1 h / 3 h / hasta mañana, No molestar hoy, Disponible), franja personalizada con nota propia, mis franjas con borrado (ConfirmDialog) y franjas de los demás solo como estado + horario. Botón `calendar-availability` en la cabecera. Componente `AvailabilityChip`.
- Registro de actividad (H8): `availability.created/deleted` con estado y horario, nunca la nota.
- Tests: `availability.test.ts` (12) y `availability-service.test.ts` (10) unitarios, `availability.spec.ts` (3 e2e × 2 proyectos) y la página en `responsive.spec.ts` (320/768/1440). 183 unitarios y 110 e2e.

#### Decisiones

- Solapes: el bloque nuevo siempre prevalece sobre los del mismo usuario; los cubiertos se eliminan, los parciales se recortan y el que lo contiene se parte en dos (el trozo derecho conserva estado y nota). Todo en una transacción.
- Máx. 200 bloques activos (`endsAt` > ahora) por usuario y calendario, contando el resultado tras el reemplazo.
- "Ocupado hasta mañana" termina a las 08:00 del día siguiente y "hoy" a medianoche, en hora local del navegador.
- No se añade el indicador junto a `CalendarMembers` (opcional) para no ampliar su contrato; el estado actual está en la página de disponibilidad.

### H8 – Registro de cambios del calendario (Fase 2)

#### Añadido

- Tabla `activity_log` (migración `0006`, índice calendario + fecha) y servicio `server/services/activity.ts` con `logActivity` (acepta db o transacción; metadata filtrada por lista blanca, sin emails ni tokens) y `listActivity` (cursor opaco, límite 1–50, cualquier miembro puede leer).
- Instrumentación: evento creado/editado/movido (con `from`/`to`)/eliminado, asistencia respondida, plantillas de turno creadas/editadas/borradas, asignaciones en lote (una sola entrada con recuento y miembro, dentro de su transacción), miembro que se une, cambio de rol, expulsado o que sale, y calendario editado.
- `GET /api/calendars/:id/activity?limit=&before=` → `{data: ActivityDTO[], nextCursor}`; 401/404/422 (`invalid_cursor`).
- Privacidad: las entradas de eventos privados ajenos salen sin título ni autor (`masked: true`, `actor: null`); el creador ve su título. Reutiliza `isHiddenFrom` de H7.
- UI: página `/calendars/[id]/activity` ("Actividad") agrupada por día, frases i18n es/en con parámetros y plural, "Cargar más", estados vacío, carga y error; botón `calendar-activity` en la cabecera del calendario.
- Tests: `activity.service.test.ts` (9 unitarios) y `activity.spec.ts` (4 e2e × 2 proyectos) más la página en `responsive.spec.ts` (320/768/1440). 161 unitarios y 104 e2e.

#### Decisiones

- El registro se escribe tras la operación principal (misma petición); solo las asignaciones en lote van en la misma transacción, porque el resto de servicios no usan transacciones.
- Se registra el título del evento al crear/editar/borrar; el enmascarado se aplica al listar (el creador sigue viendo el suyo). El color de miembro, la creación del calendario y las invitaciones no se registran.
- Las fechas de las frases "movió" se formatean en el navegador (zona horaria local).

### H7 – Eventos privados (Fase 2)

#### Añadido

- Campo `private` en eventos (migración `0005`, zod, `EventDTO.private` y `EventDTO.masked`). Solo el creador ve el detalle; el resto, incluidos propietarios, recibe un DTO redactado con el horario y `masked: true` (`title` vacío, sin descripción, lugar, categoría, creador, asistentes ni recurrencia, color neutro). La UI muestra "Ocupado/a" (`events.busy`).
- Redacción en un único punto del servidor: `redactEvent`/`isHiddenFrom` en `shared/utils/event-privacy.ts`, aplicada a listado, detalle, ocurrencias y excepciones; reutilizable por futuras features.
- Editar, borrar o responder asistencia a un privado ajeno devuelve 403 `event_private`.
- Series: la privacidad se aplica a todas sus ocurrencias y excepciones; `single` y las excepciones heredan el flag, `following`/`all` lo conservan o lo cambian (solo el creador).
- UI: interruptor "Privado" en el formulario, candado en chips/agenda/detalle y detalle reducido a "Ocupado/a" y horario sin botones.
- Tests: `events-privacy.test.ts` (11 unitarios) y `private-events.spec.ts` (2 e2e × 2 proyectos). 152 unitarios y 96 e2e.

#### Decisiones

- Al filtrar por otro miembro se omiten sus eventos privados, para no revelar quién creó cada bloque "Ocupado/a".
- Un editor que modifica un evento ajeno no puede cambiar su privacidad (se conserva).

### H6 – Capa de turnos superpuesta (Fase 2)

#### Añadido

- Las vistas mes, semana y día muestran los turnos de los miembros sin mezclarlos con los eventos: franjas con el color del turno y el color de la persona (mes), franjas horarias laterales por persona (semana/día) y etiquetas para turnos de día completo (Libre, Vacaciones).
- Los turnos nocturnos se continúan al día siguiente hasta su hora de fin.
- Interruptor "Mostrar turnos" en la barra de herramientas; respeta el filtro por miembro. Sin cambios de API: usa los endpoints de H4 (lectura permitida a todos los roles).
- `shared/utils/shift-overlay.ts` con tests unitarios y e2e (mes, semana, continuación, ocultar). 141 unitarios y 92 e2e.

### H5 – PWA

#### Añadido

- App instalable con `@vite-pwa/nuxt`: manifiesto (standalone, inicio en `/calendars`), iconos 192/512/maskable y apple-touch-icon (`scripts/generate-icons.mjs`), favicon SVG y `theme-color`.
- Service worker con precaché de assets y lectura sin conexión (`NetworkFirst` para `GET /api/*` y páginas; excluye `/api/auth`).
- Aviso "sin conexión" en el layout y opción "Instalar aplicación" en el menú de usuario cuando el navegador lo permite.
- Al cerrar sesión se vacían las cachés del service worker (datos privados).
- Tests: `pwa.spec.ts` (manifiesto, service worker, aviso offline). 88 e2e y 136 unitarios.

#### Corregido

- Tests estabilizados: 6 workers en Playwright, timeouts de Vitest a 30 s y espera de hidratación en el test de invitación.

### H4 – Turnos laborales

#### Añadido

- Plantillas de turno por calendario (nombre, código, color, horario opcional) con atajo "Crear plantillas habituales" (Mañana, Tarde, Noche, Libre, Vacaciones); migración `0004`.
- Asignación de un turno por persona y día, con pincel (clic para pintar, goma para borrar) y rejilla mensual en `/calendars/[id]/shifts`.
- Patrones cíclicos (p. ej. `2M-2T-2N-4L`) aplicables a un rango de fechas (máx. 400 días).
- Los turnos nocturnos que cruzan la medianoche se muestran también como continuación al día siguiente.
- API: `shift-templates` (CRUD) y `shifts` (GET por rango, PUT en lote); editores gestionan, lectores solo consultan.
- Tests: 136 unitarios y 79+ e2e (incluye responsive a 320/768/1440px).

### H3 – Recurrencia

#### Añadido

- Eventos repetidos (diaria, semanal con días elegidos, mensual, anual) con intervalo y fin por fecha o número de repeticiones.
- Excepciones: editar o eliminar "solo este", "este y los siguientes" o "todos" (`?scope=single|following|all`).
- Ocurrencias virtuales con id `<serieId>@<inicio ISO>`; las excepciones se guardan como filas con `seriesId`/`originalStart`/`cancelled`.
- Expansión con `rrule` respetando el horario de verano (`shared/utils/recurrence.ts`); migración `0003`.
- UI: sección de repetición en el formulario, selector de alcance al editar, diálogo de alcance al eliminar y resumen en el detalle.
- Tests: 115 unitarios y 74 e2e (desktop y móvil), incl. validaciones de la API.

#### Limitaciones conocidas

- La asistencia (RSVP) es por serie, no por ocurrencia.
- Editar "todos" cambiando hora o regla descarta las excepciones previas.
- La repetición mensual es por día del mes (los meses sin ese día se omiten).

### H2 – Eventos y vistas

#### Añadido

- Eventos con título, descripción, lugar, categoría, color, zona horaria y modo "todo el día".
- Vistas de calendario: mes, semana, día y agenda (30 días), navegación por periodos y estado en la URL (`view`, `date`, `member`).
- Filtro por miembro y confirmación de asistencia (voy / no voy / quizá), también para lectores.
- Permisos: editor o superior crea, edita y elimina; lectores solo ven y responden.
- API `/api/calendars/:id/events` (listado por rango, CRUD y asistencia) con migración `0002`.
- Lógica compartida de tiempos y vistas (`shared/utils/event-time.ts`, `calendar-view.ts`).
- Tests: 87 unitarios y 70 e2e (desktop y móvil), incl. API de eventos y desbordamiento horizontal de las 4 vistas a 320/768/1440px.

#### Cambiado

- `/calendars/:id` pasa a ser la vista del calendario; miembros, invitaciones y ajustes se mueven a `/calendars/:id/settings`.
- Los e2e usan un timeout de `expect` de 10 s (el hash de contraseñas en paralelo es lento).

### H1 – Autenticación y calendarios compartidos

#### Añadido

- Registro e inicio de sesión con email y contraseña (scrypt, limitación de intentos, igualación de tiempos).
- Inicio de sesión con Google (opcional, solo si hay credenciales).
- Calendarios con roles (propietario, editor, lector), miembros y color propio por miembro.
- Invitaciones por enlace (caducan a los 7 días), con restricción opcional por email.
- Protección CSRF por comprobación de origen en `/api/`.
- Migración automática de la BD al arrancar (PGlite embebido o Postgres vía `DATABASE_URL`).
- i18n es/en con cambio de idioma desde el menú de usuario.
- Tests: 52 unitarios (Vitest) y 52 e2e (Playwright, desktop y móvil, incluye comprobación de desbordamiento horizontal).

#### Cambiado

- Los e2e prueban la build de producción en el puerto 3100.
- Variable de sesión: `NUXT_SESSION_PASSWORD` → `NUXT_APP_SECRET`.

#### Corregido

- `app.vue` ahora usa `<NuxtLayout>`.
- Email opcional vacío en invitaciones ya no se valida como email inválido.
- Rutas relativas y tipos `h3` en handlers del servidor.

### H0 – Scaffolding

- Nuxt 4, Nuxt UI, Drizzle + PGlite, i18n, Vitest, Playwright, ESLint, Prettier.
- Especificación (`docs/ESPECIFICACION.md`) y reglas obligatorias (`docs/ESTANDARES.md`).
