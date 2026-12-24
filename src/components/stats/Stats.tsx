'use client'

import { useEffect, useState } from 'react'
import { LineChart } from './LineChart'

interface Totals {
  known: number
  learning: number
  review: number
  coveragePercent: number
}
interface Data {
  stats: Totals & { totalLemmas: number; totalOccurrences: number; coveredOccurrences: number }
  history: (Totals & { date: string })[]
}

export function Stats() {
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    fetch('/api/stats').then(r => (r.ok ? r.json() : Promise.reject(r))).then(setData).catch(() => setError(true))
  }, [])

  if (error) return <p className="text-red-600">Could not load stats</p>
  if (!data) return <p className="text-stone-400">Loading…</p>
  const { stats, history } = data
  const tiles = [
    ['Known words', stats.known.toLocaleString(), `of ${stats.totalLemmas.toLocaleString()}`],
    ['NT text covered', `${stats.coveragePercent}%`, `${stats.coveredOccurrences.toLocaleString()} of ${stats.totalOccurrences.toLocaleString()} words`],
    ['Learning', stats.learning.toLocaleString(), 'not yet recalled cold'],
    ['Review', stats.review.toLocaleString(), 'need repeating'],
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {tiles.map(([label, value, note]) => (
          <div key={label} className="bg-white rounded-xl border border-stone-200 p-4">
            <p className="text-sm text-stone-500">{label}</p>
            <p className="text-3xl font-bold text-stone-800">{value}</p>
            <p className="text-xs text-stone-400">{note}</p>
          </div>
        ))}
      </div>
      {history.length === 0 ? (
        <p className="text-stone-500">History starts once you record a word.</p>
      ) : (
        <>
          <LineChart title="Known words" points={history.map(h => ({ date: h.date, value: h.known }))}
            format={v => Math.round(v).toLocaleString()} />
          <LineChart title="NT text covered" points={history.map(h => ({ date: h.date, value: h.coveragePercent }))}
            format={v => `${Math.round(v * 10) / 10}%`} />
          <details className="text-sm text-stone-600">
            <summary className="cursor-pointer">History as a table</summary>
            <table className="mt-2 w-full text-left">
              <thead><tr><th>Date</th><th>Known</th><th>Learning</th><th>Review</th><th>Covered</th></tr></thead>
              <tbody>
                {history.map(h => (
                  <tr key={h.date}><td>{h.date}</td><td>{h.known}</td><td>{h.learning}</td><td>{h.review}</td><td>{h.coveragePercent}%</td></tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </div>
  )
}
