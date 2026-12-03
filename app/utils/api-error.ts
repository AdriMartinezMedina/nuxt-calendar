export function getErrorCode(error: unknown): string {
  const body = (error as { data?: { data?: { code?: unknown } } } | null)?.data?.data
  return typeof body?.code === 'string' ? body.code : 'unknown'
}

export function formatDate(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(iso))
}

export function initialOf(name: string): string {
  return name.trim().charAt(0).toUpperCase() || '?'
}
