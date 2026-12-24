// A throwaway database per test file. Call before importing anything that uses Prisma.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { migrate } from '../scripts/migrate.mjs'

export async function testDatabase() {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'koine-')), 'test.db')
  await migrate(file)
  process.env.DATABASE_URL = `file:${file}`
  const { prisma } = await import('../src/lib/prisma')
  const user = await prisma.user.create({ data: { email: 'student@example.com', passwordHash: '!' } })
  return { prisma, userId: user.id }
}
