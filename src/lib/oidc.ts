// Pocket ID sign-in (website) and access-token checks (MCP). Public clients with PKCE: no secrets.
import { createRemoteJWKSet, jwtVerify, JWTVerifyGetKey } from 'jose'
import { prisma } from './prisma'

const list = (v: string | undefined) => (v ?? '').split(',').map(s => s.trim()).filter(Boolean)

export const oidc = () => ({
  issuer: (process.env.OIDC_ISSUER ?? '').replace(/\/$/, ''),
  webClientId: process.env.OIDC_CLIENT_ID ?? '',
  // Only these Pocket ID users may sign in; nobody else on the provider
  subjects: list(process.env.OIDC_SUBJECTS),
  publicUrl: (process.env.MCP_PUBLIC_URL ?? '').replace(/\/$/, ''),
  mcpClientIds: list(process.env.MCP_CLIENT_IDS),
})

export const webSignInEnabled = () => {
  const c = oidc()
  return !!(c.issuer && c.webClientId && c.subjects.length)
}
export const mcpEnabled = () => {
  const c = oidc()
  return !!(c.issuer && c.publicUrl && c.mcpClientIds.length && c.subjects.length)
}

// The app account for an allowed Pocket ID user: already linked, else same email, else new
export async function accountFor(sub: string, email?: string | null, name?: string | null) {
  if (!oidc().subjects.includes(sub)) return null
  const linked = await prisma.user.findUnique({ where: { oidcSub: sub } })
  if (linked) return linked
  if (!email) return null
  const sameEmail = await prisma.user.findUnique({ where: { email } })
  if (sameEmail) return prisma.user.update({ where: { id: sameEmail.id }, data: { oidcSub: sub } })
  return prisma.user.create({ data: { email, name: name ?? null, passwordHash: '!', oidcSub: sub } })
}

let jwks: JWTVerifyGetKey | undefined

// Returns the Pocket ID user id, or null if the token is not acceptable
export async function verifyAccessToken(token: string, key?: JWTVerifyGetKey): Promise<string | null> {
  if (!mcpEnabled()) return null
  const c = oidc()
  jwks ??= createRemoteJWKSet(new URL(`${c.issuer}/.well-known/jwks.json`), {
    // Cloudflare rejects some default user agents
    headers: { 'user-agent': 'koine-search/1.0' },
  })
  try {
    // The audience must be this server's own address, so ID tokens and other apps' tokens fail
    const { payload } = await jwtVerify(token, key ?? jwks, {
      issuer: c.issuer,
      audience: `${c.publicUrl}/mcp`,
      algorithms: ['RS256'],
      requiredClaims: ['exp', 'sub'],
    })
    if (!c.mcpClientIds.includes(String(payload.client_id))) return null
    return c.subjects.includes(payload.sub!) ? payload.sub! : null
  } catch (error) {
    console.warn('MCP token rejected:', error instanceof Error ? error.message : error)
    return null
  }
}

export const resourceMetadata = () => ({
  resource: `${oidc().publicUrl}/mcp`,
  authorization_servers: [oidc().issuer],
  bearer_methods_supported: ['header'],
})
