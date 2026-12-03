# Especificación de producto

Requisitos de partida de Nuxt Calendar. El estado real de cada punto está en [FUNCIONALIDADES.md](./FUNCIONALIDADES.md), el plan en [ROADMAP.md](./ROADMAP.md) y las reglas de calidad en [ESTANDARES.md](./ESTANDARES.md).

## Proyecto

**Nuxt Calendar**: una webapp (PWA) de calendario personal y compartido, pensada para parejas, familias, grupos de amigos o uso individual. Es un "Google Calendar compartido", pero simplificado, más visual y con funciones propias.

## Objetivo de producto

Que 1 o más personas vean de un vistazo **cuándo coinciden libres, quién trabaja cuándo y qué planes hay**, sin la complejidad de un calendario corporativo.

## Stack previsto

- Nuxt 3/4 + Vue 3 (Composition API, `<script setup>`) + TypeScript estricto
- Nuxt UI + Tailwind CSS (modo claro/oscuro, mobile-first)
- Backend: Nitro server routes + Drizzle ORM. SQLite en local, esquema portable a Postgres.
- Auth: `nuxt-auth-utils` (email + contraseña y magic link; OAuth Google opcional)
- Validación: Zod. Estado: Pinia o composables.
- Fechas: `date-fns` / Temporal polyfill, con manejo correcto de zonas horarias
- PWA: `@vite-pwa/nuxt` (instalable, offline de lectura)
- Tests: Vitest (unitarios) + Playwright (e2e de los flujos críticos)
- i18n: `@nuxtjs/i18n` (es por defecto, en secundario)

## Funcionalidades

### MVP (Fase 1)

1. **Cuentas y calendarios compartidos**
   - Registro/login.
   - Un usuario puede crear varios "calendarios" (Pareja, Familia, Amigos, Personal) e invitar por enlace o email.
   - Roles: propietario, editor, solo lectura.
   - Cada miembro tiene un color propio.
2. **Vistas**: mes, semana, día y agenda (lista). Se puede alternar entre ver solo mis eventos, los de un miembro o todos superpuestos.
3. **Eventos**
   - CRUD con título, descripción, lugar, todo el día, inicio/fin, color y categoría.
   - Repetición (diaria, semanal, mensual, personalizada) con excepciones: editar "solo este" o "este y siguientes".
   - Respuestas de asistencia (voy / no voy / quizá).
   - Recordatorios.
4. **Turnos laborales** (diferenciador clave)
   - Define plantillas de turno (Mañana 06-14, Tarde 14-22, Noche 22-06, Libre, Vacaciones).
   - Patrones cíclicos (p. ej. 2M-2T-2N-4L) aplicables a un rango de fechas.
   - Edición rápida pintando días con una "brocha" de turno.
   - Los turnos que cruzan medianoche se pintan correctamente.
5. **Responsive y PWA**: uso cómodo en móvil, instalable.

### Fase 2: funciones originales

- **"¿Cuándo coincidimos?"**: calcula huecos libres comunes entre miembros, teniendo en cuenta turnos y eventos, y propone los mejores días/horas para un plan. Con un clic crea el evento.
- **Planes tentativos con votación**: el evento se propone con varias fechas candidatas y los miembros votan (tipo Doodle) hasta confirmar una.
- **Capa de turnos superpuesta**: franja de color discreta de fondo, independiente de los eventos, para ver quién trabaja de un vistazo.
- **Modo "Día compartido"**: resumen diario con quién hace qué, quién llega antes a casa y qué tareas tiene cada uno.
- **Cuenta atrás y hitos**: aniversarios, viajes y cumpleaños con contador y repetición anual.
- **Tareas/listas ligadas a eventos** (compra para la cena, equipaje del viaje).
- **Estado de disponibilidad rápido**: "ocupado/disponible/no molestar" por franja, sin revelar detalles (privacidad).
- **Eventos privados**: los demás ven solo "Ocupado/a" sin título.
- **Estadísticas ligeras**: tiempo libre en común al mes, noches/fines de semana de turno, etc.
- **Importar/exportar `.ics`** y suscripción de solo lectura a un feed iCal.
- **Notificaciones**: Web Push y/o email para invitaciones, cambios y recordatorios.
- **Registro de cambios** del calendario ("Ana movió la cena al sábado").

## Requisitos no funcionales

- Seguridad: autorización por calendario/rol en TODAS las rutas de servidor, validación con Zod, protección CSRF, hash de contraseñas (argon2/bcrypt), rate limiting en auth, sin secretos en el repo (usa `.env` y `.env.example`).
- Privacidad: los eventos privados no deben filtrarse nunca en la respuesta de la API, no solo ocultarse en la UI.
- Zonas horarias: guarda en UTC + zona del evento; prueba cambios de horario (DST) y turnos nocturnos.
- Rendimiento: carga de eventos por rango visible, con paginación y caché.
- Accesibilidad: navegación por teclado, contraste AA, etiquetas ARIA.
- Calidad: ESLint + Prettier, commits convencionales, estructura clara (`server/api`, `server/db`, `composables`, `components`, `pages`, `utils`).

## Modelo de datos inicial

users, calendars, calendar_members (role, color), events, event_recurrence (RRULE) y event_exceptions, event_attendees, shift_templates, shift_assignments, availability_blocks, poll_options y poll_votes, reminders, tasks, activity_log, invitations.

## Definición de "hecho"

Funciona en móvil y escritorio, pasa lint, typecheck, tests y build, respeta los permisos, no filtra datos privados y tiene un README con instrucciones de instalación, variables de entorno y scripts.
