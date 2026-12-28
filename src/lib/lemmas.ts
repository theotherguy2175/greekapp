// Every New Testament lemma with its frequency (data/lemmas.json, from MorphGNT, CC BY-SA 3.0),
// and matching of typed words (any form, Greek or transliterated) to their lemma.
import lemmaData from '../../data/lemmas.json'
import { accentKey, formKey } from './lexicon/transliteration'

export interface Lemma {
  lemma: string
  count: number
  rank: number
  strongsId: string
  gloss: string
}

type Row = [lemma: string, count: number, strongsId: string, gloss: string, forms: string[]]
const rows = lemmaData as unknown as Row[]

export const LEMMAS: Lemma[] = rows.map(([lemma, count, strongsId, gloss], i) => ({
  lemma, count, strongsId, gloss, rank: i + 1,
}))
export const TOTAL_LEMMAS = LEMMAS.length
export const TOTAL_OCCURRENCES = LEMMAS.reduce((n, l) => n + l.count, 0)

const byName = new Map(LEMMAS.map(l => [l.lemma, l]))
export const getLemma = (name: string) => byName.get(name.normalize('NFC'))

const LATIN: Record<string, string> = {
  α: 'a', β: 'b', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'ē', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm',
  ν: 'n', ξ: 'x', ο: 'o', π: 'p', ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'y', φ: 'ph', χ: 'ch', ψ: 'ps', ω: 'ō',
}

// Scholarly transliteration: ἡμέρα -> hēmera, πνεῦμα -> pneuma, ἄγγελος -> angelos
export function romanize(greek: string): string {
  const chars = greek.normalize('NFD').toLowerCase()
  const rough = chars.includes('̔')
  const bare = chars.replace(/\p{M}/gu, '')
  let out = ''
  for (let i = 0; i < bare.length; i++) {
    const c = bare[i]
    if (c === 'γ' && 'γκξχ'.includes(bare[i + 1] ?? '-')) out += 'n'
    else if (c === 'υ' && 'αεοηω'.includes(bare[i - 1] ?? '-')) out += 'u'
    else out += LATIN[c] ?? ''
  }
  if (rough) out = out.startsWith('r') ? `rh${out.slice(1)}` : `h${out}`
  return out.normalize('NFC')
}

// Ignore vowel length and the u/y choice
const loose = (latin: string) => latin.normalize('NFD').replace(/\p{M}/gu, '').replace(/y/g, 'u')

type Index = Map<string, Set<string>>
const add = (index: Index, key: string, lemma: string) => {
  if (!key) return
  const hit = index.get(key)
  if (hit) hit.add(lemma)
  else index.set(key, new Set([lemma]))
}

// Tried in order: a dictionary form beats an inflected form, and exact beats approximate
let indexes: { greek: Index[]; latin: Index[] } | undefined

function build() {
  const make = () => new Map<string, Set<string>>() as Index
  const greek = [make(), make(), make(), make()]
  const latin = [make(), make(), make(), make()]
  for (const [lemma, , , , forms] of rows) {
    add(greek[0], accentKey(lemma), lemma)
    add(greek[2], formKey(lemma), lemma)
    add(latin[0], romanize(lemma), lemma)
    add(latin[2], loose(romanize(lemma)), lemma)
    for (const form of forms) {
      add(greek[1], form, lemma)
      add(greek[3], formKey(form), lemma)
      add(latin[1], romanize(form), lemma)
      add(latin[3], loose(romanize(form)), lemma)
    }
  }
  return { greek, latin }
}

// Lemmas a single word could belong to (empty if unknown, several if ambiguous)
export function resolveWord(word: string): Lemma[] {
  indexes ??= build()
  const text = word.trim().normalize('NFC').toLowerCase()
  if (!text) return []
  const isGreek = /\p{Script=Greek}/u.test(text)
  const keys = isGreek
    ? [accentKey(text), accentKey(text), formKey(text), formKey(text)]
    : [text, text, loose(text), loose(text)]
  const tiers = isGreek ? indexes.greek : indexes.latin
  for (let i = 0; i < tiers.length; i++) {
    const hit = tiers[i].get(keys[i])
    if (hit) return [...hit].map(l => byName.get(l)!).sort((a, b) => b.count - a.count)
  }
  return []
}

// The lemma behind a dictionary entry, preferring the one spelled like the entry
export function lemmaForStrongs(strongsId: string, greek?: string): Lemma | undefined {
  const all = LEMMAS.filter(l => l.strongsId === strongsId)
  return all.find(l => greek && accentKey(l.lemma) === accentKey(greek)) ?? all[0]
}

let searchable: { lemma: Lemma; greek: string; latin: string; gloss: string }[] | undefined

// For search boxes: whole words in any form first, then words that start that way, then English meanings.
// Unlike resolveWord this is allowed to guess, so never use it to change a status.
export function searchLemmas(query: string): Lemma[] {
  const text = query.trim().normalize('NFC').toLowerCase()
  if (!text) return []
  searchable ??= LEMMAS.map(l => ({
    lemma: l, greek: formKey(l.lemma), latin: loose(romanize(l.lemma)), gloss: l.gloss.toLowerCase(),
  }))
  const hits = new Set(resolveWord(text))
  if (/\p{Script=Greek}/u.test(text)) {
    const key = formKey(text)
    for (const s of searchable) if (s.greek.startsWith(key)) hits.add(s.lemma)
  } else {
    const key = loose(text)
    for (const s of searchable) if (s.latin.startsWith(key)) hits.add(s.lemma)
    if (text.length > 1) {
      const word = new RegExp(`\\b${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)
      for (const s of searchable) if (word.test(s.gloss)) hits.add(s.lemma)
    }
  }
  return [...hits]
}
