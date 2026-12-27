// Builds data/verses.json: every NT verse as tagged Greek words, with two English translations.
// Usage: npx tsx scripts/prepare-verses.ts <morphgnt dir> <blb.txt> <eng-asv_vpl.txt>
// Sources: github.com/morphgnt/sblgnt (text SBLGNT CC BY 4.0, tagging CC BY-SA 3.0, which data/verses.json carries),
// literalbible.com/blb.txt and ebible.org/Scriptures/eng-asv_vpl.zip (both public domain).
// Run prepare-lemmas.ts first: words refer to lemmas by their position in data/lemmas.json.
import fs from 'node:fs'
import path from 'node:path'

const [dir, blbFile, asvFile] = process.argv.slice(2)
if (!asvFile) throw new Error('usage: prepare-verses.ts <morphgnt dir> <blb.txt> <eng-asv_vpl.txt>')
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

type Word = [text: string, lemma: number, tag: string]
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
    last[3].push([col[3].replace(/[\u2E00-\u2E0F]/g, '').normalize('NFC'), lemma, col[1] + col[2]])
  }
})

fs.writeFileSync(data('verses.json'), JSON.stringify({ books: BOOKS, verses }))
const missing = (i: 4 | 5) => verses.filter(v => !v[i]).map(v => `${BOOKS[v[0]]} ${v[1]}:${v[2]}`)
console.log(`${verses.length} verses, ${verses.reduce((n, v) => n + v[3].length, 0)} words`)
console.log('no BLB:', missing(4).join(', ') || 'none')
console.log('no ASV:', missing(5).join(', ') || 'none')
