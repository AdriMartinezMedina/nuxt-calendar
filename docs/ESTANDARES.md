# Estándares del proyecto

Reglas de obligado cumplimiento para todo lo que se implemente en Nuxt Calendar. Complementan a la [especificación](./ESPECIFICACION.md) y prevalecen sobre él en caso de conflicto.

## 1. Testing obligatorio

- **Toda funcionalidad nueva o modificada lleva tests unitarios (Vitest) y tests e2e (Playwright)**. Sin ambos, no está terminada.
- Unitarios: lógica de dominio, utilidades, composables, validaciones, permisos y handlers de servidor. Cubren casos límite y de error, no solo el camino feliz.
- E2E: cada flujo de usuario nuevo, incluidos los estados de error y la vista móvil.
- Los bugs corregidos añaden primero un test que los reproduzca.
- Un hito solo se cierra con lint, typecheck, tests unitarios, e2e y build en verde.
- Ubicación: `tests/unit/**` y `tests/e2e/**`, reflejando la estructura del código.

## 2. Calidad profesional

- TypeScript estricto, sin `any` injustificado ni código muerto.
- Toda entrada externa se valida con Zod; la autorización se comprueba en cada ruta de servidor.
- Gestión de errores explícita: mensajes claros al usuario, códigos HTTP correctos, sin filtrar detalles internos.
- Todos los estados de UI contemplados: carga, vacío, error y éxito.
- Accesibilidad (WCAG AA): teclado, foco visible, ARIA, contraste, etiquetas en formularios.
- Seguridad y privacidad según la especificación (sin secretos en el repo, sin filtrar datos privados desde la API).
- Rendimiento: cargas por rango, sin consultas N+1, sin dependencias innecesarias.
- Textos siempre vía i18n (es por defecto), nunca literales en componentes.
- Commits convencionales y cambios pequeños y acotados.

## 3. Full responsive

- Diseño **mobile-first**; todas las pantallas funcionan desde 320 px hasta escritorio ancho.
- Sin scroll horizontal inesperado; objetivos táctiles de al menos 44 px.
- Los e2e verifican como mínimo un viewport móvil y uno de escritorio.
- Se usan los breakpoints de Tailwind, nunca anchos fijos en píxeles.

## 4. Homogeneidad y estructura

- **Una sola forma de hacer cada cosa.** Antes de crear algo nuevo, se reutiliza o se extiende lo existente.
- Layouts y páginas comparten estructura: cabecera, contenido, acciones y estados siguen el mismo patrón.
- Componentes reutilizables en `app/components` (formularios, diálogos, tarjetas, listas, estados vacíos). Solo Nuxt UI + Tailwind, sin estilos ad hoc.
- Tokens de diseño comunes (colores, espaciados, tipografía); nada de valores sueltos.
- Convenciones de nombres:
  - Componentes en PascalCase.
  - Composables `useXxx`.
  - Rutas de API REST consistentes: `server/api/<recurso>/...`.
  - Tests con el mismo nombre que el archivo que cubren.
- Estructura de carpetas: `app/{pages,components,composables,layouts,utils}`, `server/{api,db,utils}`, `shared/` para tipos y esquemas Zod compartidos.
- Las respuestas de la API y los errores tienen un formato único.

## 5. Definición de "hecho" por tarea

1. Implementado siguiendo las secciones 2 a 4.
2. Tests unitarios y e2e añadidos y en verde.
3. Lint, typecheck y build en verde.
4. Probado en móvil y escritorio.
5. README y documentación actualizados si procede.
