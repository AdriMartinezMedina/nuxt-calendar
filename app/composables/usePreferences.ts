import type { AccountDTO, ApiResponse, UserPreferences } from '~~/shared/types/api'
import { resolvePreferences } from '~~/shared/utils/preferences'

/**
 * Preferencias del usuario (tema, colores, vista). Salen de la sesión, así que están disponibles
 * ya en el servidor; sin sesión se usan las predeterminadas. `save` aplica el cambio al momento
 * (optimista), lo guarda en la cuenta y refresca la sesión. Los guardados van en cola para que
 * la sesión final refleje siempre el último cambio.
 */
// Cola compartida por todos los componentes: los guardados (solo en el navegador) van en orden.
let queue: Promise<unknown> = Promise.resolve()

export function usePreferences() {
  const { user, fetch: refreshSession } = useUserSession()
  const pending = useState<Partial<UserPreferences>>('preferences-pending', () => ({}))
  const inFlight = useState('preferences-in-flight', () => 0)

  const preferences = computed<UserPreferences>(() =>
    resolvePreferences({ ...user.value?.preferences, ...pending.value }),
  )

  function save(patch: Partial<UserPreferences>) {
    pending.value = { ...pending.value, ...patch }
    inFlight.value += 1
    const run = queue.then(async () => {
      try {
        await $fetch<ApiResponse<AccountDTO>>('/api/me', {
          method: 'PATCH',
          body: { preferences: patch },
        })
      } finally {
        inFlight.value -= 1
        if (inFlight.value === 0) {
          await refreshSession().catch(() => {})
          pending.value = {}
        }
      }
    })
    queue = run.catch(() => {})
    return run
  }

  return { preferences, save }
}
