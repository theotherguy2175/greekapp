import { beforeAll, describe, expect, it } from 'vitest'
import { testDatabase } from './db'

// Same shape as the real note
const NOTE = `Status values: known, learning, review.
## Count log
- 2026-01-02: known 5, learning 1, review 1.

## Known (6)
kai (and); theos, theon (God); ho/hē/to and ton/tēn/to (the, counted as one); egō (I); me (me); hēmeis (we, us)

## Learning (1)
anthrōpos (man)

## Review (1)
dia (through; Cody had it as "but", which is alla or de)

Update 2026-01-03: added to Known: dyo / duo (two). Count now: known 7.

Update 2026-01-04: moved anthrōpos, anthrōpon (man) from Learning to Known. Count now: known 8.

Update 2026-01-05: added to Known: gar (for). Added to Review: meta (with; guessed "then"). Count now: known 9.
`

let t: Awaited<ReturnType<typeof testDatabase>>
let seed: typeof import('../src/lib/seed')
let vocab: typeof import('../src/lib/vocab')

beforeAll(async () => {
  t = await testDatabase()
  seed = await import('../src/lib/seed')
  vocab = await import('../src/lib/vocab')
})

describe('note import', () => {
  it('counts each lemma once and applies update lines in order', async () => {
    const r = await seed.importNote(t.userId, NOTE)
    expect(r.counts).toEqual({ known: 7, learning: 0, review: 2, unseen: 0 })
    expect([r.unknown, r.ambiguous, r.unparsed]).toEqual([[], [], []])
    expect(r.merged.find(m => m.lemma === 'ἐγώ')?.entries).toEqual(['egō', 'me', 'hēmeis'])
    expect(await vocab.getStatus(t.userId, 'ἄνθρωπος')).toBe('known')
    expect(await vocab.getStatus(t.userId, 'διά')).toBe('review')
  })

  it('is safe to repeat and keeps later study unless told to overwrite', async () => {
    const before = await t.prisma.statusEvent.count()
    expect((await seed.importNote(t.userId, NOTE)).changed).toBe(0)
    expect(await t.prisma.statusEvent.count()).toBe(before)

    await vocab.setStatus(t.userId, 'διά', 'known', 'web')
    const again = await seed.importNote(t.userId, NOTE)
    expect(again.changed).toBe(0)
    expect(again.kept).toHaveLength(1)
    expect((await seed.importNote(t.userId, NOTE, { overwrite: true })).changed).toBe(1)
  })

  it('changes nothing on a dry run and reports lines it cannot read', async () => {
    const before = await t.prisma.statusEvent.count()
    const r = await seed.importNote(t.userId, `${NOTE}\nUpdate 2026-01-06: forgot some things.`, { dryRun: true, overwrite: true })
    expect(r.unparsed).toHaveLength(1)
    expect(await t.prisma.statusEvent.count()).toBe(before)
  })
})
