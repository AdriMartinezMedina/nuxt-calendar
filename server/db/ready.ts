/**
 * Promesa de "BD lista": las migraciones se aplican en un plugin al arrancar, pero Nitro empieza a
 * aceptar peticiones antes de que terminen. El middleware db-ready espera a esta promesa.
 */
let ready: Promise<void> = Promise.resolve()

export function setDbReady(promise: Promise<void>) {
  ready = promise
}

export function whenDbReady() {
  return ready
}
