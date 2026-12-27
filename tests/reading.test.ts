import { beforeAll, describe, expect, it } from 'vitest'
import { describeTag } from '../src/lib/parsing'
import { testDatabase } from './db'

let t: Awaited<ReturnType<typeof testDatabase>>
let vocab: typeof import('../src/lib/vocab')
let reading: typeof import('../src/lib/reading')

beforeAll(async () => {
  t = await testDatabase()
  vocab = await import('../src/lib/vocab')
  reading = await import('../src/lib/reading')
  // Every word of John 1:1 but θεός
  for (const w of ['ἐν', 'ἀρχή', 'εἰμί', 'ὁ', 'λόγος', 'καί', 'πρός']) await vocab.setStatus(t.userId, w, 'known', 'web')
  await vocab.setStatus(t.userId, 'θεός', 'learning', 'web')
})

const find = async (options: Parameters<typeof reading.suggestVerses>[1]) => {
  const r = await reading.suggestVerses(t.userId, { book: 'John', limit: 2000, ...options })
  return { ...r, john11: r.verses.find(v => v.ref === 'John 1:1') }
}

describe('suggestVerses', () => {
  it('puts a verse in the band for the share of words known', async () => {
    // 15 of 17 words known = 88% (θεός appears twice)
    expect((await find({ level: 'comfortable' })).john11?.knownPercent).toBe(88)
    expect((await find({ level: 'easy' })).john11).toBeUndefined()
    expect((await find({ level: 'stretch' })).john11).toBeUndefined()
  })

  it('can count words being studied as known', async () => {
    expect((await find({ level: 'easy', countStudying: true })).john11?.knownPercent).toBe(100)
  })

  it('limits to verses with the words in focus', async () => {
    const learning = await find({ level: 'any', focus: 'learning' })
    expect(learning.verses.every(v => v.words.some(w => w.lemma === 'θεός'))).toBe(true)
    const picked = await find({ level: 'any', focus: 'words', words: ['ἀγάπη'] })
    expect(picked.total).toBeGreaterThan(0)
    expect(picked.verses.every(v => v.words.some(w => w.lemma === 'ἀγάπη'))).toBe(true)
    expect((await find({ level: 'any', focus: 'words', words: [] })).total).toBe(0)
    expect((await find({ level: 'any', focus: 'review' })).total).toBe(0)
  })

  it('can limit to a section of books', async () => {
    const r = await reading.suggestVerses(t.userId, { book: 'Gospels', level: 'any', limit: 10000 })
    const found = new Set(r.verses.map(v => v.ref.replace(/ \d+:\d+$/, '')))
    expect([...found].sort()).toEqual(['John', 'Luke', 'Mark', 'Matthew'])
  })

  it('describes each word and carries both translations', async () => {
    const [v] = await reading.readAround(t.userId, reading.findVerse('john 1:1'), 0)
    expect(v.words.map(w => w.translit).slice(0, 5).join(' ')).toBe('en archē ēn ho logos,')
    expect(v.words[1].parsing).toBe('noun, dative, singular, feminine')
    expect(v.words[2].parsing).toBe('verb, 3rd person, imperfect, active, indicative, singular')
    expect(v.words.map(w => w.english).slice(0, 5)).toEqual(['In [the]', 'beginning', 'was', 'the', 'Word'])
    expect(v.words.every(w => w.status)).toBe(true)
    expect(v.blb).toContain('the Word was God')
    expect(v.asv).toContain('the Word was God')
    expect(describeTag('V--PAPNSM-')).toBe('verb, present, active, participle, nominative, singular, masculine')
  })

  it('keeps surrounding verses inside the book and rejects bad references', async () => {
    const around = await reading.readAround(t.userId, reading.findVerse('Mark 1:1'), 2)
    expect(around.map(v => v.ref)).toEqual(['Mark 1:1', 'Mark 1:2', 'Mark 1:3'])
    expect(await reading.readAround(t.userId, reading.findVerse('John 99:1'))).toEqual([])
  })
})
