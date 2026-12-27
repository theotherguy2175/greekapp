'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { clsx } from 'clsx'
import { STATUS_COLORS } from '@/components/vocab/colors'

type Status = 'known' | 'learning' | 'review' | 'unseen'
interface Word {
  text: string
  english: string
  translit: string
  lemma: string
  gloss: string
  count: number
  strongsId: string
  parsing: string
  status: Status
}
interface Verse {
  index: number
  ref: string
  words: Word[]
  blb: string
  asv: string
  knownPercent?: number
}

const LEVELS = [
  ['easy', 'Easy', '90–100%'],
  ['comfortable', 'Comfortable', '80–89%'],
  ['stretch', 'Stretch', '70–79%'],
  ['challenge', 'Challenge', '50–69%'],
  ['any', 'Any', 'all'],
] as const
const FOCUS = [
  ['none', 'Any words'],
  ['studying', 'Learning + review'],
  ['learning', 'Learning'],
  ['review', 'Review'],
  ['words', 'Words I pick'],
] as const
const PAGE = 10
const SETTINGS = 'koine-reading'
const chip = (on: boolean) =>
  clsx('px-3 py-1.5 rounded-lg text-sm font-medium', on ? 'bg-amber-700 text-white' : 'bg-stone-100 text-stone-600 hover:bg-stone-200')

const defaults = {
  level: 'comfortable', focus: 'none', countStudying: false, book: '',
  translit: false, english: false, translation: 'blb' as 'blb' | 'asv', words: [] as string[],
}

function saved(): typeof defaults {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(SETTINGS) ?? '{}') }
  } catch {
    return defaults
  }
}

export function Reader() {
  const [s, setS] = useState(saved)
  const [verses, setVerses] = useState<Verse[]>([])
  const [total, setTotal] = useState<number | null>(null)
  const [books, setBooks] = useState<string[]>([])
  const [sections, setSections] = useState<string[]>([])
  const [error, setError] = useState('')
  // Statuses changed on this page, so every copy of a word updates without reshuffling the list
  const [changed, setChanged] = useState<Record<string, Status>>({})
  const latest = useRef(0)

  const update = (patch: Partial<typeof defaults>) =>
    setS(old => {
      const next = { ...old, ...patch }
      try { localStorage.setItem(SETTINGS, JSON.stringify(next)) } catch {}
      return next
    })

  const { level, focus, countStudying, book, words } = s
  const wordKey = words.join('|')
  const load = useCallback(async (offset: number) => {
    const request = ++latest.current
    const params = new URLSearchParams({
      level, focus, countStudying: String(countStudying), book, offset: String(offset), limit: String(PAGE),
    })
    if (focus === 'words') for (const w of wordKey.split('|').filter(Boolean)) params.append('word', w)
    const res = await fetch(`/api/reading?${params}`)
    if (request !== latest.current) return
    if (!res.ok) return setError('Could not load verses')
    const data = await res.json()
    setError('')
    setBooks(data.books)
    setSections(data.sections)
    setTotal(data.total)
    setVerses(old => (offset ? [...old, ...data.verses] : data.verses))
    if (!offset) setChanged({})
  }, [level, focus, countStudying, book, wordKey])

  useEffect(() => {
    const timer = setTimeout(() => load(0), 0)
    return () => clearTimeout(timer)
  }, [load])

  return (
    <div>
      <fieldset className="mb-3">
        <legend className="text-xs font-medium text-stone-500 mb-1">How many words you know in the verse</legend>
        <div className="flex flex-wrap gap-2">
          {LEVELS.map(([value, name, range]) => (
            <button key={value} onClick={() => update({ level: value })} aria-pressed={level === value} className={chip(level === value)}>
              {name} <span className="text-xs opacity-70">{range}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="mb-3">
        <legend className="text-xs font-medium text-stone-500 mb-1">Practise</legend>
        <div className="flex flex-wrap gap-2">
          {FOCUS.map(([value, name]) => (
            <button key={value} onClick={() => update({ focus: value })} aria-pressed={focus === value} className={chip(focus === value)}>
              {name}
            </button>
          ))}
        </div>
      </fieldset>
      {focus === 'words' && <WordPicker words={words} onChange={w => update({ words: w })} />}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mb-4 text-sm text-stone-600">
        <select value={book} onChange={e => update({ book: e.target.value })} aria-label="Book"
          className="rounded-lg border border-stone-300 bg-white px-2 py-1.5">
          <option value="">Whole New Testament</option>
          <optgroup label="Sections">
            {sections.map(x => <option key={x}>{x}</option>)}
          </optgroup>
          <optgroup label="Books">
            {books.map(b => <option key={b}>{b}</option>)}
          </optgroup>
        </select>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={countStudying} onChange={e => update({ countStudying: e.target.checked })} />
          Count learning and review words as known
        </label>
      </div>

      <div className="sticky top-[6.1rem] z-10 flex flex-wrap items-center gap-2 py-2 mb-2 bg-stone-50">
        <button onClick={() => update({ translit: !s.translit })} aria-pressed={s.translit} className={chip(s.translit)}>
          Transliteration
        </button>
        <button onClick={() => update({ english: !s.english })} aria-pressed={s.english} className={chip(s.english)}>
          English
        </button>
        <select value={s.translation} onChange={e => update({ translation: e.target.value as 'blb' | 'asv' })}
          aria-label="Translation" className="text-sm rounded-lg border border-stone-300 bg-white px-2 py-1.5">
          <option value="blb">Berean Literal</option>
          <option value="asv">ASV (1901)</option>
        </select>
        <p className="ml-auto text-sm text-stone-500" role="status">
          {total === null ? 'Loading…' : `${total.toLocaleString()} verses`}
        </p>
      </div>
      {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
      {total === 0 && (
        <p className="text-stone-500 py-8 text-center">
          Nothing matches yet. Try a harder level, the whole New Testament, or counting your learning words.
        </p>
      )}

      <ul className="space-y-3">
        {verses.map(v => (
          <VerseCard key={v.index} verse={v} settings={s} changed={changed}
            onStatus={(lemma, status) => setChanged(c => ({ ...c, [lemma]: status }))} />
        ))}
      </ul>
      {total !== null && verses.length < total && (
        <button onClick={() => load(verses.length)} className="mt-4 w-full py-2 rounded-lg bg-stone-100 text-sm text-stone-600">
          Show more
        </button>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-stone-400">
        {(['known', 'learning', 'review', 'unseen'] as const).map(x => (
          <span key={x} className={clsx('px-2 py-0.5 rounded capitalize', STATUS_COLORS[x])}>{x}</span>
        ))}
        Tap a word for help.
      </div>
    </div>
  )
}

function VerseCard({ verse, settings, changed, onStatus }: {
  verse: Verse
  settings: typeof defaults
  changed: Record<string, Status>
  onStatus: (lemma: string, status: Status) => void
}) {
  const [shown, setShown] = useState({ translit: false, english: false })
  const [open, setOpen] = useState<number | null>(null)
  const [context, setContext] = useState<Verse[] | null>(null)
  const translit = settings.translit || shown.translit
  const english = settings.english || shown.english

  const toggleContext = async () => {
    if (context) return setContext(null)
    const res = await fetch(`/api/reading?around=${verse.index}`)
    if (res.ok) setContext((await res.json()).verses)
  }

  return (
    <li className="bg-white rounded-xl border border-stone-200 p-4">
      <div className="flex justify-between text-xs text-stone-400 mb-2">
        <span className="font-medium text-stone-600">{verse.ref}</span>
        {verse.knownPercent !== undefined && <span>{verse.knownPercent}% known</span>}
      </div>
      {/* Each word is a column, so its transliteration and English stay with it when the line wraps */}
      <div className="flex flex-wrap items-start gap-x-1.5 gap-y-3">
        {verse.words.map((w, i) => (
          <button key={i} onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}
            className={clsx('flex flex-col items-center rounded-lg px-1.5 py-1', STATUS_COLORS[changed[w.lemma] ?? w.status],
              open === i && 'ring-2 ring-amber-500')}>
            <span className="text-xl" lang="grc" style={{ fontFamily: "'Noto Serif', serif" }}>{w.text}</span>
            {translit && <span className="text-xs italic opacity-75">{w.translit}</span>}
            {english && <span className="text-xs text-stone-700">{w.english || '–'}</span>}
          </button>
        ))}
      </div>
      {open !== null && verse.words[open] && (
        <WordHelp word={{ ...verse.words[open], status: changed[verse.words[open].lemma] ?? verse.words[open].status }}
          onStatus={onStatus} />
      )}
      {english && <p className="mt-3 pt-2 border-t border-stone-100 text-stone-700">{verse[settings.translation] || 'This translation has no such verse.'}</p>}

      <div className="flex flex-wrap gap-4 mt-3 text-xs text-amber-700">
        {!settings.translit && (
          <button onClick={() => setShown(x => ({ ...x, translit: !x.translit }))}>{shown.translit ? 'Hide' : 'Show'} transliteration</button>
        )}
        {!settings.english && (
          <button onClick={() => setShown(x => ({ ...x, english: !x.english }))}>{shown.english ? 'Hide' : 'Show'} English</button>
        )}
        <button onClick={toggleContext}>{context ? 'Hide' : 'Show'} surrounding verses</button>
      </div>

      {context && (
        <div className="mt-3 pt-3 border-t border-stone-100 space-y-2">
          {context.map(c => (
            <div key={c.index} className={clsx(c.index === verse.index && 'font-bold')}>
              <p className="text-base text-stone-700" lang="grc" style={{ fontFamily: "'Noto Serif', serif" }}>
                <sup className="mr-1 text-stone-400">{c.ref.split(' ').at(-1)}</sup>
                {c.words.map(w => w.text).join(' ')}
              </p>
              {translit && <p className="text-sm italic text-stone-500">{c.words.map(w => w.translit).join(' ')}</p>}
              {english && <p className="text-sm text-stone-600">{c[settings.translation]}</p>}
            </div>
          ))}
        </div>
      )}
    </li>
  )
}

function WordHelp({ word, onStatus }: { word: Word; onStatus: (lemma: string, status: Status) => void }) {
  const [message, setMessage] = useState('')

  const mark = async (status: Status) => {
    const res = await fetch('/api/vocab', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lemma: word.lemma, status }),
    })
    if (!res.ok) return setMessage('Could not save')
    onStatus(word.lemma, status)
  }

  const addCard = async () => {
    const res = await fetch('/api/flashcards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        front: word.lemma, back: word.gloss || word.lemma, lemma: word.lemma,
        greekWord: word.lemma, strongsId: word.strongsId || undefined,
      }),
    })
    setMessage(res.ok ? 'Added to your cards' : res.status === 409 ? 'Already in your cards' : 'Could not add the card')
  }

  return (
    <div className="mt-2 p-3 rounded-lg bg-stone-50 border border-stone-200 text-sm">
      <p>
        <span className="text-lg" lang="grc" style={{ fontFamily: "'Noto Serif', serif" }}>{word.lemma}</span>
        <span className="ml-2 text-stone-700">{word.gloss}</span>
      </p>
      <p className="text-stone-500">{word.parsing} · {word.count.toLocaleString()}× in the New Testament</p>
      <div className="flex flex-wrap items-center gap-2 mt-2">
        <select value={word.status} onChange={e => mark(e.target.value as Status)} aria-label={`Status of ${word.lemma}`}
          className="rounded-lg border border-stone-300 bg-white px-2 py-1 capitalize">
          {(['known', 'learning', 'review', 'unseen'] as const).map(x => <option key={x}>{x}</option>)}
        </select>
        <button onClick={addCard} className="px-3 py-1 rounded-lg bg-stone-200">Add flash card</button>
        <span className="text-stone-500" role="status">{message}</span>
      </div>
    </div>
  )
}

function WordPicker({ words, onChange }: { words: string[]; onChange: (words: string[]) => void }) {
  const [q, setQ] = useState('')
  const [found, setFound] = useState<{ lemma: string; gloss: string }[]>([])
  const [mine, setMine] = useState<{ lemma: string; gloss: string }[]>([])

  // With nothing typed, offer the words already being studied
  useEffect(() => {
    Promise.all(['review', 'learning', 'known'].map(async status => {
      const res = await fetch(`/api/vocab?status=${status}&limit=200`)
      return res.ok ? (await res.json()).words : []
    })).then(lists => setMine(lists.flat()))
  }, [])

  useEffect(() => {
    if (!q.trim()) return
    const timer = setTimeout(async () => {
      const res = await fetch(`/api/vocab?q=${encodeURIComponent(q)}&limit=12`)
      if (res.ok) setFound((await res.json()).words)
    }, 200)
    return () => clearTimeout(timer)
  }, [q])

  const toggle = (lemma: string) =>
    onChange(words.includes(lemma) ? words.filter(w => w !== lemma) : [...words, lemma].slice(-20))

  return (
    <div className="mb-3 p-3 rounded-lg border border-stone-200 bg-white">
      {words.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2">
          {words.map(w => (
            <button key={w} onClick={() => toggle(w)} aria-label={`Remove ${w}`} className={chip(true)}>{w} ×</button>
          ))}
          <button onClick={() => onChange([])} className="text-xs text-stone-500 underline">Clear</button>
        </div>
      )}
      <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search any word, or pick from yours below"
        aria-label="Search for a word to practise" className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm" />
      <div className="flex flex-wrap gap-1.5 mt-2 max-h-32 overflow-y-auto">
        {(q.trim() ? found : mine).filter(w => !words.includes(w.lemma)).map(w => (
          <button key={w.lemma} onClick={() => toggle(w.lemma)} className="px-2 py-1 rounded-lg bg-stone-100 text-sm">
            {w.lemma} <span className="text-xs text-stone-500">{w.gloss.split(',')[0]}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
