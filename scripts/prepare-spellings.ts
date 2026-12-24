// Builds data/spellings.json: words whose spelling changes with the word that follows,
// each with a real example from STEPBible's TAGNT (CC BY 4.0).
// Usage: npx tsx scripts/prepare-spellings.ts <dir containing the two TAGNT .txt files>
import fs from 'node:fs'
import path from 'node:path'
import { formKey, accentKey } from '../src/lib/lexicon/transliteration'

const dir = process.argv[2]
if (!dir) throw new Error('usage: prepare-spellings.ts <TAGNT dir>')

type Sound = 'consonant' | 'vowel' | 'rough'
// form, when it is used, what changed, which following sounds make a good example
type Rule = [form: string, when: string, change: string, next: Sound[]]
type Family = { id: string; why: string; rules: Rule[] }

const ANY: Sound[] = ['consonant', 'vowel', 'rough']

// Prepositions and conjunctions that drop their last vowel
function elision(id: string, full: string, short: string, aspirated?: string, swap?: string): Family {
  const dropped = full.normalize('NFD').replace(/\p{M}/gu, '').slice(-1)
  const rules: Rule[] = [
    [full, 'full form', '', ['consonant']],
    [short, aspirated ? 'before a vowel' : 'before a vowel or h sound', `final ${dropped} dropped`, aspirated ? ['vowel'] : ['vowel', 'rough']],
  ]
  if (aspirated) rules.push([aspirated, 'before an h sound', `final ${dropped} dropped, ${swap}`, ['rough']])
  return {
    id,
    why: 'The final vowel often drops when the next word also starts with a vowel, so the two don’t collide (like “don’t” for “do not”).'
      + (aspirated ? ' Before an h sound, the consonant left at the end takes on that breath.' : ''),
    rules,
  }
}

const FAMILIES: Family[] = [
  {
    id: 'G3756',
    why: 'The κ keeps two vowel sounds from running together, like “a” becoming “an”. Before an h sound it softens to χ.',
    rules: [
      ['οὐ', 'usually before a consonant', '', ['consonant']],
      ['οὐκ', 'before a vowel', 'κ added', ['vowel']],
      ['οὐχ', 'before an h sound', 'χ added', ['rough']],
    ],
  },
  {
    id: 'G1537',
    why: 'Ἐξ (ending in a k-s sound) is kept before vowels. Before consonants it is shortened to ἐκ.',
    rules: [
      ['ἐκ', 'before a consonant', '', ['consonant']],
      ['ἐξ', 'before a vowel', 'ξ in place of κ', ['vowel', 'rough']],
    ],
  },
  elision('G1223', 'διά', 'δι’'),
  elision('G235', 'ἀλλά', 'ἀλλ’'),
  elision('G1161', 'δέ', 'δ’'),
  elision('G3761', 'οὐδέ', 'οὐδ’'),
  elision('G3366', 'μηδέ', 'μηδ’'),
  elision('G3844', 'παρά', 'παρ’'),
  elision('G575', 'ἀπό', 'ἀπ’', 'ἀφ’', 'π → φ'),
  elision('G1909', 'ἐπί', 'ἐπ’', 'ἐφ’', 'π → φ'),
  elision('G5259', 'ὑπό', 'ὑπ’', 'ὑφ’', 'π → φ'),
  elision('G2596', 'κατά', 'κατ’', 'καθ’', 'τ → θ'),
  elision('G3326', 'μετά', 'μετ’', 'μεθ’', 'τ → θ'),
  elision('G473', 'ἀντί', 'ἀντ’', 'ἀνθ’', 'τ → θ'),
]

const BOOKS: Record<string, string> = {
  Mat: 'Matthew', Mrk: 'Mark', Luk: 'Luke', Jhn: 'John', Act: 'Acts', Rom: 'Romans',
  '1Co': '1 Corinthians', '2Co': '2 Corinthians', Gal: 'Galatians', Eph: 'Ephesians', Php: 'Philippians',
  Col: 'Colossians', '1Th': '1 Thessalonians', '2Th': '2 Thessalonians', '1Ti': '1 Timothy',
  '2Ti': '2 Timothy', Tit: 'Titus', Phm: 'Philemon', Heb: 'Hebrews', Jas: 'James', '1Pe': '1 Peter',
  '2Pe': '2 Peter', '1Jn': '1 John', '2Jn': '2 John', '3Jn': '3 John', Jud: 'Jude', Rev: 'Revelation',
}

function firstSound(word: string): Sound {
  const letters = word.normalize('NFD').toLowerCase().replace(/[^α-ὡ]/g, '')
  if (!/^[αεηιουω]/.test(letters)) return 'consonant'
  // Rough breathing sits on the first vowel, or the second of a diphthong
  return letters.slice(0, 3).includes('̔') ? 'rough' : 'vowel'
}

// Text words in reading order
const words = ['Mat-Jhn', 'Act-Rev'].flatMap(name => {
  const file = fs.readdirSync(dir).find(f => f.includes(name))
  if (!file) throw new Error(`missing ${name} file in ${dir}`)
  return fs.readFileSync(path.join(dir, file), 'utf-8').split('\n').flatMap(line => {
    const ref = line.match(/^(\w{3})\.(\d+)\.(\d+)\S*#\d+=(\S+)/)
    if (!ref) return []
    const col = line.split('\t')
    const text = col[1].split('(')[0].trim()
    const id = 'G' + (col[3].match(/G0*(\d+)/)?.[1] ?? '')
    return [{
      verse: `${BOOKS[ref[1]] ?? ref[1]} ${ref[2]}:${ref[3]}`,
      // Only quote words that are in the modern critical text
      quotable: ref[4].includes('N'),
      text, id, grammar: col[3].split('=')[1]?.trim() ?? '',
    }]
  })
})

const clean = (s: string) => s.replace(/[,.\u00b7\u0387;\u037e:¶[\]()]/g, '').trim()

function example(id: string, key: string, next: Sound[], grammar?: string) {
  const i = words.findIndex((w, n) => {
    const after = words[n + 1]
    return w.id === id && w.quotable && formKey(w.text) === key && (!grammar || w.grammar === grammar) && after?.quotable
      && after.verse === w.verse && !/[,.\u00b7\u0387;\u037e:]/.test(w.text) && next.includes(firstSound(after.text))
  })
  return i < 0 ? {} : { example: `${clean(words[i].text)} ${clean(words[i + 1].text)}`, ref: words[i].verse }
}

type Group = {
  why: string
  variants: { form: string; when: string; change: string; example?: string; ref?: string }[]
}
const groups: Group[] = []
const index: Record<string, number> = {} // "G3756 ουκ" (plus grammar code for added nu) -> group

// `grammar` limits a group to one parse, so look-alike forms don't share it
function add(id: string, why: string, rules: Rule[], grammar?: string) {
  const attested = rules.filter(([form]) => words.some(w => w.id === id && formKey(w.text) === formKey(form)))
  if (attested.length < 2) return
  for (const [form] of attested) index[[id, formKey(form), grammar].filter(Boolean).join(' ')] = groups.length
  groups.push({
    why,
    variants: attested.map(([form, when, change, next]) => ({ form, when, change, ...example(id, formKey(form), next, grammar) })),
  })
}

for (const f of FAMILIES) add(f.id, f.why, f.rules)

// Movable nu: the same word and grammar spelled with and without a final ν
const spelled = new Map(words.toReversed().map(w => [`${w.id} ${formKey(w.text)} ${w.grammar}`, accentKey(w.text)]))
for (const [key, withNu] of spelled) {
  const [id, bare, grammar] = key.split(' ')
  const without = spelled.get(`${id} ${bare.slice(0, -1)} ${grammar}`)
  if (!without || !/(σιν|εν|τιν)$/.test(bare) || index[`${id} ${bare} ${grammar}`] !== undefined) continue
  add(id,
    'This final ν is optional. It was first added before a vowel or a pause, but the New Testament usually writes it whatever follows. The meaning is the same.',
    [
      [withNu, 'the usual spelling', 'ν added', ANY],
      [without, 'less common', '', ANY],
    ], grammar)
}

fs.writeFileSync(path.join(__dirname, '..', 'data', 'spellings.json'), JSON.stringify({ groups, index }))
console.log(`${groups.length} groups`)
for (const g of groups.slice(0, 16)) console.log(g.variants.map(v => `${v.form} [${v.example ?? '-'}, ${v.ref ?? ''}]`).join(' | '))
