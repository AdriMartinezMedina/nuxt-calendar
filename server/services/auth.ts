import { eq } from 'drizzle-orm'
import type { Db } from '../db'
import { users } from '../db/schema'
import { hashPassword, verifyPassword } from '../utils/password'
import type { SessionUserDTO } from '../../shared/types/api'
import { httpError } from './errors'

const toSessionUser = (user: typeof users.$inferSelect): SessionUserDTO => ({
  id: user.id,
  name: user.name,
  email: user.email,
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

export async function findOrCreateGoogleUser(
  db: Db,
  profile: { googleId: string; email: string; name: string; emailVerified: boolean },
): Promise<SessionUserDTO> {
  const byGoogle = await db.query.users.findFirst({ where: eq(users.googleId, profile.googleId) })
  if (byGoogle) return toSessionUser(byGoogle)

  if (!profile.emailVerified) throw httpError(403, 'email_not_verified', 'Email not verified')
  const email = profile.email.toLowerCase()

  const byEmail = await db.query.users.findFirst({ where: eq(users.email, email) })
  if (byEmail) {
    await db.update(users).set({ googleId: profile.googleId }).where(eq(users.id, byEmail.id))
    return toSessionUser(byEmail)
  }

  const [created] = await db
    .insert(users)
    .values({ email, name: profile.name || email, googleId: profile.googleId })
    .returning()
  return toSessionUser(created!)
}
