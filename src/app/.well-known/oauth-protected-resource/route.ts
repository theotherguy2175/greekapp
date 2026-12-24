import { mcpEnabled, resourceMetadata } from '@/lib/oidc'

export const dynamic = 'force-dynamic'

export function GET() {
  if (!mcpEnabled()) return new Response('Not found', { status: 404 })
  return Response.json(resourceMetadata(), { headers: { 'access-control-allow-origin': '*' } })
}
