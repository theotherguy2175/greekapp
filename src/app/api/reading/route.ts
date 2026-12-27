import { NextRequest } from 'next/server'
import { withUser } from '@/lib/api'
import { books, Focus, FOCUSES, Level, LEVELS, readAround, sections, suggestVerses } from '@/lib/reading'

export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams
  const around = p.get('around')
  return withUser(async userId => {
    if (around !== null) return { verses: await readAround(userId, Number(around)) }
    const level = p.get('level') ?? ''
    const focus = p.get('focus') as Focus
    return {
      books: books(),
      sections: sections(),
      ...(await suggestVerses(userId, {
        level: Object.hasOwn(LEVELS, level) ? (level as Level) : undefined,
        focus: FOCUSES.includes(focus) ? focus : undefined,
        words: p.getAll('word').slice(0, 20),
        countStudying: p.get('countStudying') === 'true',
        book: p.get('book') || undefined,
        limit: Math.min(Math.max(Number(p.get('limit')) || 10, 1), 50),
        offset: Math.max(Number(p.get('offset')) || 0, 0),
      })),
    }
  })
}
