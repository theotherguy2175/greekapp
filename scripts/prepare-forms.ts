// Builds data/forms.json (every NT word form -> Strong's number) from STEPBible's TAGNT.
// Usage: npx tsx scripts/prepare-forms.ts <dir containing the two TAGNT .txt files>
// Source: https://github.com/STEPBible/STEPBible-Data (CC BY 4.0). Don't commit the raw files.
import fs from 'node:fs'
import path from 'node:path'
import { formKey, accentKey } from '../src/lib/lexicon/transliteration'

const dir = process.argv[2]
if (!dir) throw new Error('usage: prepare-forms.ts <TAGNT dir>')

const lexicon = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'lexicon.json'), 'utf-8'))
const known = new Set<string>(lexicon.map((e: { strongsId: string }) => e.strongsId))
const byLemma = new Map<string, string>(
  lexicon.map((e: { greek: string; strongsId: string }) => [accentKey(e.greek), e.strongsId]),
)

// key: accented form + Strong's + grammar
const counts = new Map<string, number>()
const unmatched = new Set<string>()

// "G0976" / "G2424G" -> "G976" / "G2424"
const ids = (s: string) => [...s.matchAll(/G0*(\d+)/g)].map(m => `G${m[1]}`)

const files = fs.readdirSync(dir).filter(f => f.endsWith('.txt'))
for (const file of files) {
  for (const line of fs.readFileSync(path.join(dir, file), 'utf-8').split('\n')) {
    if (!/^\w{3}\.\d+\.\d+\S*#\d+=/.test(line)) continue
    const col = line.split('\t')
    const [dStrong, grammar] = col[3].split('=').map(s => s.trim())
    // TAGNT adds numbers the lexicon lacks (e.g. G6063 for οἶδα), so also try
    // the dictionary form (column 4) and the alternate Strong's numbers (column 12)
    const id = ids(dStrong).find(i => known.has(i))
      ?? col[4].split('=')[0].split(',').map(l => byLemma.get(accentKey(l))).find(i => !!i)
      ?? ids(col[12] ?? '').find(i => known.has(i))
    if (!id) { unmatched.add(`${col[1]} ${col[3]}`); continue }

    const spellings = [col[1].split('(')[0]]
    // Spelling variants, e.g. "Tyn+WH: Δαυεὶδ ; +TR: Δαβὶδ ;"
    for (const m of (col[7] ?? '').matchAll(/:\s*([^;:]+)/g)) spellings.push(m[1])

    for (const spelling of spellings) {
      const form = accentKey(spelling.trim())
      // Skip multi-word variants
      if (!formKey(form) || /\s/.test(form)) continue
      const key = `${form}\t${id}\t${grammar ?? ''}`
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
  }
}

// { bareForm: [[accentedForm, strongsId, grammar, count], ...] }
const forms: Record<string, [string, string, string, number][]> = {}
for (const [key, n] of [...counts].sort()) {
  const [form, id, grammar] = key.split('\t')
  ;(forms[formKey(form)] ??= []).push([form, id, grammar, n])
}

fs.writeFileSync(path.join(__dirname, '..', 'data', 'forms.json'), JSON.stringify(forms))
console.log(`${files.length} files, ${Object.keys(forms).length} forms, ${unmatched.size} unmatched`)
console.log([...unmatched].slice(0, 10).join('\n'))
