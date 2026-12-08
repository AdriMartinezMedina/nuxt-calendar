import type { UserPreferences } from './api'

declare module '#auth-utils' {
  interface User {
    id: string
    name: string
    email: string
    preferences?: UserPreferences
  }
}

export {}
