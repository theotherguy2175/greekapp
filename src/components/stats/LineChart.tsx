'use client'

import { useState } from 'react'

// One series, so the title names it and there is no legend
export function LineChart({ title, points, format }: {
  title: string
  points: { date: string; value: number }[]
  format: (v: number) => string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 640, H = 200, L = 48, R = 12, T = 12, B = 24
  const times = points.map(p => Date.parse(p.date))
  const span = times[times.length - 1] - times[0]
  const max = Math.max(...points.map(p => p.value)) || 1
  const x = (i: number) => span ? L + ((times[i] - times[0]) / span) * (W - L - R) : (L + W - R) / 2
  const y = (v: number) => T + (1 - v / max) * (H - T - B)

  const nearest = (clientX: number, box: DOMRect) => {
    const at = ((clientX - box.left) / box.width) * W
    setHover(points.reduce((best, _, i) => Math.abs(x(i) - at) < Math.abs(x(best) - at) ? i : best, 0))
  }
  const shown = points[hover ?? points.length - 1]

  return (
    <figure className="bg-white rounded-xl border border-stone-200 p-4">
      <figcaption className="flex justify-between text-sm mb-2">
        <span className="font-medium text-stone-700">{title}</span>
        <span className="text-stone-500">{shown.date}: {format(shown.value)}</span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${title} over time`}
        onPointerMove={e => nearest(e.clientX, e.currentTarget.getBoundingClientRect())}
        onPointerLeave={() => setHover(null)}>
        {[0, 0.5, 1].map(f => (
          <g key={f}>
            <line x1={L} x2={W - R} y1={y(max * f)} y2={y(max * f)} className="stroke-stone-200" />
            <text x={L - 6} y={y(max * f) + 4} textAnchor="end" className="fill-stone-500 text-[11px]">{format(max * f)}</text>
          </g>
        ))}
        <text x={L} y={H - 6} className="fill-stone-500 text-[11px]">{points[0].date}</text>
        {span > 0 && <text x={W - R} y={H - 6} textAnchor="end" className="fill-stone-500 text-[11px]">{points[points.length - 1].date}</text>}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} className="stroke-stone-400" />}
        <polyline fill="none" strokeWidth={2} strokeLinejoin="round" className="stroke-amber-700"
          points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} />
        {[hover ?? points.length - 1].map(i => (
          <circle key={i} cx={x(i)} cy={y(points[i].value)} r={5} strokeWidth={2} className="fill-amber-700 stroke-white" />
        ))}
      </svg>
    </figure>
  )
}
