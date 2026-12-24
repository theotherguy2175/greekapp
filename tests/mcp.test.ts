import { exportJWK, generateKeyPair, createLocalJWKSet, SignJWT, JWTVerifyGetKey } from 'jose'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { testDatabase } from './db'

const ISSUER = 'https://id.example.test'
const URL_ = 'https://koine.example.test'
const state = vi.hoisted(() => ({ jwks: undefined as unknown }))

// Verify against a local key instead of fetching the issuer's
vi.mock('jose', async importOriginal => {
  const jose = await importOriginal<typeof import('jose')>()
  return { ...jose, createRemoteJWKSet: () => (...args: Parameters<JWTVerifyGetKey>) => (state.jwks as JWTVerifyGetKey)(...args) }
})

let t: Awaited<ReturnType<typeof testDatabase>>
let route: typeof import('../src/app/mcp/route')
let oidc: typeof import('../src/lib/oidc')
let key: CryptoKey

const token = (claims: Record<string, unknown> = {}, { signer = key, exp = '5m' } = {}) =>
  new SignJWT({ client_id: 'chat', ...claims })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setIssuer((claims.iss as string) ?? ISSUER)
    .setAudience((claims.aud as string) ?? `${URL_}/mcp`)
    .setSubject((claims.sub as string) ?? 'me')
    .setExpirationTime(exp)
    .sign(signer)

const post = (bearer: string | null, body: unknown) =>
  route.POST(new Request(`${URL_}/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      ...(bearer && { authorization: `Bearer ${bearer}` }),
    },
    body: JSON.stringify(body),
  }))

const call = async (name: string, args: Record<string, unknown> = {}) => {
  const res = await post(await token(), { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })
  expect(res.status).toBe(200)
  const { result } = await res.json()
  return { isError: result.isError, data: result.isError ? result.content[0].text : JSON.parse(result.content[0].text) }
}

beforeAll(async () => {
  Object.assign(process.env, { OIDC_ISSUER: ISSUER, OIDC_SUBJECTS: 'me', MCP_PUBLIC_URL: URL_, MCP_CLIENT_IDS: 'chat' })
  const pair = await generateKeyPair('RS256')
  key = pair.privateKey
  state.jwks = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'RS256' }] })
  t = await testDatabase()
  await t.prisma.user.update({ where: { id: t.userId }, data: { oidcSub: 'me' } })
  route = await import('../src/app/mcp/route')
  oidc = await import('../src/lib/oidc')
})

describe('MCP authentication', () => {
  const list = { jsonrpc: '2.0', id: 1, method: 'tools/list' }

  it('challenges requests without a token', async () => {
    const res = await post(null, list)
    expect(res.status).toBe(401)
    expect(res.headers.get('www-authenticate')).toContain(`${URL_}/.well-known/oauth-protected-resource/mcp`)
  })

  it('rejects wrong audience, client, user, issuer, key and expired tokens', async () => {
    const other = (await generateKeyPair('RS256')).privateKey
    const bad = [
      await token({ aud: 'chat' }),
      await token({ client_id: 'another-app' }),
      await token({ sub: 'someone-else' }),
      await token({ iss: 'https://evil.example.test' }),
      await token({}, { signer: other }),
      await token({}, { exp: '-1m' }),
      'not-a-token',
    ]
    for (const b of bad) expect((await post(b, list)).status).toBe(401)
  })

  it('only lets allowed Pocket ID users get an account', async () => {
    expect(await oidc.accountFor('someone-else', 'x@example.com')).toBeNull()
    expect((await oidc.accountFor('me', 'student@example.com'))?.id).toBe(t.userId)
  })
})

describe('MCP tools', () => {
  it('lists the tools', async () => {
    const res = await post(await token(), { jsonrpc: '2.0', id: 1, method: 'tools/list' })
    const names = (await res.json()).result.tools.map((x: { name: string }) => x.name)
    expect(names).toEqual(expect.arrayContaining(
      ['set_word_status', 'get_stats', 'get_history', 'create_flashcard', 'review_flashcard', 'delete_flashcard']))
  })

  it('records words and flashcards', async () => {
    expect((await call('set_word_status', { words: ['theon'], status: 'known' })).data.updated).toEqual(['θεός'])
    expect((await call('get_stats')).data.known).toBe(1)
    const card = (await call('create_flashcard', { front: 'λόγος', back: 'word' })).data
    expect((await call('review_flashcard', { id: card.id, rating: 'good' })).data.vocabStatus).toBe('learning')
    expect((await call('delete_flashcard', { id: card.id })).data.deleted).toBe(card.id)
    expect((await call('delete_flashcard', { id: card.id })).isError).toBe(true)
  })
})
