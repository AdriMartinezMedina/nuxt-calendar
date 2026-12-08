# Roadmap – De la 1.0 a producto profesional

Plan de mejoras de Nuxt Calendar en **utilidad**, **diseño** y **funcionalidad**. Respeta la [especificación](./ESPECIFICACION.md) y los [estándares](./ESTANDARES.md): cada elemento se cierra con tests unitarios y e2e, lint, typecheck y build en verde, y su entrada en [CHANGELOG.md](../CHANGELOG.md).

> Última revisión: 2026-12-08 · Versión publicada: **1.0.2**

Estados: ✅ hecho · 🟡 parcial (se indica lo que falta) · ⬜ pendiente.

---

## 1. Punto de partida (1.0.2)

### Lo que ya está

- **Dominio completo**:
  - auth con email, Google y Apple (este último preparado, sin activar en producción);
  - calendarios con roles e invitaciones;
  - eventos en 4 vistas, con recurrencia, excepciones y DST, y asistencia;
  - turnos con patrones y pincel, eventos privados, registro de actividad y disponibilidad;
  - «¿Cuándo coincidimos?» y planes con votación;
  - PWA instalable con lectura offline.
- **Cuenta y personalización (1.0)**:
  - página «Mi cuenta»: perfil, zona horaria, idioma, contraseña, exportar datos y borrar la cuenta;
  - temas: claro, oscuro o sistema, 8 acentos y 3 tonos de fondo;
  - colorear eventos por evento, persona o categoría;
  - la semana empieza en lunes o domingo, y cada usuario elige su vista por defecto.
- **Diseño**: design system propio «Tinta y personas» (0.12) con contraste AA auditado con axe en claro y oscuro.
- **Ingeniería**:
  - 299 tests unitarios y 146 e2e en escritorio y móvil;
  - CI de lint, tipos, unitarios y build;
  - Git Flow con versiones etiquetadas;
  - despliegue en Vercel con Neon, solo desde `master`.

### Lo que separa el proyecto de una web profesional

| Área        | Hueco detectado                                                                                                                         |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Estabilidad | Los e2e no se ejecutan en CI; sin hooks locales. Limitaciones de recurrencia conocidas (RSVP por serie).                              |
| Interacción | Sin arrastrar y soltar, sin crear arrastrando en la rejilla, sin atajos de teclado, sin búsqueda, sin deshacer.                         |
| Utilidad    | Faltan recordatorios, notificaciones, `.ics`, tareas, hitos/cuenta atrás, festivos, estadísticas y resumen del día.                     |
| Cuenta      | Sin email transaccional (verificación, recuperación de contraseña, magic link, invitación por email), onboarding ni páginas legales.   |
| Producción  | Sin cabeceras de seguridad, observabilidad, backups probados ni entorno de staging. Rate limit en memoria (no escala a varias instancias). |

### Referencias del mercado

- **TimeTree** (≈60 M usuarios): calendarios por grupo, comentarios/chat dentro del evento, memos, vista personal "My Time" que agrega todos los calendarios (rediseño 2026), sincronización con el calendario del dispositivo.
- **Howbout / Cupla**: superposición de disponibilidad y vista "todos mis calendarios juntos"; foco en parejas y amigos.
- **Supershift / MyShiftPlanner / Shifter**: biblioteca de patrones estándar (4×4, DuPont, Continental), intercambio de turnos, avisos la noche antes, contador de horas y exportación al calendario.
- **Cozi / FamilyWall**: listas (compra, tareas), planificación de comidas y recordatorios compartidos.

**Conclusión**: nuestra combinación _turnos + huecos comunes + votación + privacidad_ no la tiene ningún competidor junta. Tras la 1.0, lo prioritario es cubrir lo básico que el usuario da por hecho (recuperar la contraseña, recordatorios, sync con su calendario, arrastrar eventos) y endurecer la producción.

---

## 2. Pendiente tras la 1.0.2 (resumen priorizado)

1. **Cuenta imprescindible para usuarios reales**:
   - C4: email transaccional, con recuperación de contraseña e invitación por email;
   - C6: páginas legales;
   - C3: completar las preferencias (12/24 h, avatar).
2. **Producción segura**:
   - F2: cabeceras de seguridad;
   - F3: rate limit compartido;
   - F4: observabilidad y `/api/health`;
   - F5: backups con restauración probada;
   - A3: e2e en CI.
3. **Lo que el usuario espera de un calendario**:
   - D1: recordatorios;
   - D2: notificaciones push;
   - D3: `.ics` y feed iCal.
4. **Interacción directa**:
   - B5: arrastrar y redimensionar;
   - B6: creación rápida;
   - B7: atajos;
   - B8: búsqueda;
   - B9: deshacer y gestos.
5. **Primeros pasos y crecimiento**:
   - C1: SEO de la portada;
   - C2: onboarding;
   - C7: vista «Mis calendarios».
6. **Diferenciales**: Fase E y D4–D7.
7. **Activar Apple en producción** (C8), cuando haya cuenta de Apple Developer: solo configuración, el código ya está.

---

## 3. Principios del roadmap

1. **Primero estabilidad, luego superficie.** No se abre una fase nueva con tests en rojo.
2. **Lo que el usuario da por hecho antes que lo original.** Recordatorios y sync calendario antes que estadísticas.
3. **Una sola forma de hacer cada cosa** (ESTANDARES §4): el sistema de diseño se define antes de rediseñar pantallas.
4. **Privacidad por defecto**: toda función nueva (notificaciones, `.ics`, estadísticas, búsqueda) reutiliza `redactEvent`/`isHiddenFrom` y se prueba contra fugas.

Esfuerzo orientativo: **S** ≤ 1 día · **M** 2–4 días · **L** 1–2 semanas.

---

## 4. Fases

### Fase A – Estabilización y bases de ingeniería

| ID  | Estado | Tarea | Esf. | Criterio de aceptación |
| --- | ------ | ----- | ---- | ---------------------- |
| A1  | ✅ | Cerrar **H11 – Planes con votación** y el timeout de disponibilidad. | M | `npm run test:e2e` en verde en desktop y móvil. |
| A2  | ✅ | Git, convención de commits y ramas (Git Flow, `CONTRIBUTING.md`). | S | Historial limpio; `.env` fuera del repo. |
| A3  | 🟡 | **CI** (GitHub Actions). Hecho: lint, typecheck, unit y build en cada PR, obligatorio para fusionar. **Falta**: e2e (chromium) en CI con caché de Playwright y trazas en fallo. | M | e2e obligatorio para fusionar. |
| A4  | ⬜ | Hooks locales (lint-staged + commitlint) y `npm run check` que agrupe todo. | S | Commit rechazado si falla lint o el formato del mensaje. |
| A5  | ✅ | Auditoría de accesibilidad con `@axe-core/playwright` (`a11y.spec.ts`), en claro y oscuro e incluyendo acentos de color. | M | 0 violaciones serias/críticas. |
| A6  | ⬜ | Limitaciones de recurrencia: RSVP por ocurrencia, repetición mensual por "n-ésimo día de la semana" (p. ej. 2º martes) y conservar excepciones al editar "todos" sin cambiar hora. | M | Tests de recurrencia nuevos. |

### Fase B – Sistema de diseño y experiencia de uso

| ID  | Estado | Tarea | Esf. | Criterio de aceptación |
| --- | ------ | ----- | ---- | ---------------------- |
| B1  | ✅ | **Identidad y tokens**: design system «Tinta y personas» (0.12), tipografía Bricolage Grotesque + Inter, tokens claro/oscuro, colores de estado AA. En la 1.0, **temas elegibles** (8 acentos y 3 tonos de fondo). | M | Contraste AA verificado por axe. |
| B2  | 🟡 | **Logo e iconografía**. Hecho: logotipo, favicon SVG e iconos PWA en tinta (`scripts/generate-icons.mjs`). **Falta**: splash screens iOS y revisión Lighthouse PWA. | S | Manifiesto y Lighthouse PWA sin avisos. |
| B3  | ✅ | **Navegación**: resuelto con barra superior común, pestañas de sección dentro de cada calendario y botón flotante «Nuevo evento» en móvil. Opcional: barra lateral con mini-mes en escritorio. | L | ≤ 3 acciones visibles en cabecera; e2e responsive. |
| B4  | ✅ | **Selector de tema** claro/oscuro/sistema en «Mi cuenta» y acceso rápido en el menú de usuario. | S | Preferencia persistida; axe en ambos modos. |
| B5  | ⬜ | **Interacción directa en el calendario**: crear evento arrastrando en la rejilla semana/día, mover y redimensionar con arrastre (pointer events, con alternativa por teclado). Diálogo de alcance para series. | L | Ratón, táctil y teclado; actividad "movió" registrada. |
| B6  | ⬜ | **Creación rápida** de evento (popover con título + hora) y formulario completo como paso opcional. | M | Crear un evento en ≤ 2 interacciones. |
| B7  | ⬜ | **Atajos de teclado** (`defineShortcuts`): `T` hoy, `←/→` periodo, `M/S/D/A` vistas, `C` crear, `/` buscar, `?` ayuda. | S | Modal de ayuda; e2e de los principales. |
| B8  | ⬜ | **Paleta de comandos y búsqueda** (`UCommandPalette` + `GET /api/search?q=`) de eventos, calendarios y acciones. | M | Los privados ajenos nunca aparecen; test de fuga. |
| B9  | 🟡 | **Feedback y micro-interacciones**. Hecho: skeleton en la lista de calendarios, toasts. **Falta**: skeletons en las vistas, **Deshacer** tras borrar/mover, línea de "ahora", swipe en móvil para cambiar de periodo. | M | Mismo patrón en todos los estados; `prefers-reduced-motion`. |
| B10 | 🟡 | **Estados vacíos**. Hecho: `AppEmptyState` en listas. **Falta**: ilustraciones y ayudas contextuales (primer turno, sin huecos comunes). | S | Revisados en `AppEmptyState`. |

### Fase C – Cuenta, onboarding y portada

| ID  | Estado | Tarea | Esf. | Criterio de aceptación |
| --- | ------ | ----- | ---- | ---------------------- |
| C1  | 🟡 | **Landing pública**. Hecho: portada nueva con vista previa del calendario (0.12). **Falta**: SEO (`useSeoMeta`, OG image, sitemap, `robots.txt`), FAQ y bloques por público. | M | Lighthouse ≥ 95 en las 4 categorías. |
| C2  | ⬜ | **Onboarding guiado** tras registro: crear calendario (plantillas Pareja/Familia/Amigos/Personal) → invitar → ¿trabajas a turnos? → aplicar patrón. Saltable. | M | E2E del flujo completo y del salto. |
| C3  | 🟡 | **Perfil y preferencias** (1.0). Hecho: nombre, zona horaria, idioma, inicio de semana, vista por defecto, tema y colores. **Falta**: avatar, formato 12/24 h y usar la zona del perfil por defecto en eventos y huecos. | M | Preferencias usadas por todas las vistas. |
| C4  | ⬜ | **Email transaccional** (Resend/SMTP vía `server/services/mail.ts`, plantillas i18n): verificación de email, **recuperación de contraseña**, magic link e **invitaciones por email**. | M | Tokens de un solo uso con caducidad y rate limit. |
| C5  | 🟡 | **Seguridad de cuenta** (1.0). Hecho: cambiar la contraseña o crearla en cuentas solo OAuth; ver cuentas vinculadas. **Falta**: cerrar otras sesiones y vincular/desvincular Google y Apple. | S | Tests de permisos. |
| C6  | 🟡 | **RGPD** (1.0). Hecho: exportar mis datos en JSON y borrar la cuenta (traspaso o borrado de calendarios propios). **Falta**: exportación `.ics` y páginas de privacidad, términos y cookies. | M | Ningún dato residual del usuario. |
| C7  | ⬜ | **Vista "Mis calendarios"** agregada (inspirada en _My Time_ de TimeTree): todos mis calendarios superpuestos con colores y filtro. | M | Carga por rango sin N+1. |
| C8  | 🟡 | **Iniciar sesión con Apple** (1.0). Hecho: código, tests y documentación (`DESPLIEGUE.md`). **Falta**: cuenta de Apple Developer y variables `NUXT_OAUTH_APPLE_*` en producción. | S | Prueba real de inicio de sesión en producción. |

### Fase D – Utilidad: lo que el usuario espera de un calendario

| ID  | Estado | Tarea | Esf. | Criterio de aceptación |
| --- | ------ | ----- | ---- | ---------------------- |
| D1  | ⬜ | **Recordatorios** por evento (tabla `reminders`, varios por evento, predeterminados por usuario) y aviso la noche antes del turno. Tarea programada de Nitro idempotente. | L | Sin duplicados al reiniciar; DST probado. |
| D2  | ⬜ | **Notificaciones Web Push** (VAPID) + email de respaldo: recordatorios, invitaciones, cambios en eventos a los que voy, votaciones. Centro de notificaciones y preferencias por tipo. | L | Privados ajenos nunca notifican su contenido. |
| D3  | ⬜ | **Exportar e importar `.ics`** y **feed iCal de solo lectura** con token revocable, para suscribirse desde Google/Apple/Outlook. Feed opcional solo de turnos. | M | Validado con `ical.js`; privados como "Ocupado/a". |
| D4  | ⬜ | **Festivos** nacionales y autonómicos (España primero) como capa opcional, sumados como "fin de semana" en la puntuación de huecos. | M | Capa activable. |
| D5  | ⬜ | **Tareas y listas ligadas a eventos**: checklist en el evento y listas del calendario con asignación a miembro. | L | Asignación, completado y actividad. |
| D6  | ⬜ | **Comentarios en eventos** con mención a miembros y notificación. | M | Deshabilitado en privados ajenos. |
| D7  | ⬜ | **Adjuntos/enlaces** en eventos (URL, ubicación con enlace a mapa; ficheros más adelante con almacenamiento S3 compatible). | S | Validación de URL; sin ejecutables. |

### Fase E – Funciones diferenciales

| ID  | Estado | Tarea | Esf. | Criterio de aceptación |
| --- | ------ | ----- | ---- | ---------------------- |
| E1  | ⬜ | **Día compartido**: resumen diario por persona (turno, eventos, quién llega antes a casa, tareas), como inicio opcional y notificación matutina. | M | Sin exponer privados. |
| E2  | ⬜ | **Cuenta atrás e hitos**: aniversarios, cumpleaños y viajes con repetición anual y "faltan N días". | M | Recurrencia anual con 29-feb probado. |
| E3  | ⬜ | **Estadísticas ligeras**: horas libres en común al mes, noches y fines de semana de turno por persona, horas trabajadas. Gráficos accesibles. | M | Cálculo en `shared/utils` con tests. |
| E4  | ⬜ | **Turnos avanzados**: patrones estándar (4×4, DuPont, Continental, 2-2-3), **intercambio de turnos** con aceptación, contador de horas/nocturnidad, exportación a `.ics`. | L | Intercambio con permisos y actividad. |
| E5  | ⬜ | **Mejoras de "¿Cuándo coincidimos?"**: preferencias guardadas, huecos recurrentes y crear una votación con los mejores huecos en un clic. | M | De huecos a votación en un clic. |
| E6  | ⬜ | **Tiempo real** entre miembros (SSE o WebSocket) para eventos, votos y disponibilidad. | L | Dos pestañas sincronizadas en e2e. |
| E7  | ⬜ | **Offline de escritura**: cola de cambios con Background Sync y resolución de conflictos simple. | L | Crear evento sin red y sincronizar al volver. |

### Fase F – Producción, operación y escala

| ID  | Estado | Tarea | Esf. | Criterio de aceptación |
| --- | ------ | ----- | ---- | ---------------------- |
| F1  | 🟡 | **Despliegue**. Hecho: Vercel + Neon, automático solo desde `master` tras CI. **Falta**: entorno de staging y migraciones en el despliegue en lugar de al arrancar cada instancia. | M | Staging y producción separados. |
| F2  | ⬜ | **Cabeceras de seguridad** (`nuxt-security`): CSP, HSTS, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`. | S | Observatory de Mozilla nota A. |
| F3  | ⬜ | **Rate limit distribuido** (Redis/Upstash o tabla Postgres) en auth, cuenta, invitaciones, búsqueda y feed. | S | Mismo comportamiento con 2 instancias. |
| F4  | ⬜ | **Observabilidad**: Sentry sin PII, logs estructurados, `/api/health`, analítica respetuosa (Plausible/Umami). | M | Alertas de error y de caída. |
| F5  | ⬜ | **Backups** automáticos de Postgres con restauración probada y documentada. | S | Restauración probada en staging. |
| F6  | ⬜ | **Rendimiento**: Lighthouse en CI, `ETag` en lecturas por rango, índices revisados, virtualización de la agenda, lazy loading de modales. | M | LCP < 2,5 s en 4G; INP < 200 ms. |
| F7  | ⬜ | **Pruebas de carga** (k6) del listado de eventos y de free-slots. | S | p95 < 300 ms con 10 miembros y 5 000 eventos. |

### Fase G – Crecimiento (opcional, tras validar con usuarios)

- **Sincronización bidireccional con Google Calendar / Outlook** (OAuth con scopes de calendario, webhooks).
- **App nativa** empaquetada con Capacitor para notificaciones fiables en iOS y widgets.
- **Plan premium** (Stripe): más calendarios, adjuntos, estadísticas avanzadas.
- **Calendarios públicos** suscribibles y **página de reservas** simple.
- **Asistente de lenguaje natural** ("cena con Ana el viernes a las 9") para la creación rápida.
- Más idiomas (ca, eu, gl, pt, fr) y formatos regionales.

---

## 5. Orden recomendado

```
1.0.x ─► C4, C6 legales (cuenta para usuarios reales) ─► F2–F5 + A3 (producción segura)
      ─► D1–D3 (recordatorios, push, .ics) ─► B5–B9 (interacción directa)
      ─► C1–C2, C7 (portada, onboarding, vista agregada)
      ─► E1–E5 + D4–D7 (diferenciales) ─► E6–E7, F6–F7 ─► G
```

**Hito "beta pública"**, el mínimo para invitar con garantías a usuarios ajenos al proyecto. Ya está hecho: A1, A2, A5, B1, B3, B4 y parte de C3, C5 y C6. **Falta**:

- A3: e2e en CI;
- B5 y B6: interacción directa en el calendario;
- C1: SEO de la portada;
- C2: onboarding;
- C4: email transaccional;
- C6: páginas legales;
- D1–D3: recordatorios, push y `.ics`;
- F2–F5: producción segura.

---

## 6. Indicadores de éxito

| Indicador   | Objetivo                                                                                |
| ----------- | --------------------------------------------------------------------------------------- |
| Tests       | Unit + e2e verdes en CI en cada PR; cobertura de `shared/` y `server/services/` ≥ 85 %. |
| Calidad web | Lighthouse ≥ 95 en las 4 categorías; 0 violaciones axe serias.                          |
| Rendimiento | LCP < 2,5 s, INP < 200 ms, CLS < 0,1 en móvil.                                          |
| Activación  | ≥ 60 % de registros crean un calendario e invitan a alguien en la primera sesión.       |
| Retención   | ≥ 40 % de usuarios activos a 4 semanas.                                                 |
| Fiabilidad  | Disponibilidad ≥ 99,5 %; 0 incidencias de fuga de eventos privados.                     |

---

## 7. Mantenimiento de este documento

- Al cerrar una tarea: actualizar su columna de estado y añadir su entrada en CHANGELOG.
- Revisar prioridades al publicar cada versión y con lo aprendido de los usuarios.
- Las decisiones de diseño relevantes se documentan en el CHANGELOG, como hasta ahora.
