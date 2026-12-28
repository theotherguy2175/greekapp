import { describe, expect, it } from 'vitest'
import { searchLemmas } from '@/lib/lemmas'

const found = (q: string) => searchLemmas(q).map(l => l.lemma)

describe('searchLemmas', () => {
  it('finds whole words in any form first', () => {
    expect(found('θεόν')[0]).toBe('θεός')
    expect(found('logos')[0]).toBe('λόγος')
  })
  it('finds words from their first letters', () => {
    expect(found('log')).toContain('λόγος')
    expect(found('λογ')).toContain('λόγος')
  })
  it('finds words by English meaning', () => {
    expect(found('love')).toContain('ἀγάπη')
    expect(found('god')).toContain('θεός')
  })
  it('returns nothing for blank or nonsense input', () => {
    expect(found('  ')).toEqual([])
    expect(found('qqqqzz')).toEqual([])
    expect(found('(')).toEqual([])
  })
})
