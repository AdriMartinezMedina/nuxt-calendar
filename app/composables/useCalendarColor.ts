import type { ApiResponse, CalendarSummaryDTO } from '~~/shared/types/api'

export const CALENDARS_KEY = 'calendars'
const FALLBACK = '#78716c'

/**
 * Color con el que el usuario ve un calendario (el suyo como miembro), sacado de la lista de
 * calendarios. Reutiliza la caché de esa lista: no repite la petición al cambiar de sección.
 */
export function useCalendarColor(calendarId: MaybeRefOrGetter<string>) {
  const { data } = useFetch<ApiResponse<CalendarSummaryDTO[]>>('/api/calendars', {
    key: CALENDARS_KEY,
    lazy: true,
    getCachedData: (key, nuxtApp) => nuxtApp.payload.data[key] ?? nuxtApp.static.data[key],
  })
  return computed(
    () => data.value?.data.find((item) => item.id === toValue(calendarId))?.color ?? FALLBACK,
  )
}
