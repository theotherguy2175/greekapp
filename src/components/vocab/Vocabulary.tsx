'use client'

import { useCallback, useEffect, useState } from 'react'
import { clsx } from 'clsx'

type Status = 'known' | 'learning' | 'review' | 'unseen'
interface Word {
  lemma: string
  gloss: string
  count: number
  rank: number
  status: Status
}

const STATUSES: Status[] = ['known', 'learning', 'review', 'unseen']
const PAGE = 50
const COLORS: Record<Status, string> = {
  known: 'bg-green-100 text-green-800',
  learning: 'bg-amber-100 text-amber-800',
  review: 'bg-red-100 text-red-700',
  unseen: 'bg-stone-100 text-stone-500',
}

export function Vocabulary() {
  const [filter, setFilter] = useState<Status | ''>('')
  const [q, setQ] = useState('')
  const [offset, setOffset] = useState(0)
  const [data, setData] = useState<{ total: number; words: Word[] }>({ total: 0, words: [] })
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const params = new URLSearchParams({ status: filter, q, offset: String(offset), limit: String(PAGE) })
    const res = await fetch(`/api/vocab?${params}`)
    if (!res.ok) return setError('Could not load your vocabulary')
    setError('')
    setData(await res.json())
  }, [filter, q, offset])

  useEffect(() => {
    const timer = setTimeout(load, 200)
    return () => clearTimeout(timer)
  }, [load])

  const change = async (lemma: string, status: Status) => {
    const res = await fetch('/api/vocab', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lemma, status }),
    })
    if (!res.ok) return setError('Could not save')
    await load()
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-4">
        {(['', ...STATUSES] as const).map(s => (
          <button
            key={s || 'all'}
            onClick={() => { setFilter(s); setOffset(0) }}
            className={clsx('px-3 py-1.5 rounded-lg text-sm font-medium capitalize',
              filter === s ? 'bg-amber-700 text-white' : 'bg-stone-100 text-stone-600 hover:bg-stone-200')}
          >
            {s || 'all'}
          </button>
        ))}
      </div>
      <input
        value={q}
        onChange={e => { setQ(e.target.value); setOffset(0) }}
        placeholder="Find a word in any form (θεόν, theon)"
        aria-label="Find a word"
        className="w-full mb-4 px-4 py-2.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500"
      />
      {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
      <p className="text-sm text-stone-500 mb-2">{data.total.toLocaleString()} words, most frequent first</p>

      <ul className="bg-white rounded-xl border border-stone-200 divide-y divide-stone-100">
        {data.words.map(w => (
          <li key={w.lemma} className="flex items-center gap-3 px-4 py-2.5">
            <div className="flex-1 min-w-0">
              <span className="text-lg text-stone-800" style={{ fontFamily: "'Noto Serif', serif" }}>{w.lemma}</span>
              <span className="ml-2 text-xs text-stone-400">{w.count.toLocaleString()}×</span>
              <p className="text-sm text-stone-500 truncate">{w.gloss}</p>
            </div>
            <select
              value={w.status}
              onChange={e => change(w.lemma, e.target.value as Status)}
              aria-label={`Status of ${w.lemma}`}
              className={clsx('text-sm rounded-lg px-2 py-1 capitalize', COLORS[w.status])}
            >
              {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </li>
        ))}
      </ul>

      <div className="flex justify-between mt-4 text-sm">
        <button onClick={() => setOffset(Math.max(offset - PAGE, 0))} disabled={offset === 0}
          className="px-3 py-1.5 rounded-lg bg-stone-100 disabled:opacity-40">Previous</button>
        <button onClick={() => setOffset(offset + PAGE)} disabled={offset + PAGE >= data.total}
          className="px-3 py-1.5 rounded-lg bg-stone-100 disabled:opacity-40">Next</button>
      </div>

      <ImportNote onDone={load} />
    </div>
  )
}

function ImportNote({ onDone }: { onDone: () => void }) {
  const [note, setNote] = useState('')
  const [report, setReport] = useState('')

  const run = async (dryRun: boolean) => {
    const res = await fetch('/api/vocab/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ note, dryRun }),
    })
    const r = await res.json()
    if (!res.ok) return setReport(r.error)
    const problems = [...r.unknown, ...r.ambiguous, ...r.unparsed, ...r.kept]
    setReport(`${r.words} words: ${r.counts.known} known, ${r.counts.learning} learning, ${r.counts.review} review. ` +
      `${r.changed} ${dryRun ? 'would change' : 'changed'}.` + (problems.length ? `\nCheck: ${problems.join('; ')}` : ''))
    if (!dryRun) onDone()
  }

  return (
    <details className="mt-8 text-sm text-stone-600">
      <summary className="cursor-pointer">Import a lexicon note</summary>
      <textarea value={note} onChange={e => setNote(e.target.value)} rows={8} aria-label="Note text"
        placeholder="## Known (n) …" className="w-full mt-3 p-3 rounded-lg border border-stone-300 bg-white" />
      <div className="flex gap-2 mt-2">
        <button onClick={() => run(true)} disabled={!note} className="px-3 py-1.5 rounded-lg bg-stone-100 disabled:opacity-40">Preview</button>
        <button onClick={() => run(false)} disabled={!note} className="px-3 py-1.5 rounded-lg bg-amber-700 text-white disabled:opacity-40">Import</button>
      </div>
      {report && <p className="mt-2 whitespace-pre-wrap">{report}</p>}
    </details>
  )
}
