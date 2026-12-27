// One-click sign-in for local testing. It skips authentication entirely, so it needs both an explicit
// opt-in and a plain-HTTP site address: a real deployment is HTTPS and can never turn it on.
import { prisma } from './prisma'

export const devLoginEnabled = () =>
  process.env.DEV_LOGIN === 'true' && !!process.env.NEXTAUTH_URL?.startsWith('http://')

// The first account in the local database (usually a copy of a real one), or a new empty one
export async function devUser() {
  if (!devLoginEnabled()) return null
  const user =
    (await prisma.user.findFirst({ orderBy: { createdAt: 'asc' } })) ??
    (await prisma.user.create({ data: { email: 'demo@localhost.test', passwordHash: '!', name: 'Demo' } }))
  return { id: user.id, email: user.email, name: user.name }
}
