import Fuse from 'fuse.js'
import { LexiconEntry, SearchResult, Spelling } from '@/types/lexicon'
import { normalizeTranslit, greekToTranslit, stripDiacritics, formKey, accentKey } from './transliteration'
import { describeGrammar } from './grammar'
import formsData from '../../../data/forms.json'
import spellingsData from '../../../data/spellings.json'

function isGreekInput(text: string): boolean {
  return /[Ͱ-Ͽἀ-῿]/.test(text)
}

let entries: LexiconEntry[] = []
let bareTranslitMap: Map<LexiconEntry, string> = new Map()
let stemIndex: Map<string, LexiconEntry[]> = new Map()
let fuseIndex: Fuse<LexiconEntry>

// Every word form in the Greek NT, keyed by accent-free Greek (see scripts/prepare-forms.ts)
type Form = [form: string, strongsId: string, grammar: string, count: number]
const FORMS = formsData as unknown as Record<string, Form[]>

// Spelling notes (see scripts/prepare-spellings.ts)
const SPELLINGS = spellingsData as unknown as { groups: Spelling[]; index: Record<string, number> }

// Latin spelling -> Greek form keys, so "ouk" finds οὐκ
let translitForms: Map<string, string[]> = new Map()

// Common Greek inflectional endings (transliterated), longest first
// Covers nouns (all declensions), verbs (present/aorist/etc), adjectives
const INFLECTION_SUFFIXES = [
  // Verb endings
  'omenoi', 'omenon', 'omenos', 'omene', 'ontai', 'ousin', 'onton',
  'oumen', 'ontes', 'ousai', 'menos', 'menon', 'menen', 'menoi',
  'omai', 'omen', 'onte', 'ousi', 'ethe', 'amen', 'anto',
  'eis', 'ein', 'ete', 'eto', 'omen', 'osi',
  'on', 'ou', 'oi', 'os', 'en', 'es', 'ei', 'as', 'an',
  'e', 'a', 'i', 'o',
  // Noun/adjective case endings
  'ous', 'ois', 'ais', 'ous', 'oon', 'ion',
  'ou', 'on', 'oi', 'os', 'es', 'as', 'en', 'ai',
]

function getStemCandidates(query: string): string[] {
  const stems: string[] = []
  for (const suffix of INFLECTION_SUFFIXES) {
    if (query.length > suffix.length + 1 && query.endsWith(suffix)) {
      stems.push(query.slice(0, -suffix.length))
    }
  }
  return [...new Set(stems)]
}

let strongsMap: Map<string, LexiconEntry> = new Map()

export function initializeSearch(data: LexiconEntry[]) {
  entries = data
  bareTranslitMap = new Map()
  stemIndex = new Map()
  strongsMap = new Map()

  for (const entry of entries) {
    bareTranslitMap.set(entry, greekToTranslit(entry.greekBare))
    strongsMap.set(entry.strongsId, entry)

    // Index stems for reverse lookup: strip endings from lemmas
    const translit = entry.transliteration
    // Add the full transliteration
    addToStemIndex(translit, entry)
    // Add stems of the lemma itself (so inflected queries can match)
    for (const suffix of INFLECTION_SUFFIXES) {
      if (translit.length > suffix.length + 1 && translit.endsWith(suffix)) {
        addToStemIndex(translit.slice(0, -suffix.length), entry)
      }
    }
  }

  translitForms = new Map()
  for (const [key, forms] of Object.entries(FORMS)) {
    const latin = greekToTranslit(key)
    const spellings = [latin]
    // Rough breathing is often typed as a leading "h"
    if (forms.some(([form]) => form.normalize('NFD').includes('\u0314'))) spellings.push('h' + latin)
    for (const spelling of spellings) {
      translitForms.set(spelling, [...(translitForms.get(spelling) ?? []), key])
    }
  }

  fuseIndex = new Fuse(entries, {
    keys: [
      { name: 'transliteration', weight: 0.6 },
      { name: 'greekBare', weight: 0.1 },
      { name: 'shortDef', weight: 0.3 },
    ],
    threshold: 0.3,
    includeScore: true,
  })
}

function addToStemIndex(stem: string, entry: LexiconEntry) {
  const existing = stemIndex.get(stem)
  if (existing) {
    if (!existing.includes(entry)) existing.push(entry)
  } else {
    stemIndex.set(stem, [entry])
  }
}

// Lemmas that the typed word is a form of, most frequent first.
// `typed` is the accented Greek input, used to prefer an exact spelling.
function findByForm(keys: string[], typed = ''): SearchResult[] {
  const byId = new Map<string, { exact: number; total: number; top: Form; all: Form[] }>()
  for (const form of keys.flatMap(k => FORMS[k] ?? [])) {
    const [spelling, id, , count] = form
    const hit = byId.get(id) ?? { exact: 0, total: 0, top: form, all: [] }
    hit.all.push(form)
    if (spelling === typed) hit.exact += count
    hit.total += count
    if (count > hit.top[3]) hit.top = form
    byId.set(id, hit)
  }

  return [...byId]
    .sort(([, a], [, b]) => b.exact - a.exact || b.total - a.total)
    .flatMap(([id, { top, all }]) => {
      const entry = strongsMap.get(id)
      if (!entry) return []
      // One spelling can parse several ways (e.g. nominative or accusative): list them all
      const sameSpelling = all.filter(f => f[0] === top[0]).sort((a, b) => b[3] - a[3])
      const parses = sameSpelling.map(f => describeGrammar(f[2]))
      const key = `${id} ${formKey(top[0])}`
      const group = SPELLINGS.index[key]
        ?? sameSpelling.map(f => SPELLINGS.index[`${key} ${f[2]}`]).find(g => g !== undefined)
      const grammar = [...new Set(parses)].join('; or ')
      return [{
        entry,
        matchType: 'exact' as const,
        form: { greek: top[0], grammar },
        spelling: group === undefined ? undefined : SPELLINGS.groups[group],
      }]
    })
}

// Form matches first, then anything else that isn't already listed
function merge(first: SearchResult[], rest: SearchResult[], limit: number): SearchResult[] {
  const seen = new Set(first.map(r => r.entry.strongsId))
  return [...first, ...rest.filter(r => !seen.has(r.entry.strongsId))].slice(0, limit)
}

function findByStem(query: string): LexiconEntry[] {
  const results = new Set<LexiconEntry>()

  // Try stripping endings from the query to find matching lemmas
  const candidates = getStemCandidates(query)
  for (const stem of candidates) {
    const matches = stemIndex.get(stem)
    if (matches) {
      for (const m of matches) results.add(m)
    }
  }

  // Also check if any lemma's stem matches the query's stem
  // (query "logon" -> stem "log" -> matches lemma "logos" which has stem "log")
  for (const stem of candidates) {
    for (const entry of entries) {
      if (entry.transliteration.startsWith(stem) && entry.transliteration.length <= stem.length + 4) {
        results.add(entry)
      }
    }
  }

  return [...results]
}

export function search(query: string, limit = 20): SearchResult[] {
  const queryTrimmed = query.trim()
  if (!queryTrimmed) return []

  // Greek character input: match against greekBare (diacritics-stripped Greek)
  if (isGreekInput(queryTrimmed)) {
    return searchGreek(queryTrimmed, limit)
  }

  const normalized = normalizeTranslit(queryTrimmed)
  if (!normalized) return []

  const formMatches = findByForm(translitForms.get(normalized) ?? [])

  // Tier 1: exact and prefix match on transliteration
  const prefixMatches = entries
    .filter(e => {
      if (e.transliteration.startsWith(normalized)) return true
      const bare = bareTranslitMap.get(e) || ''
      return bare.startsWith(normalized)
    })
    .sort((a, b) => {
      const aExact = a.transliteration === normalized ? 0 : 1
      const bExact = b.transliteration === normalized ? 0 : 1
      if (aExact !== bExact) return aExact - bExact
      const aBareExact = (bareTranslitMap.get(a) || '') === normalized ? 0 : 1
      const bBareExact = (bareTranslitMap.get(b) || '') === normalized ? 0 : 1
      if (aBareExact !== bBareExact) return aBareExact - bBareExact
      return a.transliteration.length - b.transliteration.length
    })
    .slice(0, limit)

  const combined = merge(
    formMatches,
    prefixMatches.map(entry => ({
      entry,
      matchType: entry.transliteration === normalized ||
        (bareTranslitMap.get(entry) || '') === normalized
        ? 'exact' : 'prefix',
    })),
    limit,
  )
  if (combined.length > 0) return combined

  // Tier 3: stem/inflection matching (strip endings to find root)
  const stemMatches = findByStem(normalized)
  if (stemMatches.length > 0) {
    return stemMatches
      .sort((a, b) => a.transliteration.length - b.transliteration.length)
      .slice(0, limit)
      .map(entry => ({
        entry,
        matchType: 'fuzzy' as const,
        score: 0.15,
      }))
  }

  // Tier 4: fuzzy match via Fuse.js
  const fuseResults = fuseIndex.search(normalized, { limit })
  return fuseResults.map(r => ({
    entry: r.item,
    matchType: 'fuzzy' as const,
    score: r.score,
  }))
}

function searchGreek(query: string, limit: number): SearchResult[] {
  const bare = stripDiacritics(query).toLowerCase()

  const formMatches = findByForm([formKey(query)], accentKey(query))

  // Exact and prefix match on greekBare (diacritics-stripped Greek)
  const matches = entries
    .filter(e => {
      const entryBare = e.greekBare.toLowerCase()
      return entryBare.startsWith(bare) || entryBare === bare
    })
    .sort((a, b) => {
      const aBare = a.greekBare.toLowerCase()
      const bBare = b.greekBare.toLowerCase()
      const aExact = aBare === bare ? 0 : 1
      const bExact = bBare === bare ? 0 : 1
      if (aExact !== bExact) return aExact - bExact
      return a.greekBare.length - b.greekBare.length
    })
    .slice(0, limit)

  if (formMatches.length > 0 || matches.length > 0) {
    return merge(
      formMatches,
      matches.map(entry => ({
        entry,
        matchType: entry.greekBare.toLowerCase() === bare ? 'exact' : 'prefix',
      })),
      limit,
    )
  }

  // Fallback: convert Greek input to transliteration and search normally
  const translit = greekToTranslit(bare)
  if (translit) {
    return search(translit, limit)
  }

  return []
}
