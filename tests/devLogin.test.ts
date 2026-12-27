import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { testDatabase } from './db'

let t: Awaited<ReturnType<typeof testDatabase>>
let dev: typeof import('../src/lib/devLogin')

beforeAll(async () => {
  t = await testDatabase()
  dev = await import('../src/lib/devLogin')
})
afterEach(() => vi.unstubAllEnvs())

const env = (flag: string, url: string) => {
  vi.stubEnv('DEV_LOGIN', flag)
  vi.stubEnv('NEXTAUTH_URL', url)
}

describe('demo sign-in', () => {
  it.each([
    ['', 'http://localhost:3000'],
    ['false', 'http://localhost:3000'],
    ['true', 'https://koine.example.com'],
    ['true', ''],
  ])('stays off with DEV_LOGIN=%j and NEXTAUTH_URL=%j', async (flag, url) => {
    env(flag, url)
    expect(dev.devLoginEnabled()).toBe(false)
    expect(await dev.devUser()).toBeNull()
  })

  it('signs in the existing account when switched on over plain HTTP', async () => {
    env('true', 'http://10.0.0.1:50000')
    expect((await dev.devUser())?.id).toBe(t.userId)
  })
})
