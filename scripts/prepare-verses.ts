// Builds data/verses.json: every NT verse as tagged Greek words, with two English translations.
// Usage: npx tsx scripts/prepare-verses.ts <morphgnt dir> <blb.txt> <eng-asv_vpl.txt> <TAGNT dir>
// Sources: github.com/morphgnt/sblgnt (text SBLGNT CC BY 4.0, tagging CC BY-SA 3.0, which data/verses.json carries),
// STEPBible TAGNT (CC BY 4.0, word-by-word English; don't commit the raw files), literalbible.com/blb.txt and ebible.org/Scriptures/eng-asv_vpl.zip (both public domain).
// Run prepare-lemmas.ts first: words refer to lemmas by their position in data/lemmas.json.
import fs from 'node:fs'
import path from 'node:path'
import { formKey } from '../src/lib/lexicon/transliteration'

const [dir, blbFile, asvFile, tagntDir] = process.argv.slice(2)
if (!tagntDir) throw new Error('usage: prepare-verses.ts <morphgnt dir> <blb.txt> <eng-asv_vpl.txt> <TAGNT dir>')
const data = (f: string) => path.join(__dirname, '..', 'data', f)

const BOOKS = ['Matthew', 'Mark', 'Luke', 'John', 'Acts', 'Romans', '1 Corinthians', '2 Corinthians', 'Galatians',
  'Ephesians', 'Philippians', 'Colossians', '1 Thessalonians', '2 Thessalonians', '1 Timothy', '2 Timothy', 'Titus',
  'Philemon', 'Hebrews', 'James', '1 Peter', '2 Peter', '1 John', '2 John', '3 John', 'Jude', 'Revelation']

const lemmaIndex = new Map<string, number>(
  (JSON.parse(fs.readFileSync(data('lemmas.json'), 'utf-8')) as [string][]).map(([l], i) => [l, i]))

const blb = new Map<string, string>()
for (const line of fs.readFileSync(blbFile, 'utf-8').split(/\r?\n/)) {
  const [ref, text] = line.split('\t')
  if (text) blb.set(ref, text.trim())
}

// The ASV file uses its own book codes; its last 27 books are the NT, in order
const asvLines = fs.readFileSync(asvFile, 'utf-8').split(/\r?\n/).map(l => l.match(/^(\S+) (\d+):(\d+) (.*)$/))
const codes = [...new Set(asvLines.flatMap(m => (m ? [m[1]] : [])))]
const nt = codes.slice(codes.indexOf('MAT'), codes.indexOf('MAT') + 27)
if (nt.at(-1) !== 'REV') throw new Error(`unexpected ASV book order: ${nt.join(' ')}`)
const asv = new Map<string, string>()
for (const m of asvLines) {
  if (m && nt.includes(m[1])) asv.set(`${BOOKS[nt.indexOf(m[1])]} ${+m[2]}:${+m[3]}`, m[4].replace(/¶\s*/g, '').trim())
}

type Word = [text: string, lemma: number, tag: string, english: string]
type Verse = [book: number, chapter: number, verse: number, words: Word[], blb: string, asv: string]
const verses: Verse[] = []
const files = fs.readdirSync(dir).filter(f => f.endsWith('-morphgnt.txt')).sort()
if (files.length !== 27) throw new Error(`expected 27 books, found ${files.length}`)
files.forEach((file, book) => {
  for (const line of fs.readFileSync(path.join(dir, file), 'utf-8').split('\n')) {
    const col = line.trim().split(' ')
    if (col.length !== 7) continue
    const chapter = +col[0].slice(2, 4)
    const verse = +col[0].slice(4, 6)
    let last = verses.at(-1)
    if (!last || last[0] !== book || last[1] !== chapter || last[2] !== verse) {
      const ref = `${BOOKS[book]} ${chapter}:${verse}`
      last = [book, chapter, verse, [], blb.get(ref) ?? '', asv.get(ref) ?? '']
      verses.push(last)
    }
    const lemma = lemmaIndex.get(col[6].normalize('NFC'))
    if (lemma === undefined) throw new Error(`lemma not in lemmas.json: ${col[6]}`)
    // Drop the SBLGNT apparatus marks (U+2E00-2E0F), which point to footnotes we don't show
    last[3].push([col[3].replace(/[\u2E00-\u2E0F]/g, '').normalize('NFC'), lemma, col[1] + col[2], ''])
  }
})

// Word-by-word English: STEPBible's TAGNT, matched to the SBL text by spelling within each verse
type Gloss = { form: string; english: string; used?: boolean }
const codes3: string[] = []
const byRef = new Map<string, Gloss[]>()
const anywhere = new Map<string, string>() // fallback for verses the two editions number differently
const tagntFiles = fs.readdirSync(tagntDir).filter(f => f.endsWith('.txt'))
for (const file of tagntFiles.sort((a, b) => Number(b.includes('Mat')) - Number(a.includes('Mat')))) {
  for (const line of fs.readFileSync(path.join(tagntDir, file), 'utf-8').split('\n')) {
    const m = line.match(/^(\w{3})\.(\d+)\.(\d+)\S*#\d+=/)
    if (!m) continue
    if (!codes3.includes(m[1])) codes3.push(m[1])
    const col = line.split('\t')
    const form = formKey(col[1].split('(')[0])
    // <angle brackets> mark words English leaves out
    const english = col[2].replace(/<[^>]*>/g, '').replace(/[.,;:·!?"“”]+(?=\s|$)/g, '').trim()
    if (!form) continue
    const ref = `${codes3.indexOf(m[1])} ${+m[2]}:${+m[3]}`
    if (!byRef.has(ref)) byRef.set(ref, [])
    byRef.get(ref)!.push({ form, english })
    if (english && !anywhere.has(form)) anywhere.set(form, english)
  }
}
if (codes3.length !== 27) throw new Error(`expected 27 TAGNT books, found ${codes3.join(' ')}`)

const matched = { verse: 0, elsewhere: 0, none: 0 }
for (const [book, chapter, verse, words] of verses) {
  const glosses = byRef.get(`${book} ${chapter}:${verse}`) ?? []
  let next = 0
  for (const word of words) {
    const form = formKey(word[0])
    const free = (g: Gloss) => !g.used && g.form === form
    // Prefer the next one in order, so repeated words (καί, ὁ) keep their own sense
    let at = glosses.findIndex((g, i) => i >= next && free(g))
    if (at < 0) at = glosses.findIndex(free)
    if (at >= 0) {
      glosses[at].used = true
      next = at + 1
      word[3] = glosses[at].english
      matched.verse++
    } else if (anywhere.has(form)) {
      word[3] = anywhere.get(form)!
      matched.elsewhere++
    } else matched.none++
  }
}
console.log('word glosses:', matched)

fs.writeFileSync(data('verses.json'), JSON.stringify({ books: BOOKS, verses }))
const missing = (i: 4 | 5) => verses.filter(v => !v[i]).map(v => `${BOOKS[v[0]]} ${v[1]}:${v[2]}`)
console.log(`${verses.length} verses, ${verses.reduce((n, v) => n + v[3].length, 0)} words`)
console.log('no BLB:', missing(4).join(', ') || 'none')
console.log('no ASV:', missing(5).join(', ') || 'none')
