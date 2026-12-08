import { eq } from 'drizzle-orm'
import type { Db } from '../db'
import { users } from '../db/schema'
import { hashPassword, verifyPassword } from '../utils/password'
import type { SessionUserDTO } from '../../shared/types/api'
import { resolvePreferences } from '../../shared/utils/preferences'
import { httpError } from './errors'

export const toSessionUser = (user: typeof users.$inferSelect): SessionUserDTO => ({
  id: user.id,
  name: user.name,
  email: user.email,
  preferences: resolvePreferences(user.preferences),
})

// Hash ficticio: iguala el tiempo de respuesta cuando el usuario no existe.
const DUMMY_HASH = 'scrypt$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64')

export async function registerUser(
  db: Db,
  input: { name: string; email: string; password: string },
): Promise<SessionUserDTO> {
  const email = input.email.toLowerCase()
  const existing = await db.query.users.findFirst({ where: eq(users.email, email) })
  if (existing) throw httpError(409, 'email_taken', 'Email already registered')

  const [user] = await db
    .insert(users)
    .values({ email, name: input.name, passwordHash: await hashPassword(input.password) })
    .returning()
  return toSessionUser(user!)
}

export async function verifyCredentials(
  db: Db,
  email: string,
  password: string,
): Promise<SessionUserDTO> {
  const user = await db.query.users.findFirst({ where: eq(users.email, email.toLowerCase()) })
  const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH)
  if (!user || !user.passwordHash || !valid) {
    throw httpError(401, 'invalid_credentials', 'Invalid credentials')
  }
  return toSessionUser(user)
}

export type OAuthProvider = 'google' | 'apple'

const providerColumn = { google: users.googleId, apple: users.appleId } as const
const providerField = { google: 'googleId', apple: 'appleId' } as const

/**
 * Inicio de sesión con un proveedor externo. Busca por su identificador; si no existe, enlaza
 * con la cuenta del mismo email (solo si el proveedor lo ha verificado) o crea una nueva.
 */
export async function findOrCreateOAuthUser(
  db: Db,
  provider: OAuthProvider,
  profile: { providerId: string; email: string; name: string; emailVerified: boolean },
): Promise<SessionUserDTO> {
  const byProvider = await db.query.users.findFirst({
    where: eq(providerColumn[provider], profile.providerId),
  })
  if (byProvider) return toSessionUser(byProvider)

  if (!profile.emailVerified || !profile.email) {
    throw httpError(403, 'email_not_verified', 'Email not verified')
  }
  const email = profile.email.toLowerCase()

  const byEmail = await db.query.users.findFirst({ where: eq(users.email, email) })
  if (byEmail) {
    const [linked] = await db
      .update(users)
      .set({ [providerField[provider]]: profile.providerId })
      .where(eq(users.id, byEmail.id))
      .returning()
    return toSessionUser(linked!)
  }

  const [created] = await db
    .insert(users)
    .values({
      email,
      name: profile.name.trim() || email.split('@')[0]!,
      [providerField[provider]]: profile.providerId,
    })
    .returning()
  return toSessionUser(created!)
}

export function findOrCreateGoogleUser(
  db: Db,
  profile: { googleId: string; email: string; name: string; emailVerified: boolean },
): Promise<SessionUserDTO> {
  return findOrCreateOAuthUser(db, 'google', {
    providerId: profile.googleId,
    email: profile.email,
    name: profile.name,
    emailVerified: profile.emailVerified,
  })
}
