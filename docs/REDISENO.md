# Rediseño de la interfaz

Análisis del estado actual y plan del rediseño completo de Nuxt Calendar en escritorio (1440 px), tablet (834 px) y
móvil (390 px), en modo claro y oscuro.

Las capturas de partida están en [`docs/screenshots/before/`](./screenshots/before/) y las del resultado en
[`docs/screenshots/after/`](./screenshots/after/). Las genera `node scripts/screenshots.mjs` (ver la cabecera del script).

## 1. Inventario

### Páginas

| Ruta                             | Archivo                                   | Layout    | Contenido principal                                  |
| -------------------------------- | ----------------------------------------- | --------- | ---------------------------------------------------- |
| `/`                              | `pages/index.vue`                         | `auth`    | Portada: titular y botones de registro/acceso        |
| `/login`                         | `pages/login.vue`                         | `auth`    | Formulario de acceso, aviso de demo, Google opcional |
| `/register`                      | `pages/register.vue`                      | `auth`    | Formulario de registro                               |
| `/join/[token]`                  | `pages/join/[token].vue`                  | `default` | Aceptar invitación                                   |
| `/calendars`                     | `pages/calendars/index.vue`               | `default` | Lista de calendarios y creación                      |
| `/calendars/[id]`                | `pages/calendars/[id]/index.vue`          | `default` | Calendario: vistas mes, semana, día y agenda         |
| `/calendars/[id]/shifts`         | `pages/calendars/[id]/shifts.vue`         | `default` | Turnos: brocha, patrón y plantillas                  |
| `/calendars/[id]/overlap`        | `pages/calendars/[id]/overlap.vue`        | `default` | Buscador de huecos comunes                           |
| `/calendars/[id]/availability`   | `pages/calendars/[id]/availability.vue`   | `default` | Disponibilidad propia y del grupo                    |
| `/calendars/[id]/polls`          | `pages/calendars/[id]/polls/index.vue`    | `default` | Lista de planes con votación                         |
| `/calendars/[id]/polls/[pollId]` | `pages/calendars/[id]/polls/[pollId].vue` | `default` | Detalle del plan, votos y matriz                     |
| `/calendars/[id]/activity`       | `pages/calendars/[id]/activity.vue`       | `default` | Historial de cambios                                 |
| `/calendars/[id]/settings`       | `pages/calendars/[id]/settings.vue`       | `default` | Miembros, invitaciones, datos y borrado              |

### Componentes

- **Estructura:** `layouts/default.vue`, `layouts/auth.vue`, `AppPageHeader`, `AppEmptyState`, `AppErrorState`,
  `AppOfflineBanner`, `AuthCard`.
- **Calendario:** `CalendarToolbar`, `CalendarMonthView`, `CalendarTimeGrid` (semana y día), `CalendarAgendaView`,
  `EventChip`, `CalendarCard`.
- **Modales:** `EventFormModal`, `EventDetailModal`, `EventScopeModal`, `ConfirmDialog`, `CalendarCreateModal`,
  `PollFormModal`, `ShiftTemplatesModal`, `ShiftPatternModal`.
- **Ajustes:** `CalendarForm`, `CalendarMembers`, `CalendarInvitations`.
- **Otros:** `ShiftMonthGrid`, `AvailabilityChip`.

## 2. Tokens actuales

No hay tema propio: `main.css` solo importa Tailwind y Nuxt UI, y no existe `app.config.ts`.

| Token           | Valor actual                                                             |
| --------------- | ------------------------------------------------------------------------ |
| Primario        | Verde por defecto de Nuxt UI (`green`, ≈ `#00c16a`)                      |
| Neutro          | `slate`                                                                  |
| Tipografía      | Pila _sans_ del sistema, sin fuente propia                               |
| Radio           | `--ui-radius` por defecto (0.25 rem)                                     |
| Sombras         | Ninguna; todo se separa con bordes de 1 px                               |
| Color PWA       | `#3b82f6` (azul) en `theme_color`: **no coincide** con el primario verde |
| Colores miembro | `MEMBER_COLORS` en `shared/constants.ts` (8 tonos saturados)             |

## 3. Problemas detectados

### Globales

1. **Identidad genérica.** Es el tema de fábrica de Nuxt UI: verde de la librería, sin fuente ni marca. El color de
   la PWA (azul) y el de la interfaz (verde) se contradicen.
2. **Sin navegación dentro del calendario.** Disponibilidad, planes, huecos comunes y actividad están escondidos en
   un desplegable «Más secciones». No hay pestañas ni indicador de sección activa, y cada subpágina solo tiene
   «Volver al calendario».
3. **Cabecera de página sobrecargada.** En el calendario, cuatro botones con texto (Nuevo evento, Turnos, Más
   secciones, Ajustes) ocupan dos filas en móvil y empujan la rejilla hasta la mitad de la pantalla.
4. **Todo es borde.** Tarjetas, listas, formularios y rejillas usan el mismo borde de 1 px sin elevación ni fondos
   distintos: cuesta distinguir jerarquías (contenedor ↔ tarjeta ↔ fila).
5. **Mayúsculas incorrectas.** `capitalize` de CSS convierte «diciembre de 2026» en «Diciembre De 2026».
6. **Objetivos táctiles pequeños en móvil.** Botones `size="sm"`/`xs` (≈ 28–32 px) en la barra del calendario, el
   selector de vista y los números de día (28 px): incumplen el mínimo de 44 px de los estándares.
7. **Estados de carga como texto.** Varias páginas muestran «Cargando…» en lugar de esqueletos.

### Escritorio (1440 px)

- Mucho espacio vacío en `/calendars` (una tarjeta pequeña en una rejilla de tres) y en la portada (tarjeta
  centrada sin contenido de producto).
- Vista mes: chips de turno de una letra con colores poco legibles; las cabeceras de día en minúscula («lun»).
- Detalle de plan: un botón primario sólido «Confirmar esta fecha» en **cada** opción; mucho ruido visual. Los
  recuentos de votos son texto de 12 px sin barra de progreso.
- Ajustes: tres tarjetas apiladas de ancho completo; formularios estrechos en un lienzo enorme.

### Tablet (834 px)

- Hereda el diseño móvil (botones en dos filas, barra en tres filas) pese a tener ancho suficiente.
- Semana: las bandas de turno de 6 px son difíciles de interpretar; los títulos de evento se truncan («Cena c…»).
- El detalle de plan muestra ya la matriz y las tarjetas a la vez: información duplicada.

### Móvil (390 px)

- Calendario: la rejilla empieza a ~800 px de altura (pantalla 1688 px a 2×); antes hay cabecera, cuatro botones,
  navegación y dos filas de filtros.
- Vista mes: puntos de evento + barras de turno sin leyenda; tocar un día cambia de vista en lugar de mostrar
  los eventos del día bajo la rejilla.
- Modales largos (nuevo evento, plan, plantillas): los botones de guardar quedan fuera de la pantalla, sin pie fijo.
- Sin barra de navegación inferior: cambiar de sección requiere volver atrás o abrir el desplegable.

### Modo oscuro

- Funciona, pero el verde saturado del primario sobre `slate-900` resulta estridente en botones grandes
  (p. ej. «Confirmar esta fecha» repetido).
- Las bandas de turno con alfa sobre fondo oscuro quedan apagadas y con poco contraste.

## 4. Restricciones que se mantienen

- **i18n es/en:** todo texto nuevo va en `i18n/locales/{es,en}.json`.
- **PWA:** manifiesto, iconos, caché y banner sin conexión. El `theme_color` se alinea con el nuevo primario.
- **Accesibilidad WCAG AA:** contraste, foco visible, etiquetas, `aria-pressed` en conmutadores.
- **Colores por miembro:** `MEMBER_COLORS` y los colores de plantilla siguen siendo la clave visual de cada persona
  y turno.
- **Nuxt UI + Tailwind**, sin CSS ad hoc salvo tokens en `main.css`.
- **Sin cambios** de lógica de negocio, API, base de datos ni rutas.
- Los `data-testid` y los nombres accesibles que usan los e2e se conservan.

## 5. Diseño: «Tinta y personas»

La interfaz es tinta sobre papel; el color es de las personas. Neutros cálidos (_stone_) y un primario negro tinta;
los colores saturados quedan reservados a miembros, plantillas de turno y eventos, que son lo que hay que leer de un
vistazo en un calendario compartido.

- **Design system:** [Nuxt Calendar](https://claude.ai/artifact/UxhPWCkQtcC3miC9c3dRpJ) (tokens claro/oscuro, tipografía,
  radios, sombras, patrones de calendario y reglas de accesibilidad).
- **Tipografía:** Bricolage Grotesque para títulos, Inter para el resto, números tabulares.
- **Estructura nueva:** barra superior común; dentro de un calendario, cabecera (migas, h1, acciones) y **pestañas de
  sección** (Calendario, Turnos, Coincidir, Disponibilidad, Planes, Actividad, Ajustes) en todos los tamaños. En móvil,
  «Nuevo evento» es un botón flotante y los modales son hojas a pantalla completa con pie fijo.

### Diseños por página

Cinco canvas de Claude Design (generados en paralelo con el mismo brief y el mismo design system):

| Página / pieza                             | Diseño (canvas)                                                                                       | Viewports        | Componentes afectados                                                                                                                                                                 |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/` portada                                | [Acceso y calendarios](https://claude.ai/artifact/UChpf4ujKWpmP6q4ehVn5Y) · Portada                   | 1440 · 834 · 390 | `pages/index.vue`, `layouts/public.vue` (nuevo), `LandingMonthPreview` (nuevo)                                                                                                        |
| `/login`, `/register`                      | [Acceso y calendarios](https://claude.ai/artifact/UChpf4ujKWpmP6q4ehVn5Y) · Login, Registro           | 1440 · 834 · 390 | `layouts/auth.vue` (dos paneles), `AuthCard`, `AuthWeekPreview` (nuevo)                                                                                                               |
| `/join/[token]`                            | [Acceso y calendarios](https://claude.ai/artifact/UChpf4ujKWpmP6q4ehVn5Y) · Unirse                    | 1440 · 834 · 390 | `pages/join/[token].vue`, `CalendarAvatar`, `RoleBadge` (nuevos)                                                                                                                      |
| `/calendars`                               | [Acceso y calendarios](https://claude.ai/artifact/UChpf4ujKWpmP6q4ehVn5Y) · Calendarios (+ vacío)     | 1440 · 834 · 390 | `CalendarCard`, `AppEmptyState`, `AppPageHeader`, `layouts/default.vue`                                                                                                               |
| `/calendars/[id]` mes, semana, día, agenda | [Vistas del calendario](https://claude.ai/artifact/Ng9dNjAx9ddHtKgEGYvsQa) (+ mes en oscuro)          | 1440 · 834 · 390 | `CalendarHeader`, `CalendarTabs` (nuevos), `CalendarToolbar`, `CalendarMonthView`, `CalendarTimeGrid`, `CalendarAgendaView`, `EventChip`, `ShiftPill` (nuevo), `MemberAvatar` (nuevo) |
| Detalle, formulario y borrado de evento    | [Eventos](https://claude.ai/artifact/URT22yLAoiaLzTFcDH1qgd)                                          | 1440 · 834 · 390 | `EventDetailModal`, `EventFormModal`, `EventScopeModal`, `utils/modal.ts` (nuevo)                                                                                                     |
| `/shifts` + plantillas + patrón            | [Turnos y coordinación](https://claude.ai/artifact/V8Lrhjkqx72xtTfVCFMTVP) · Turnos                   | 1440 · 834 · 390 | `pages/.../shifts.vue`, `ShiftMonthGrid`, `ShiftTemplatesModal`, `ShiftPatternModal`                                                                                                  |
| `/overlap`                                 | [Turnos y coordinación](https://claude.ai/artifact/V8Lrhjkqx72xtTfVCFMTVP) · Coincidir                | 1440 · 834 · 390 | `pages/.../overlap.vue`                                                                                                                                                               |
| `/availability`                            | [Turnos y coordinación](https://claude.ai/artifact/V8Lrhjkqx72xtTfVCFMTVP) · Disponibilidad           | 1440 · 834 · 390 | `pages/.../availability.vue`, `AvailabilityChip`                                                                                                                                      |
| `/polls`, `/polls/[pollId]`, nuevo plan    | [Planes, actividad y ajustes](https://claude.ai/artifact/4jDBVCMukUeHiHd17n5G1F) · Planes             | 1440 · 834 · 390 | `pages/.../polls/*.vue`, `PollFormModal`                                                                                                                                              |
| `/activity`                                | [Planes, actividad y ajustes](https://claude.ai/artifact/4jDBVCMukUeHiHd17n5G1F) · Actividad          | 1440 · 834 · 390 | `pages/.../activity.vue`                                                                                                                                                              |
| `/settings` + confirmación                 | [Planes, actividad y ajustes](https://claude.ai/artifact/4jDBVCMukUeHiHd17n5G1F) · Ajustes, Confirmar | 1440 · 834 · 390 | `pages/.../settings.vue`, `CalendarMembers`, `CalendarInvitations`, `CalendarForm`, `ConfirmDialog`                                                                                   |

### Revisión de coherencia

Los cinco canvas comparten barra superior, cabecera de calendario, pestañas, avatares, píldoras de turno, tokens y la
hoja de confirmación. Las diferencias encontradas eran de datos de ejemplo, no de estilo (la fase del ciclo de turnos de
Luis), y se resuelven en la implementación, que usa siempre los datos reales.

Propuestas de los diseños que **no** se implementan porque exigirían cambiar la API o la lógica (fuera del alcance de un
rediseño visual):

- Filtros por tipo en Actividad (la API no filtra por tipo).
- Editar un plan ya creado y el resumen de disponibilidad por día con minicalendario en la vista Día.
- Casilla «Sustituir los turnos que ya existan» del patrón y orden de resultados en Coincidir.
- Datos extra en la invitación (quién invita, número de miembros): la vista previa solo expone nombre, rol y caducidad.

## 6. Implementación

Rama `feature/rediseno-ui`, en este orden: tokens y tema (`app.config.ts`, `assets/css/main.css`, iconos de la PWA) →
componentes compartidos y layouts → todas las páginas → modales. Sin cambios de API, base de datos, rutas ni lógica de
negocio; los textos nuevos van en `i18n/locales/es.json` y `en.json`.

### Antes y después

Capturas de `node scripts/screenshots.mjs --webp` contra un servidor con los datos de demo (`npm run seed:demo`), en
escritorio (1440), tablet (834) y móvil (390), claro y oscuro: [`before/`](screenshots/before) y
[`after/`](screenshots/after) (`<página>-<viewport>-<esquema>.webp`).

| Página               | Escritorio                                                                                                                       | Móvil                                                                                                                          |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Portada              | [antes](screenshots/before/home-desktop-light.webp) · [después](screenshots/after/home-desktop-light.webp)                       | [antes](screenshots/before/home-mobile-light.webp) · [después](screenshots/after/home-mobile-light.webp)                       |
| Iniciar sesión       | [antes](screenshots/before/login-desktop-light.webp) · [después](screenshots/after/login-desktop-light.webp)                     | [antes](screenshots/before/login-mobile-light.webp) · [después](screenshots/after/login-mobile-light.webp)                     |
| Registro             | [antes](screenshots/before/register-desktop-light.webp) · [después](screenshots/after/register-desktop-light.webp)               | [antes](screenshots/before/register-mobile-light.webp) · [después](screenshots/after/register-mobile-light.webp)               |
| Unirse               | [antes](screenshots/before/join-desktop-light.webp) · [después](screenshots/after/join-desktop-light.webp)                       | [antes](screenshots/before/join-mobile-light.webp) · [después](screenshots/after/join-mobile-light.webp)                       |
| Mis calendarios      | [antes](screenshots/before/calendars-desktop-light.webp) · [después](screenshots/after/calendars-desktop-light.webp)             | [antes](screenshots/before/calendars-mobile-light.webp) · [después](screenshots/after/calendars-mobile-light.webp)             |
| Mes                  | [antes](screenshots/before/calendar-month-desktop-light.webp) · [después](screenshots/after/calendar-month-desktop-light.webp)   | [antes](screenshots/before/calendar-month-mobile-light.webp) · [después](screenshots/after/calendar-month-mobile-light.webp)   |
| Semana               | [antes](screenshots/before/calendar-week-desktop-light.webp) · [después](screenshots/after/calendar-week-desktop-light.webp)     | [antes](screenshots/before/calendar-week-mobile-light.webp) · [después](screenshots/after/calendar-week-mobile-light.webp)     |
| Día                  | [antes](screenshots/before/calendar-day-desktop-light.webp) · [después](screenshots/after/calendar-day-desktop-light.webp)       | [antes](screenshots/before/calendar-day-mobile-light.webp) · [después](screenshots/after/calendar-day-mobile-light.webp)       |
| Agenda               | [antes](screenshots/before/calendar-agenda-desktop-light.webp) · [después](screenshots/after/calendar-agenda-desktop-light.webp) | [antes](screenshots/before/calendar-agenda-mobile-light.webp) · [después](screenshots/after/calendar-agenda-mobile-light.webp) |
| Detalle de evento    | [antes](screenshots/before/event-detail-desktop-light.webp) · [después](screenshots/after/event-detail-desktop-light.webp)       | [antes](screenshots/before/event-detail-mobile-light.webp) · [después](screenshots/after/event-detail-mobile-light.webp)       |
| Formulario de evento | [antes](screenshots/before/event-form-desktop-light.webp) · [después](screenshots/after/event-form-desktop-light.webp)           | [antes](screenshots/before/event-form-mobile-light.webp) · [después](screenshots/after/event-form-mobile-light.webp)           |
| Turnos               | [antes](screenshots/before/shifts-desktop-light.webp) · [después](screenshots/after/shifts-desktop-light.webp)                   | [antes](screenshots/before/shifts-mobile-light.webp) · [después](screenshots/after/shifts-mobile-light.webp)                   |
| Plantillas de turno  | [antes](screenshots/before/shift-templates-desktop-light.webp) · [después](screenshots/after/shift-templates-desktop-light.webp) | [antes](screenshots/before/shift-templates-mobile-light.webp) · [después](screenshots/after/shift-templates-mobile-light.webp) |
| Coincidir            | [antes](screenshots/before/overlap-desktop-light.webp) · [después](screenshots/after/overlap-desktop-light.webp)                 | [antes](screenshots/before/overlap-mobile-light.webp) · [después](screenshots/after/overlap-mobile-light.webp)                 |
| Disponibilidad       | [antes](screenshots/before/availability-desktop-light.webp) · [después](screenshots/after/availability-desktop-light.webp)       | [antes](screenshots/before/availability-mobile-light.webp) · [después](screenshots/after/availability-mobile-light.webp)       |
| Planes               | [antes](screenshots/before/polls-desktop-light.webp) · [después](screenshots/after/polls-desktop-light.webp)                     | [antes](screenshots/before/polls-mobile-light.webp) · [después](screenshots/after/polls-mobile-light.webp)                     |
| Detalle de plan      | [antes](screenshots/before/poll-detail-desktop-light.webp) · [después](screenshots/after/poll-detail-desktop-light.webp)         | [antes](screenshots/before/poll-detail-mobile-light.webp) · [después](screenshots/after/poll-detail-mobile-light.webp)         |
| Nuevo plan           | [antes](screenshots/before/poll-form-desktop-light.webp) · [después](screenshots/after/poll-form-desktop-light.webp)             | [antes](screenshots/before/poll-form-mobile-light.webp) · [después](screenshots/after/poll-form-mobile-light.webp)             |
| Actividad            | [antes](screenshots/before/activity-desktop-light.webp) · [después](screenshots/after/activity-desktop-light.webp)               | [antes](screenshots/before/activity-mobile-light.webp) · [después](screenshots/after/activity-mobile-light.webp)               |
| Ajustes              | [antes](screenshots/before/settings-desktop-light.webp) · [después](screenshots/after/settings-desktop-light.webp)               | [antes](screenshots/before/settings-mobile-light.webp) · [después](screenshots/after/settings-mobile-light.webp)               |

### Verificación

- `npm run lint`: sin errores (queda un aviso previo de `vue/html-self-closing` en `overlap.vue`, que Prettier reescribe).
- `npm run typecheck`: sin errores.
- `npm test`: 23 ficheros, 280 pruebas (nueva: `capitalizeFirst`).
- `npm run test:e2e`: escritorio y Pixel 7, incluida la nueva auditoría `tests/e2e/a11y.spec.ts`.
- **Accesibilidad:** axe (`@axe-core/playwright`, WCAG 2.1 A/AA) en todas las páginas y en los modales de evento, en
  claro y oscuro: sin infracciones graves ni críticas.

Pruebas e2e ajustadas por cambio de selectores (comprueban lo mismo): navegación por pestañas en lugar del menú «Más
secciones», migas «Mis calendarios», el nombre del calendario en las migas de Ajustes (el h1 pasa a ser la sección), la
muestra de color del botón «Cambiar color» (el avatar ahora es un tinte del color) y texto exacto donde la zona de
peligro repetía palabras.

### Desviaciones respecto a los diseños

- **Colores de estado:** éxito, aviso y error usan el tono 700 en claro y 400 en oscuro (el brief pedía 600) para que el
  texto pequeño de insignias y botones llegue a 4,5:1.
- **Título del documento:** todas las páginas tenían `<title>` vacío; ahora es «Nuxt Calendar» (lo exigía axe).
- **Contraseña visible:** el botón para mostrar la contraseña de los diseños no se añade: su etiqueta coincidiría con la
  del campo («Contraseña») y rompería la asociación etiqueta-campo que usan lectores de pantalla y pruebas.
- **Filtros de Coincidir plegables en móvil:** se muestran abiertos; el formulario es corto y así no hay un paso más.
- **Paleta de brocha pegajosa:** solo desde tablet; en móvil ocuparía media pantalla.
- Lo que exigiría cambiar la API (ver la lista de la sección 5) queda fuera.
