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
