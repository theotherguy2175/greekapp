// Builds data/lemmas.json: every NT lemma with its frequency and the forms it appears in.
// Usage: npx tsx scripts/prepare-lemmas.ts <clone of github.com/morphgnt/sblgnt>
// Lemmatisation: MorphGNT (CC BY-SA 3.0), so data/lemmas.json carries that licence too.
// Text: SBLGNT (CC BY 4.0).
import fs from 'node:fs'
import path from 'node:path'
import { formKey, accentKey } from '../src/lib/lexicon/transliteration'

const dir = process.argv[2]
if (!dir) throw new Error('usage: prepare-lemmas.ts <morphgnt dir>')
const data = (f: string) => path.join(__dirname, '..', 'data', f)

type Entry = { strongsId: string; greek: string; shortDef: string }
const lexicon: Entry[] = JSON.parse(fs.readFileSync(data('lexicon.json'), 'utf-8'))
const strongsForms: Record<string, [string, string, string, number][]> =
  JSON.parse(fs.readFileSync(data('forms.json'), 'utf-8'))

const lemmas = new Map<string, { count: number; forms: Map<string, number> }>()
const files = fs.readdirSync(dir).filter(f => f.endsWith('-morphgnt.txt'))
if (files.length !== 27) throw new Error(`expected 27 books, found ${files.length}`)
for (const file of files) {
  for (const line of fs.readFileSync(path.join(dir, file), 'utf-8').split('\n')) {
    // reference, part of speech, parsing, text, word, normalised word, lemma
    const col = line.trim().split(' ')
    if (col.length !== 7) continue
    const lemma = col[6].normalize('NFC')
    const hit = lemmas.get(lemma) ?? { count: 0, forms: new Map<string, number>() }
    hit.count++
    for (const word of [col[4], col[5]]) {
      const form = accentKey(word)
      if (form) hit.forms.set(form, (hit.forms.get(form) ?? 0) + (word === col[4] ? 1 : 0))
    }
    lemmas.set(lemma, hit)
  }
}

const byLemma = new Map<string, Entry>()
for (const e of lexicon) if (!byLemma.has(accentKey(e.greek))) byLemma.set(accentKey(e.greek), e)
const byId = new Map(lexicon.map(e => [e.strongsId, e]))

// The dictionary entry for a lemma: same spelling, else the one most of its forms point to
function entryFor(lemma: string, forms: Map<string, number>): Entry | undefined {
  const same = byLemma.get(accentKey(lemma))
  if (same) return same
  const votes = new Map<string, number>()
  for (const [form, n] of forms) {
    for (const [spelling, id, , count] of strongsForms[formKey(form)] ?? []) {
      if (spelling === form) votes.set(id, (votes.get(id) ?? 0) + count * (n + 1))
    }
  }
  const best = [...votes].sort((a, b) => b[1] - a[1])[0]
  return best && byId.get(best[0])
}

// [lemma, occurrences, Strong's number or "", gloss, forms]
const out = [...lemmas]
  .sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0], 'el'))
  .map(([lemma, { count, forms }]) => {
    const entry = entryFor(lemma, forms)
    return [lemma, count, entry?.strongsId ?? '', entry?.shortDef ?? '', [...forms.keys()].sort()]
  })

fs.writeFileSync(data('lemmas.json'), JSON.stringify(out))
const total = out.reduce((n, l) => n + (l[1] as number), 0)
console.log(`${out.length} lemmas, ${total} occurrences, ${out.filter(l => !l[2]).length} without a dictionary entry`)
