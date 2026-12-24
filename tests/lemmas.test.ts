import { describe, expect, it } from 'vitest'
import { LEMMAS, resolveWord, romanize, TOTAL_LEMMAS, TOTAL_OCCURRENCES } from '../src/lib/lemmas'

const one = (word: string) => {
  const hits = resolveWord(word)
  expect(hits.map(h => h.lemma), word).toHaveLength(1)
  return hits[0].lemma
}

describe('lemma data', () => {
  it('covers the SBLGNT', () => {
    expect(TOTAL_LEMMAS).toBe(5461)
    expect(TOTAL_OCCURRENCES).toBe(137554)
    expect(LEMMAS[0].lemma).toBe('ὁ')
  })
})

describe('resolveWord', () => {
  it('maps inflected forms to one lemma', () => {
    for (const w of ['θεόν', 'θεοῦ', 'θεον', 'theon', 'theos']) expect(one(w)).toBe('θεός')
    for (const w of ['με', 'ἡμεῖς', 'egō', 'hēmeis', 'ego']) expect(one(w)).toBe('ἐγώ')
    for (const w of ['ὑμεῖς', 'su', 'hymeis']) expect(one(w)).toBe('σύ')
    expect(one('estin')).toBe('εἰμί')
    expect(one('duo')).toBe('δύο')
    expect(one('Iēsous')).toBe('Ἰησοῦς')
  })

  it('prefers a dictionary form over another word\'s inflection', () => {
    expect(one('dia')).toBe('διά')
    expect(one('hoti')).toBe('ὅτι')
  })

  it('reports every candidate when ambiguous, and nothing when unknown', () => {
    expect(resolveWord('tis').map(h => h.lemma).sort()).toEqual(['τίς', 'τις'].sort())
    expect(resolveWord('xyzzy')).toEqual([])
    expect(resolveWord('  ')).toEqual([])
  })

  it('transliterates', () => {
    expect(['ἡμέρα', 'πνεῦμα', 'ἄγγελος', 'ῥῆμα'].map(romanize)).toEqual(['hēmera', 'pneuma', 'angelos', 'rhēma'])
  })
})
