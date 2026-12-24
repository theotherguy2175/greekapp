import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import { describe, expect, it } from 'vitest'
import { findMigrations, migrate } from '../scripts/migrate.mjs'

describe('migrate', () => {
  it('upgrades the current production database without losing data', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'koine-old-'))
    const file = path.join(dir, 'prod.db')
    const old = new Database(file)
    // As made by `prisma db push`: first schema, no migration records
    old.exec(findMigrations()[0].sql)
    old.exec(`insert into User values ('u1','a@example.com','hash','A',datetime('now'),datetime('now'));
      insert into Flashcard (id,userId,front,back,known,reviewCount,updatedAt)
      values ('c1','u1','θεός','God',1,3,datetime('now'))`)
    old.close()

    expect(await migrate(file)).toEqual(['20261223000000_vocab'])
    expect(await migrate(file)).toEqual([])

    const db = new Database(file, { readonly: true })
    expect(db.prepare('select front, known, reviewCount, reps, due from Flashcard').get())
      .toEqual({ front: 'θεός', known: 1, reviewCount: 3, reps: 0, due: null })
    db.close()
    expect(fs.readdirSync(dir).filter(f => f.includes('.bak-'))).toHaveLength(1)
  })
})
