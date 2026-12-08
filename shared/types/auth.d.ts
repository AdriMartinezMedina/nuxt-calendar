import type { UserPreferences } from './api'

declare module '#auth-utils' {
  interface User {
    id: string
    name: string
    email: string
    preferences?: UserPreferences
    /** Recalculado desde la base de datos en cada lectura de la sesión (server/plugins/session-admin). */
    isAdmin?: boolean
  }
}

export {}
