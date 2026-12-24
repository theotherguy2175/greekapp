import { beforeAll, describe, expect, it } from 'vitest'
import { testDatabase } from './db'

let t: Awaited<ReturnType<typeof testDatabase>>
let vocab: typeof import('../src/lib/vocab')
let cards: typeof import('../src/lib/cards')

beforeAll(async () => {
  t = await testDatabase()
  vocab = await import('../src/lib/vocab')
  cards = await import('../src/lib/cards')
})

const DAY = 24 * 60 * 60 * 1000

describe('stats and history', () => {
  it('counts known words, coverage and a point per day', async () => {
    await vocab.setStatus(t.userId, 'καί', 'known', 'web', new Date('2026-01-01T12:00:00Z'))
    await vocab.setStatus(t.userId, 'δέ', 'learning', 'web', new Date('2026-01-01T13:00:00Z'))
    await vocab.setStatus(t.userId, 'δέ', 'known', 'web', new Date('2026-01-02T12:00:00Z'))
    await vocab.setStatus(t.userId, 'καί', 'unseen', 'web', new Date('2026-01-03T12:00:00Z'))

    const s = await vocab.getStats(t.userId)
    expect([s.known, s.learning, s.unseen]).toEqual([1, 0, 5460])
    expect(s.coveredOccurrences).toBe(2766)
    expect(s.coveragePercent).toBe(2.01)

    const h = await vocab.getHistory(t.userId)
    expect(h.map(p => [p.date, p.known, p.learning])).toEqual([
      ['2026-01-01', 1, 1], ['2026-01-02', 2, 0], ['2026-01-03', 1, 0],
    ])
  })

  it('rejects words that are not lemmas and reports ambiguity', async () => {
    await expect(vocab.setStatus(t.userId, 'θεόν', 'known', 'web')).rejects.toThrow()
    const r = await vocab.setWords(t.userId, ['theon', 'tis', 'xyzzy'], 'known', 'mcp')
    expect(r.updated).toEqual(['θεός'])
    expect(r.unknown).toEqual(['xyzzy'])
    expect(r.ambiguous[0].word).toBe('tis')
  })

  it('filters the vocabulary list by status', async () => {
    const known = await vocab.listVocabulary(t.userId, { status: 'known' })
    expect(known.words.map(w => w.lemma).sort()).toEqual(['δέ', 'θεός'].sort())
    expect((await vocab.listVocabulary(t.userId, { limit: 2 })).words[0].lemma).toBe('ὁ')
  })
})

describe('flashcards', () => {
  it('creates, edits, deletes and links cards to lemmas', async () => {
    const card = await cards.createCard(t.userId, { front: 'θεόν', back: 'God' })
    expect(card.lemma).toBe('θεός')
    expect((await cards.updateCard(t.userId, card.id, { back: 'god' })).back).toBe('god')
    await expect(cards.updateCard('someone-else', card.id, { back: 'x' })).rejects.toThrow('Not found')
    await cards.deleteCard(t.userId, card.id)
    expect(await cards.listCards(t.userId)).toHaveLength(0)
    await expect(cards.createCard(t.userId, { front: ' ', back: 'x' })).rejects.toThrow('required')
  })

  it('links a card from before word tracking when it is first reviewed', async () => {
    const old = await t.prisma.flashcard.create({
      data: { userId: t.userId, front: 'ἀγάπη', back: 'love', strongsId: 'G26', greekWord: 'ἀγάπη' },
    })
    const r = await cards.reviewCard(t.userId, old.id, 1)
    expect([r.card.lemma, r.vocabStatus]).toEqual(['ἀγάπη', 'review'])
    await cards.deleteCard(t.userId, old.id)
    await t.prisma.reviewLog.deleteMany()
  })

  it('schedules further out on success and drives word status', async () => {
    const card = await cards.createCard(t.userId, { front: 'λόγος', back: 'word' })
    const start = new Date('2026-02-01T12:00:00Z')
    const first = await cards.reviewCard(t.userId, card.id, 3, start)
    expect(first.vocabStatus).toBe('learning')
    expect(first.card.due!.getTime()).toBeGreaterThan(start.getTime())

    // Again the same day: not yet "recalled cold"
    const same = await cards.reviewCard(t.userId, card.id, 3, new Date(start.getTime() + 60_000))
    expect(same.vocabStatus).toBe('learning')

    const later = new Date(start.getTime() + 2 * DAY)
    const next = await cards.reviewCard(t.userId, card.id, 3, later)
    expect(next.vocabStatus).toBe('known')
    expect(next.card.due!.getTime() - later.getTime()).toBeGreaterThan(DAY)

    const miss = await cards.reviewCard(t.userId, card.id, 1, new Date(later.getTime() + 10 * DAY))
    expect(miss.vocabStatus).toBe('review')
    expect(miss.card.lapses).toBeGreaterThan(0)
    expect(await t.prisma.reviewLog.count()).toBe(4)
    await expect(cards.reviewCard(t.userId, card.id, 9)).rejects.toThrow('Rating')
  })
})
