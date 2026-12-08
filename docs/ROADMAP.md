# Roadmap – De MVP a producto profesional

Plan de mejoras para convertir Nuxt Calendar en una webapp lista para usuarios reales, en **utilidad**, **diseño** y **funcionalidad**. Parte del estado actual (H0–H11 cerrados) y respeta la [especificación](./ESPECIFICACION.md) y los [estándares](./ESTANDARES.md): cada elemento se cierra con tests unitarios y e2e, lint, typecheck y build en verde, y su entrada en [CHANGELOG.md](../CHANGELOG.md).

> Última revisión: 2026-11-28

---

## 1. Punto de partida

### Lo que ya está y es sólido

- **Dominio completo del MVP**: auth (email + Google), calendarios con roles e invitaciones, eventos con 4 vistas, recurrencia con excepciones y DST, asistencia, turnos con patrones y pincel, PWA de lectura offline.
- **Funciones diferenciales de Fase 2**: capa de turnos, eventos privados redactados en servidor, registro de actividad, disponibilidad, "¿Cuándo coincidimos?" y (en curso) planes con votación.
- **Base técnica cuidada**: lógica pura en `shared/utils` con ~250 tests unitarios, ~120 e2e en desktop y móvil, validación Zod compartida, CSRF, rate limit en auth, i18n es/en.

### Lo que separa el proyecto de una web profesional

| Área        | Hueco detectado                                                                                                                                                              |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Estabilidad | ~~H11 sin cerrar, sin git ni CI~~ (resuelto: ver A1–A3). Queda: e2e en CI y hooks locales.                                                                                   |
| Diseño      | Tema por defecto de Nuxt UI, sin tokens propios (`app.config.ts` no existe, `main.css` solo importa). Portada de una tarjeta. La cabecera del calendario acumula 6+ botones. |
| Interacción | Sin arrastrar y soltar, sin crear arrastrando en la rejilla, sin atajos de teclado, sin búsqueda, sin deshacer.                                                              |
| Utilidad    | Faltan recordatorios, notificaciones, `.ics`, tareas, hitos/cuenta atrás, festivos, estadísticas y resumen del día (todos previstos en la especificación).                   |
| Cuenta      | Sin perfil, recuperación de contraseña, magic link, preferencias (zona, inicio de semana, tema) ni borrado/exportación de datos.                                             |
| Producción  | Sin despliegue, email transaccional, cabeceras de seguridad, observabilidad, backups ni páginas legales. Rate limit en memoria (no escala a varias instancias).              |

### Referencias del mercado

- **TimeTree** (≈60 M usuarios): calendarios por grupo, comentarios/chat dentro del evento, memos, vista personal "My Time" que agrega todos los calendarios (rediseño 2026), sincronización con el calendario del dispositivo.
- **Howbout / Cupla**: superposición de disponibilidad y vista "todos mis calendarios juntos"; foco en parejas y amigos.
- **Supershift / MyShiftPlanner / Shifter**: biblioteca de patrones estándar (4×4, DuPont, Continental), intercambio de turnos, avisos la noche antes, contador de horas y exportación al calendario.
- **Cozi / FamilyWall**: listas (compra, tareas), planificación de comidas y recordatorios compartidos.

**Conclusión**: nuestra combinación _turnos + huecos comunes + votación + privacidad_ no la tiene ningún competidor junta. El roadmap prioriza pulir esa propuesta y cubrir lo básico que el usuario da por hecho (recordatorios, sync, arrastrar eventos, buena portada).

---

## 2. Principios del roadmap

1. **Primero estabilidad, luego superficie.** No se abre una fase nueva con tests en rojo.
2. **Lo que el usuario da por hecho antes que lo original.** Recordatorios y sync calendario antes que estadísticas.
3. **Una sola forma de hacer cada cosa** (ESTANDARES §4): el sistema de diseño se define antes de rediseñar pantallas.
4. **Privacidad por defecto**: toda función nueva (notificaciones, `.ics`, estadísticas) reutiliza `redactEvent`/`isHiddenFrom` y se prueba contra fugas.

Esfuerzo orientativo: **S** ≤ 1 día · **M** 2–4 días · **L** 1–2 semanas.

---

## 3. Fases

### Fase A – Estabilización y bases de ingeniería (bloqueante)

| ID           | Tarea                                                                                                                                                                                      | Esf. | Criterio de aceptación                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- | --------------------------------------------------------------------------------------------------------------- |
| ~~A1~~ ✅    | Cerrar **H11 – Planes con votación**: corregir el e2e "A propone, B vota, A confirma" (el evento confirmado no aparece) y el timeout de disponibilidad.                                    | M    | `npm run test:e2e` en verde en desktop y móvil; entrada H11 en CHANGELOG; título "H9 – Disponibilidad" añadido. |
| ~~A2~~ ✅    | `git init`, primer commit, convención de commits y ramas; `.gitignore` revisado.                                                                                                           | S    | Historial con commits convencionales; `.env` fuera del repo.                                                    |
| A3 (parcial) | **CI** (GitHub Actions): lint, typecheck, unit y build ya están; falta e2e (chromium) en cada PR, con caché de Playwright y artefactos de traza en fallo.                                  | M    | Pipeline obligatorio para fusionar.                                                                             |
| A4           | Hooks locales (lint-staged + commitlint) y `npm run check` que agrupe todo.                                                                                                                | S    | Commit rechazado si falla lint o el formato del mensaje.                                                        |
| A5           | Auditoría de accesibilidad automática con `@axe-core/playwright` en todas las páginas.                                                                                                     | M    | 0 violaciones serias/críticas; test incluido en `responsive.spec.ts` o nuevo `a11y.spec.ts`.                    |
| A6           | Saldar limitaciones conocidas de H3: RSVP por ocurrencia, repetición mensual por "n-ésimo día de la semana" (p. ej. 2º martes) y conservar excepciones al editar "todos" sin cambiar hora. | M    | Tests de recurrencia nuevos; documentado en CHANGELOG.                                                          |

### Fase B – Sistema de diseño y experiencia de uso

Objetivo: que la app se perciba como un producto propio, no como una plantilla, y que el calendario sea rápido de usar con dedo y con teclado.

| ID  | Tarea                                                                                                                                                                                                                                                                     | Esf. | Criterio de aceptación                                                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ---------------------------------------------------------------------------------------------------- |
| B1  | **Identidad y tokens**: `app/app.config.ts` con colores `primary`/`neutral` propios, tipografía (p. ej. Inter/Geist vía `@nuxt/fonts`), radios, sombras y escala de espaciado en `main.css` (`@theme`). Paleta de colores de miembro accesible (AA sobre claro y oscuro). | M    | Ningún color suelto en componentes; contraste AA verificado por axe.                                 |
| B2  | **Logo e iconografía**: logotipo SVG, iconos PWA regenerados (`scripts/generate-icons.mjs`), splash screens iOS, favicon adaptativo.                                                                                                                                      | S    | Manifiesto y Lighthouse PWA sin avisos.                                                              |
| B3  | **Navegación nueva**: barra lateral en escritorio (calendarios, mini-mes, filtros de miembro, accesos a Turnos/Disponibilidad/Coincidir/Votaciones/Actividad) y **tab bar inferior** en móvil. Sustituye a la fila de botones de la cabecera del calendario.              | L    | Ninguna página con más de 3 acciones visibles en cabecera; e2e de navegación en 320/768/1440.        |
| ~~B4~~ ✅ | **Selector de tema** claro/oscuro/sistema (`useColorMode`) en el menú de usuario.                                                                                                                                                                                         | S    | Preferencia persistida; capturas e2e en ambos modos.                                                 |
| B5  | **Interacción directa en el calendario**: crear evento arrastrando en la rejilla semana/día, mover y redimensionar con arrastre (pointer events, con alternativa por teclado), clic en día del mes = creación rápida. Diálogo de alcance para series.                     | L    | Funciona con ratón, táctil y teclado; e2e de mover/redimensionar; actividad "movió" registrada.      |
| B6  | **Creación rápida** de evento (popover con título + hora) y formulario completo como paso opcional.                                                                                                                                                                       | M    | Crear un evento en ≤ 2 interacciones.                                                                |
| B7  | **Atajos de teclado** (`defineShortcuts` de Nuxt UI): `T` hoy, `←/→` periodo, `M/S/D/A` vistas, `C` crear, `/` buscar, `?` ayuda.                                                                                                                                         | S    | Modal de ayuda listando atajos; e2e de los principales.                                              |
| B8  | **Paleta de comandos y búsqueda** (`UCommandPalette` + `GET /api/search?q=`) de eventos, calendarios y acciones. Respeta privacidad.                                                                                                                                      | M    | Los privados ajenos nunca aparecen; test de fuga.                                                    |
| B9  | **Feedback y micro-interacciones**: skeletons en vistas, toasts consistentes con **Deshacer** tras borrar/mover, línea de "ahora", transiciones entre vistas, gestos de swipe en móvil para cambiar de periodo.                                                           | M    | Todos los estados (carga/vacío/error/éxito) con el mismo patrón; `prefers-reduced-motion` respetado. |
| B10 | **Estados vacíos ilustrados** y textos de ayuda contextuales (primer calendario, primer turno, sin huecos comunes).                                                                                                                                                       | S    | Revisados en `AppEmptyState`.                                                                        |

### Fase C – Cuenta, onboarding y portada

| ID  | Tarea                                                                                                                                                                                                                             | Esf. | Criterio de aceptación                                                                    |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ----------------------------------------------------------------------------------------- |
| C1  | **Landing pública** en `/`: propuesta de valor (turnos + "¿cuándo coincidimos?"), capturas/animación, bloques para parejas, familias y turnos, FAQ, CTA. SEO (`useSeoMeta`, OG image con `nuxt-og-image`, sitemap, `robots.txt`). | M    | Lighthouse ≥ 95 en rendimiento, accesibilidad, SEO y buenas prácticas.                    |
| C2  | **Onboarding guiado** tras registro: nombre/avatar → crear calendario (plantillas Pareja/Familia/Amigos/Personal) → invitar → ¿trabajas a turnos? → aplicar patrón. Saltable.                                                     | M    | E2E del flujo completo y del salto.                                                       |
| C3 (parcial) ✅ | **Página de perfil y preferencias**: nombre, avatar, zona horaria, idioma, inicio de semana (lunes/domingo), formato 12/24 h, vista por defecto.                                                                                  | M    | Preferencias usadas por todas las vistas y por el cálculo de huecos.                      |
| C4  | **Email transaccional** (Resend/SMTP vía adaptador en `server/services/mail.ts`, plantillas i18n): verificación de email, recuperación de contraseña, **magic link** (pendiente en la especificación), invitaciones por email.    | M    | Tokens de un solo uso con caducidad y rate limit; tests de servicio con transporte falso. |
| C5 (parcial) ✅ | **Seguridad de cuenta**: cambio de contraseña, cierre de otras sesiones, vincular/desvincular Google.                                                                                                                             | S    | Tests de permisos.                                                                        |
| C6 (parcial) ✅ | **RGPD**: exportar mis datos (JSON + `.ics`), borrar cuenta (traspaso o borrado de calendarios propios), páginas de privacidad, términos y cookies.                                                                               | M    | E2E de borrado; ningún dato residual del usuario.                                         |
| C7  | **Vista "Mis calendarios"** agregada (inspirada en _My Time_ de TimeTree): todos mis calendarios superpuestos con colores y filtro por calendario.                                                                                | M    | Carga por rango sin N+1.                                                                  |

### Fase D – Utilidad: lo que el usuario espera de un calendario

| ID  | Tarea                                                                                                                                                                                                                                               | Esf. | Criterio de aceptación                                                  |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ----------------------------------------------------------------------- |
| D1  | **Recordatorios** por evento (tabla `reminders`, varios por evento, predeterminados por usuario) y aviso la noche antes del turno. Motor de envío: tarea programada de Nitro (`scheduledTasks`) idempotente.                                        | L    | Sin duplicados al reiniciar; DST probado.                               |
| D2  | **Notificaciones Web Push** (VAPID, suscripciones por dispositivo) + email de respaldo. Tipos: recordatorios, invitaciones, cambios en eventos a los que voy, votación abierta/confirmada. Centro de notificaciones in-app y preferencias por tipo. | L    | Privados ajenos nunca notifican su contenido; e2e con push simulado.    |
| D3  | **Exportar e importar `.ics`** (calendario completo o rango) y **feed iCal de solo lectura** con token revocable por usuario, para suscribirse desde Google/Apple/Outlook. Feed opcional solo de turnos.                                            | M    | Validado con `ical.js`; privados aparecen como "Ocupado/a".             |
| D4  | **Festivos** nacionales y autonómicos (España primero; datos estáticos versionados o API pública) como capa opcional. Útil para turnos y para la puntuación de huecos.                                                                              | M    | Capa activable; festivos sumados como "fin de semana" en la puntuación. |
| D5  | **Tareas y listas ligadas a eventos** (Fase 2 de la especificación): checklist en el evento (compra, equipaje) y listas sueltas del calendario con asignación a miembro.                                                                            | L    | Asignación, completado y registro de actividad.                         |
| D6  | **Comentarios en eventos** (como TimeTree): hilo breve por evento con mención a miembros y notificación.                                                                                                                                            | M    | Deshabilitado en privados ajenos.                                       |
| D7  | **Adjuntos/enlaces** en eventos (URL, ubicación con enlace a mapa; ficheros en una fase posterior con almacenamiento S3 compatible).                                                                                                                | S    | Validación de URL; sin ficheros ejecutables.                            |

### Fase E – Funciones diferenciales (completar la Fase 2 de la especificación)

| ID  | Tarea                                                                                                                                                                                                                    | Esf. | Criterio de aceptación                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- | ------------------------------------------------------------------ |
| E1  | **Día compartido**: resumen diario por persona (turno, eventos, quién llega antes a casa, tareas), como pantalla de inicio opcional y como notificación matutina.                                                        | M    | Usa disponibilidad + turnos + eventos sin exponer privados.        |
| E2  | **Cuenta atrás e hitos**: aniversarios, cumpleaños y viajes con repetición anual y widget de "faltan N días".                                                                                                            | M    | Recurrencia anual con 29-feb probado.                              |
| E3  | **Estadísticas ligeras**: horas libres en común al mes, noches y fines de semana de turno por persona, horas trabajadas, comparativa mensual. Gráficos accesibles.                                                       | M    | Cálculo en `shared/utils` con tests; sin datos de privados ajenos. |
| E4  | **Turnos avanzados**: biblioteca de patrones estándar (4×4, DuPont, Continental, 2-2-3), **intercambio de turnos** entre miembros con aceptación, contador de horas/nocturnidad por mes, exportación de turnos a `.ics`. | L    | Flujo de intercambio con permisos y actividad.                     |
| E5  | **Mejoras de "¿Cuándo coincidimos?"**: preferencias guardadas, huecos recurrentes ("todos los jueves libres"), enlace directo a crear una votación con los mejores huecos (une H10 y H11).                               | M    | De huecos a votación en un clic.                                   |
| E6  | **Tiempo real**: actualizaciones en vivo entre miembros (SSE o WebSocket de Nitro) para eventos, votos y disponibilidad.                                                                                                 | L    | Dos pestañas sincronizadas en e2e.                                 |
| E7  | **Offline de escritura**: cola de cambios con Background Sync y resolución de conflictos simple (última escritura gana + aviso).                                                                                         | L    | Crear evento sin red y sincronizar al volver.                      |

### Fase F – Producción, operación y escala

| ID  | Tarea                                                                                                                                                                                                                 | Esf. | Criterio de aceptación                        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | --------------------------------------------- |
| F1  | **Despliegue** (Docker + Postgres gestionado, o Vercel/Netlify + Neon/Supabase). Entornos staging y producción; migraciones en el despliegue, no al arrancar cada instancia.                                          | M    | Despliegue automático desde `main` tras CI.   |
| F2  | **Cabeceras de seguridad** con `nuxt-security`: CSP, HSTS, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`. Cookies `Secure`/`SameSite`. Revisión del secreto de sesión (`.env` actual usa el de ejemplo). | S    | Observatory de Mozilla nota A.                |
| F3  | **Rate limit distribuido** (Redis/Upstash o tabla Postgres) aplicado a auth, invitaciones, búsqueda y feed.                                                                                                           | S    | Mismo comportamiento con 2 instancias.        |
| F4  | **Observabilidad**: Sentry (front y servidor, sin PII), logs estructurados, endpoint `/api/health`, métricas de uso con analítica respetuosa con la privacidad (Plausible/Umami).                                     | M    | Alertas de error y de caída.                  |
| F5  | **Backups** automáticos de Postgres con prueba de restauración documentada.                                                                                                                                           | S    | Restauración probada en staging.              |
| F6  | **Rendimiento**: presupuestos de Lighthouse en CI, `ETag`/caché en lecturas por rango, índices revisados con `EXPLAIN`, virtualización de la agenda, lazy loading de modales pesados.                                 | M    | LCP < 2,5 s en 4G simulado; INP < 200 ms.     |
| F7  | **Pruebas de carga** básicas (k6) del listado de eventos y de free-slots con calendarios grandes.                                                                                                                     | S    | p95 < 300 ms con 10 miembros y 5 000 eventos. |

### Fase G – Crecimiento (opcional, tras validar con usuarios)

- **Sincronización bidireccional con Google Calendar / Outlook** (OAuth con scopes de calendario, webhooks).
- **App nativa** empaquetada con Capacitor para notificaciones fiables en iOS y widgets de pantalla de inicio.
- **Plan premium** (Stripe): más calendarios, adjuntos, estadísticas avanzadas, temas.
- **Calendarios públicos** suscribibles (club, equipo) y **página de reservas** simple.
- **Asistente de lenguaje natural** ("cena con Ana el viernes a las 9") para la creación rápida.
- Más idiomas (ca, eu, gl, pt, fr) y formatos regionales.

---

## 4. Orden recomendado

```
A (estabilizar) ─► B1–B4 (diseño base) ─► C1–C4 (portada, onboarding, email)
      ─► D1–D3 (recordatorios, push, .ics) ─► B5–B10 (interacción avanzada)
      ─► F1–F5 (salida a producción, beta cerrada)
      ─► E1–E5 + D4–D7 (diferenciales y utilidad extra) ─► E6–E7, F6–F7 ─► G
```

**Hito "beta pública"** = Fases A, B1–B6, C1–C6, D1–D3 y F1–F5 completas. Es el mínimo para invitar a usuarios ajenos al proyecto con garantías.

---

## 5. Indicadores de éxito

| Indicador   | Objetivo                                                                                |
| ----------- | --------------------------------------------------------------------------------------- |
| Tests       | Unit + e2e verdes en CI en cada PR; cobertura de `shared/` y `server/services/` ≥ 85 %. |
| Calidad web | Lighthouse ≥ 95 en las 4 categorías; 0 violaciones axe serias.                          |
| Rendimiento | LCP < 2,5 s, INP < 200 ms, CLS < 0,1 en móvil.                                          |
| Activación  | ≥ 60 % de registros crean un calendario e invitan a alguien en la primera sesión.       |
| Retención   | ≥ 40 % de usuarios activos a 4 semanas.                                                 |
| Fiabilidad  | Disponibilidad ≥ 99,5 %; 0 incidencias de fuga de eventos privados.                     |

---

## 6. Mantenimiento de este documento

- Al cerrar una tarea: marcarla aquí (`~~ID~~` o columna de estado) y añadir su entrada en CHANGELOG.
- Revisar prioridades al final de cada fase con lo aprendido de los usuarios.
- Las decisiones de diseño relevantes se documentan en el CHANGELOG del hito, como hasta ahora.
