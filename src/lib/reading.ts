// Finds New Testament verses that suit what the user knows (data/verses.json)
import fs from 'node:fs'
import path from 'node:path'
import { LEMMAS, getLemma, romanize } from './lemmas'
import { describeTag } from './parsing'
import { statusMap, Status } from './vocab'

type Word = [text: string, lemma: number, tag: string, english: string]
type Verse = [book: number, chapter: number, verse: number, words: Word[], blb: string, asv: string]

type Corpus = { books: string[]; verses: Verse[] }
let cache: Corpus | undefined
const corpus = (): Corpus =>
  (cache ??= JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'verses.json'), 'utf-8')))

export const books = () => corpus().books

// Groups of books that can be chosen like a single book, as [first, last] positions in books()
const SECTIONS: Record<string, [number, number]> = {
  Gospels: [0, 3],
  "Paul's letters": [5, 17],
  'General letters': [18, 25],
}
export const sections = () => Object.keys(SECTIONS)

// Bands of the share of a verse's words that are known, so each level offers different verses
export const LEVELS = {
  easy: [0.9, 1],
  comfortable: [0.8, 0.9],
  stretch: [0.7, 0.8],
  challenge: [0.5, 0.7],
  any: [0, 1],
} as const
export type Level = keyof typeof LEVELS
export const FOCUSES = ['none', 'learning', 'review', 'studying', 'words'] as const
export type Focus = (typeof FOCUSES)[number]

export interface SuggestOptions {
  level?: Level
  focus?: Focus
  words?: string[] // lemmas, for focus "words"
  countStudying?: boolean // treat learning and review words as known
  book?: string
  limit?: number
  offset?: number
}

const MIN_WORDS = 3

function render(index: number, statuses: Map<string, Status>) {
  const { books, verses } = corpus()
  const [book, chapter, verse, words, blb, asv] = verses[index]
  return {
    index,
    ref: `${books[book]} ${chapter}:${verse}`,
    words: words.map(([text, lemmaAt, tag, english]) => {
      const { lemma, gloss, count, strongsId } = LEMMAS[lemmaAt]
      // Transliteration keeps the punctuation that follows the word
      const punctuation = text.match(/[.,;·:!?)\]»”"]+$/)?.[0] ?? ''
      return {
        text,
        english,
        translit: romanize(text) + punctuation.replace('·', ':').replace(';', '?'),
        lemma,
        gloss,
        count,
        strongsId,
        parsing: describeTag(tag),
        status: statuses.get(lemma) ?? ('unseen' as Status),
      }
    }),
    blb,
    asv,
  }
}

export async function suggestVerses(userId: string, options: SuggestOptions = {}) {
  const { level = 'comfortable', focus = 'none', countStudying = false, book, limit = 10, offset = 0 } = options
  const statuses = await statusMap(userId)
  const known = new Set<string>()
  const targets = new Set<string>()
  for (const [lemma, status] of statuses) {
    if (status === 'known' || (countStudying && status !== 'unseen')) known.add(lemma)
    if (focus === status || (focus === 'studying' && (status === 'learning' || status === 'review'))) targets.add(lemma)
  }
  if (focus === 'words') {
    for (const word of options.words ?? []) {
      const hit = getLemma(word)
      if (hit) targets.add(hit.lemma)
    }
  }
  const [min, max] = LEVELS[level]
  const { books, verses } = corpus()
  const at = book ? books.indexOf(book) : -1
  const [first, last] = (book && SECTIONS[book]) || (at >= 0 ? [at, at] : [0, books.length - 1])
  const hits: { index: number; share: number; length: number; targets: number }[] = []
  for (let index = 0; index < verses.length; index++) {
    const [b, , , words] = verses[index]
    if (b < first || b > last || words.length < MIN_WORDS) continue
    let knownCount = 0
    const found = new Set<string>()
    for (const [, lemmaAt] of words) {
      const { lemma } = LEMMAS[lemmaAt]
      if (known.has(lemma)) knownCount++
      if (targets.has(lemma)) found.add(lemma)
    }
    const share = knownCount / words.length
    // Bands include their lower bound; only the top band includes 100%
    if (share < min || (max < 1 ? share >= max : share > max)) continue
    if (focus !== 'none' && found.size === 0) continue
    hits.push({ index, share, length: words.length, targets: found.size })
  }
  // Most target words first, then easiest, then longest (more to read)
  hits.sort((a, b) => b.targets - a.targets || b.share - a.share || b.length - a.length || a.index - b.index)
  return {
    total: hits.length,
    verses: hits.slice(offset, offset + limit).map(h => ({
      ...render(h.index, statuses),
      knownPercent: Math.round(h.share * 100),
    })),
  }
}

// The verses around one, stopping at the edges of its book
export async function readAround(userId: string, index: number, radius = 3) {
  const { verses } = corpus()
  if (!Number.isInteger(index) || !verses[index]) return []
  const statuses = await statusMap(userId)
  const out = []
  for (let i = Math.max(index - radius, 0); i <= Math.min(index + radius, verses.length - 1); i++) {
    if (verses[i][0] === verses[index][0]) out.push(render(i, statuses))
  }
  return out
}

// "John 3:16" -> position, or -1
export function findVerse(reference: string): number {
  const m = reference.trim().match(/^(.+?)\s+(\d+):(\d+)$/)
  if (!m) return -1
  const { books, verses } = corpus()
  const book = books.findIndex(b => b.toLowerCase() === m[1].toLowerCase())
  return verses.findIndex(v => v[0] === book && v[1] === +m[2] && v[2] === +m[3])
}
