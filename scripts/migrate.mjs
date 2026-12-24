// Applies prisma/migrations to the SQLite database at startup, backing it up first.
// Plain JS on purpose: the production image has no Prisma CLI or tsx.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import Database from 'better-sqlite3'

const here = path.dirname(fileURLToPath(import.meta.url))
const BASELINE = '20260726143509_init'

export function findMigrations() {
  const dir = [path.join(here, 'prisma', 'migrations'), path.join(here, '..', 'prisma', 'migrations')]
    .find(d => fs.existsSync(d))
  if (!dir) throw new Error('migrations directory not found')
  return fs.readdirSync(dir)
    .filter(n => fs.existsSync(path.join(dir, n, 'migration.sql')))
    .sort()
    .map(name => ({ name, sql: fs.readFileSync(path.join(dir, name, 'migration.sql'), 'utf-8') }))
}

export async function migrate(dbPath) {
  const db = new Database(dbPath)
  try {
    const hasTable = name => !!db.prepare("select 1 from sqlite_master where type='table' and name=?").get(name)
    const existing = hasTable('User')
    db.exec('create table if not exists _app_migrations (name text primary key, applied_at text not null)')
    const record = db.prepare("insert into _app_migrations values (?, datetime('now'))")
    const applied = () => new Set(db.prepare('select name from _app_migrations').pluck().all())
    // Databases made before this runner (by `prisma db push`) already have the first schema
    if (existing && applied().size === 0) record.run(BASELINE)

    const done = applied()
    const pending = findMigrations().filter(m => !done.has(m.name))
    if (pending.length && existing) {
      const backup = `${dbPath}.bak-${new Date().toISOString().replace(/[:.]/g, '-')}`
      await db.backup(backup)
      console.log(`Database backed up to ${backup}`)
    }
    for (const { name, sql } of pending) {
      db.transaction(() => {
        db.exec(sql)
        record.run(name)
      })()
      console.log(`Applied migration ${name}`)
    }
    return pending.map(m => m.name)
  } finally {
    db.close()
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.argv[2] || process.env.DATABASE_URL || 'file:./dev.db'
  await migrate(url.replace(/^file:/, ''))
}
