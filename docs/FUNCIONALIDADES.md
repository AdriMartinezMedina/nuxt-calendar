# Funcionalidades de Nuxt Calendar

Calendario personal y compartido para parejas, familias y amigos. Objetivo: ver de un vistazo **cuándo coincidís libres,
quién trabaja cuándo y qué planes hay**. El detalle de cada hito (decisiones, límites y tests) está en el
[CHANGELOG](../CHANGELOG.md).

## Cuentas (H1)

- Registro e inicio de sesión con email y contraseña (scrypt, límite de intentos, tiempos igualados para no revelar
  qué emails existen).
- Inicio de sesión con **Google** y con **Apple** (opcionales, solo si hay credenciales).
- Idioma español o inglés desde el menú de usuario.
- **Mi cuenta**: nombre, zona horaria, idioma, cambiar o crear contraseña, ver las cuentas vinculadas, descargar mis
  datos (JSON) y borrar la cuenta (los calendarios compartidos pasan a otro miembro).

## Temas y colores

- Modo claro, oscuro o del sistema; **9 colores de acento** y **fondos** cálido, frío, neutro, tintados (rosa, lavanda,
  menta, cielo, melocotón) o **personalizado** a partir de cualquier color. Se guardan en la cuenta y se aplican desde
  el servidor (sin parpadeo). Los fondos tintados conservan la luminosidad de la paleta base, así que el contraste se
  mantiene en claro y oscuro.
- **Colorear eventos por** color del evento, persona o categoría, con leyenda; colores propios por categoría y color
  libre en eventos.
- La semana empieza en lunes o domingo y cada usuario elige la vista con la que se abren sus calendarios.

## Calendarios compartidos (H1)

- Varios calendarios por usuario (Pareja, Familia, Amigos, Personal...).
- **Roles**: propietario, editor y solo lectura. Cada miembro tiene un **color propio**.
- **Invitaciones por enlace** que caducan a los 7 días, opcionalmente restringidas a un email.
- Gestión de miembros: cambiar rol o color, expulsar, salir.

## Eventos y vistas (H2)

- Título, descripción, lugar, categoría, color, zona horaria y modo "todo el día".
- Vistas **mes, semana, día y agenda**, con el estado en la URL (`view`, `date`, `member`).
- Filtro por miembro y **asistencia** (voy / no voy / quizá), también para lectores.

## Recurrencia (H3)

- Diaria, semanal (días elegidos), mensual y anual, con intervalo y fin por fecha o número de repeticiones.
- **Excepciones**: editar o borrar "solo este", "este y los siguientes" o "todos".
- Respeta el horario de verano.

## Turnos laborales (H4 y H6)

- **Plantillas** de turno (Mañana, Tarde, Noche, Libre, Vacaciones) con horario opcional.
- **Pincel** para pintar turnos día a día y **patrones cíclicos** (p. ej. `2M-2T-2N-4L`) sobre un rango de fechas.
- Los turnos nocturnos continúan visualmente al día siguiente.
- **Capa de turnos** en las vistas del calendario, independiente de los eventos, con interruptor para ocultarla.

## PWA (H5)

- Instalable, con iconos y pantalla propia.
- **Lectura sin conexión** de calendarios y eventos ya vistos; aviso "sin conexión".
- Al cerrar sesión se vacían las cachés (datos privados).

## Privacidad (H7)

- **Eventos privados**: el resto de miembros solo ve "Ocupado/a" y el horario. La redacción se hace **en el servidor**,
  así que el título nunca sale en la respuesta de la API.

## Registro de actividad (H8)

- Historial por calendario ("Ana movió la cena al sábado"), agrupado por día, sin revelar eventos privados ajenos.

## Disponibilidad rápida (H9)

- Estado **disponible / ocupado / no molestar** por franjas, con acciones rápidas (1 h, 3 h, hasta mañana, hoy).
- Los demás ven el estado y el horario, nunca la nota.

## ¿Cuándo coincidimos? (H10)

- Calcula los **huecos libres comunes** entre los miembros elegidos teniendo en cuenta eventos, turnos y disponibilidad.
- Puntúa cada hueco (fin de semana, franja del día, cercanía, holgura) y propone los mejores.
- Un clic crea el evento con la hora ya puesta.

## Planes con votación (H11)

- Un editor propone un plan con 2–10 fechas candidatas; los miembros votan **sí / quizá / no**.
- Se resalta la mejor opción y quién falta por votar.
- El autor (o el propietario) confirma una fecha: se crea el evento con los asistentes según su voto. También se puede
  cancelar o borrar el plan.

## Transversal

- Autorización por calendario y rol en **todas** las rutas del servidor y validación con Zod.
- Protección **CSRF** por comprobación de origen en `/api/`.
- Responsive desde 320 px; e2e en escritorio y móvil.
- Textos 100 % traducidos (es/en).
