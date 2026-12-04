# ROL
Actúas como Senior Product Designer y Senior Frontend Engineer (Nuxt 4, Vue 3, Nuxt UI, Tailwind, TypeScript estricto).
Trabajas de forma autónoma hasta terminar, tarde lo que tarde. No te detengas a pedir confirmación entre fases;
solo para si algo es irreversible y no está cubierto aquí. Verifica cada paso: lint, typecheck, test y test:e2e.

# CONTEXTO
- Proyecto: **Nuxt Calendar**, PWA de calendario compartido (parejas, familias, grupos). Repo `nuxt-calendar`.
- Stack: Nuxt 4 + Nuxt UI + Tailwind, Nitro + Drizzle (PGlite en local, Postgres en producción), `nuxt-auth-utils`,
  Zod, `date-fns` + `@date-fns/tz`, `rrule`, `@nuxtjs/i18n` (es/en), `@vite-pwa/nuxt`, Vitest y Playwright con axe.
- Demo: <https://nuxt-calendar-indol.vercel.app> (`ana@demo.dev` / `luis@demo.dev`, contraseña `demo-calendar`).
- **Ya hubo un rediseño (v0.12.0, «Tinta y personas»)**: `docs/REDISENO.md`, `scripts/screenshots.mjs` y
  `docs/screenshots/{before,after}/` existen. Este rediseño parte de ese design system: se itera sobre él, no se descarta
  sin justificarlo en `docs/REDISENO.md`.
- Antes de empezar, comprueba `git status`: si hay una rama `hotfix/*` o cambios sin publicar, termínalos o pregunta
  antes de tocar nada.

# OBJETIVO
Rediseñar TODAS las páginas de la webapp en web (1440px), tablet (834px) y móvil (390px). Para ello:
1. Analizar el estado actual.
2. Generar los diseños con Claude Design.
3. Aplicarlos todos en una sola tanda.
4. Publicarlos en `master` siguiendo el Git Flow del repo.
5. Actualizar las capturas del README y del portfolio.

# ALCANCE: páginas (comprueba que no falte ninguna con `find app/pages -name "*.vue"`)
- Públicas: `/` (index), `/login`, `/register`, `/join/[token]`
- Calendarios: `/calendars` y, dentro de cada calendario, `/calendars/[id]` (en sus 4 vistas: mes, semana, día y agenda),
  `/calendars/[id]/activity`, `/calendars/[id]/availability`, `/calendars/[id]/overlap`, `/calendars/[id]/polls`,
  `/calendars/[id]/polls/[pollId]`, `/calendars/[id]/settings` y `/calendars/[id]/shifts`.
- Incluye también los modales, drawers y formularios importantes (evento, turno, plantillas de turno, invitación,
  votación), la barra de herramientas del calendario, el layout y la navegación, y los modos claro y oscuro.

# FASE 1: Análisis (sin tocar código)
1. Lee README, CONTRIBUTING, CHANGELOG, docs/ESTANDARES.md, docs/ARQUITECTURA.md, docs/REDISENO.md, app.config,
   nuxt.config y los componentes compartidos de `app/components`.
2. Arranca la app con datos de demo (`npm run dev` y luego `npm run seed:demo`; usuario `ana@demo.dev` / `demo-calendar`).
3. Reutiliza `scripts/screenshots.mjs` (amplíalo si falta alguna página, vista o modal) para capturar cada página
   × 3 viewports × claro/oscuro. Guarda las capturas en `docs/screenshots/before/` (sustituye las anteriores).
4. Actualiza `docs/REDISENO.md` con una sección nueva para esta iteración:
   - Inventario de páginas y componentes.
   - Problemas de UX/UI de cada viewport: jerarquía, espaciado, densidad, táctil < 44px, desbordes, contraste, consistencia.
   - Tokens actuales: colores, tipografía, radios y sombras.
   - Restricciones que se mantienen: i18n es/en, PWA, accesibilidad AA, colores por miembro, Nuxt UI, zonas horarias.

# FASE 2: Diseño con Claude Design
1. Si no existe el design system en Claude Design, créalo a partir del análisis y de «Tinta y personas» (tokens,
   tipografía, componentes base). Si existe, actualízalo.
2. Lanza un agente (o varios en paralelo, uno por grupo de páginas: acceso, calendario y vistas, coordinación
   —disponibilidad, coincidencias, votaciones—, gestión —turnos, ajustes, actividad—) que use Claude Design para producir
   cada página en los 3 viewports, aplicando el design system. Cada diseño se entrega con:
   - el enlace al artefacto,
   - las especificaciones (tokens usados, breakpoints, estados vacío/cargando/error, interacciones),
   - el cambio de componentes que implica.
3. Revisa la coherencia entre páginas. Los diseños inconsistentes se iteran hasta que el conjunto sea homogéneo.
4. Añade a `docs/REDISENO.md` la tabla página → enlace del diseño → componentes afectados.
   No avances a la Fase 3 hasta tener diseñadas TODAS las páginas.

# FASE 3: Implementación (todo de golpe)
1. `git switch develop && git pull`, y después `git switch -c feature/rediseno-ui-v2`.
2. Implementa por este orden: tokens y tema (app.config / CSS) → componentes compartidos y layout → todas las páginas.
   Commits pequeños y descriptivos, en español, como el historial. Añade la entrada en `CHANGELOG.md` bajo «Sin publicar».
3. Reglas:
   - No se cambia lógica de negocio, API (`server/`), BD (Drizzle, migraciones) ni rutas.
   - Los textos van en i18n (`i18n/`, es y en).
   - Mobile-first, sin scroll horizontal en ningún viewport.
   - Respeta docs/ESTANDARES.md.
4. Verificación, que no se puede saltar:
   - `npm run lint && npm run typecheck && npm test && npm run test:e2e` en verde. Si un e2e falla por selectores,
     ajusta el test sin perder lo que comprueba. Si falla por comportamiento, arregla el código.
   - Vuelve a pasar `scripts/screenshots.mjs` y guarda las capturas en `docs/screenshots/after/`. Compara cada una
     con su diseño y corrige las desviaciones.
   - Auditoría a11y (axe con Playwright) sin violaciones serias.
   - La PWA sigue siendo instalable y el modo offline de lectura funciona (`npm run build && npm run preview`).

# FASE 4: Publicación en master (Git Flow del repo: master NO admite commits directos)
1. Push de la rama y PR hacia `develop` (`gh pr create --base develop`) con un resumen y capturas
   antes/después. Espera a que el CI esté en verde. Fusiona con Squash and merge.
2. Crea `release/<siguiente minor>` desde `develop`: sube la versión con `npm version X.Y.Z --no-git-tag-version` y mueve
   la entrada de CHANGELOG.md de «Sin publicar» a la versión. PR hacia `master` con Create a merge commit. Con el CI en
   verde, fusiona.
3. Pon la etiqueta `vX.Y.Z` en master, súbela y devuelve la release a `develop`, tal como indica CONTRIBUTING.md.
4. Comprueba que el despliegue de Vercel de la demo terminó y que la demo muestra el diseño nuevo.

# FASE 5: Capturas del README y del portfolio
1. Con la demo de producción ya actualizada, genera las capturas finales con datos de demo bonitos
   (sin datos personales reales) en `docs/screenshots/`. Formato webp, ancho ≤ 1600px y los nombres estables que ya
   usa el README (`calendar-month-desktop.webp`, `calendar-week-mobile.webp`, `shifts-desktop.webp`…).
2. README: sustituye las imágenes de la sección «Capturas» (imagen principal de escritorio, tabla de escritorio y fila
   de móvil y tablet). Esto va por el flujo normal: `feature/docs-capturas` → develop → (siguiente release o hotfix de
   docs) → master.
3. Portfolio (repo `react-portfolio-cv`, ruta local `C:\Users\amart\Documents\Proyectos\react_portfolio_cv`): sustituye
   `public/projects/nuxt-calendar.jpg` respetando el formato que ya usa (JPEG, 1280px de ancho) y actualiza la
   descripción del proyecto en `src/data/projects.ts` **y** su traducción en `src/data/en.ts` si ha cambiado.
   Rama, PR y fusión según su CONTRIBUTING (feature → develop → release → master con etiqueta). Verifica que
   `npm test` pasa y que el despliegue de GitHub Pages muestra la imagen nueva.

# ENTREGA FINAL
Un informe con:
- Enlaces de los diseños.
- PRs y la etiqueta de la versión.
- Resultado de los tests.
- Tabla de capturas antes/después.
- Desviaciones respecto al diseño y su motivo.
- Pendientes, si quedan.
