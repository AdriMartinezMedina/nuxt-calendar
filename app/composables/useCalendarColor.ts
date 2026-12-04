import type { ApiResponse, CalendarSummaryDTO } from '~~/shared/types/api'

const KEY = 'calendar-colors'
const FALLBACK = '#78716c'

/**
 * Color con el que el usuario ve un calendario (el suyo como miembro), sacado de la lista de
 * calendarios. Guarda su propia copia en caché para no repetir la petición al cambiar de sección;
 * si el calendario no está en ella (recién creado o recién unido), vuelve a pedir la lista.
 */
export function useCalendarColor(calendarId: MaybeRefOrGetter<string>) {
  const { data } = useFetch<ApiResponse<CalendarSummaryDTO[]>>('/api/calendars', {
    key: KEY,
    lazy: true,
    getCachedData: (key, nuxtApp) => {
      const cached = (nuxtApp.payload.data[key] ?? nuxtApp.static.data[key]) as
        ApiResponse<CalendarSummaryDTO[]> | undefined
      return cached?.data.some((item) => item.id === toValue(calendarId)) ? cached : undefined
    },
  })
  return computed(
    () => data.value?.data.find((item) => item.id === toValue(calendarId))?.color ?? FALLBACK,
  )
}
