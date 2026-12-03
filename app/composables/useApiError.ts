/** Devuelve una función que convierte un error de la API en un mensaje traducido. */
export function useApiError() {
  const { t, te } = useI18n()
  return (error: unknown): string => {
    const key = `errors.${getErrorCode(error)}`
    return te(key) ? t(key) : t('errors.unknown')
  }
}
