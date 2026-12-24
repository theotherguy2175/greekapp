import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { buildServer } from '@/lib/mcp'
import { mcpEnabled, oidc, verifyAccessToken } from '@/lib/oidc'
import { prisma } from '@/lib/prisma'

const MAX_BODY = 500_000

async function handle(request: Request) {
  if (!mcpEnabled()) return new Response('Not found', { status: 404 })
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
  const sub = token ? await verifyAccessToken(token) : null
  if (!sub) {
    const metadata = `${oidc().publicUrl}/.well-known/oauth-protected-resource/mcp`
    return Response.json({ error: 'invalid_token' }, {
      status: 401,
      headers: { 'www-authenticate': `Bearer resource_metadata="${metadata}"` },
    })
  }
  const user = await prisma.user.findUnique({ where: { oidcSub: sub } })
  if (!user) {
    return Response.json({ error: 'Sign in to the website with Pocket ID once, then retry' }, { status: 403 })
  }
  // Stateless: no sessions or server-sent streams to keep open
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } })
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return new Response(null, { status: 413 })

  const server = buildServer(user.id)
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })
  await server.connect(transport)
  try {
    return await transport.handleRequest(request)
  } finally {
    await server.close()
  }
}

export { handle as GET, handle as POST, handle as DELETE }
