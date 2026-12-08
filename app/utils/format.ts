/** Hora local (HH:mm) del navegador según el idioma activo. */
export function formatTime(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(
    new Date(iso),
  )
}

/** Título visible: los eventos privados ajenos llegan sin título y se muestran como "Ocupado/a". */
export function eventTitle(
  event: { title: string; masked: boolean },
  t: (key: string) => string,
): string {
  return event.masked ? t('events.busy') : event.title
}

/** Primera letra en mayúscula y el resto intacto («diciembre de 2026» → «Diciembre de 2026»). */
export function capitalizeFirst(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1)
}

/**
 * Cuándo es un evento, en una línea y en su propia zona horaria: «jue, 10 dic, 14:00».
 * Los de todo el día se guardan a medianoche UTC con fin exclusivo: «10 dic» o «26–29 dic».
 */
export function formatEventWhen(
  event: { allDay: boolean; startsAt: string; endsAt: string; timezone: string },
  locale: string,
): string {
  const start = new Date(event.startsAt)
  if (event.allDay) {
    const fmt = new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    })
    const lastDay = new Date(new Date(event.endsAt).getTime() - 24 * 60 * 60 * 1000)
    return lastDay.getTime() > start.getTime() ? fmt.formatRange(start, lastDay) : fmt.format(start)
  }
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: event.timezone,
  }).format(start)
}
