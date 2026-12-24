import { NextRequest } from 'next/server'
import { withUser } from '@/lib/api'
import { CardError } from '@/lib/cards'
import { getLemma } from '@/lib/lemmas'
import { isStatus, listVocabulary, setStatus } from '@/lib/vocab'

export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams
  const status = p.get('status')
  return withUser(userId =>
    listVocabulary(userId, {
      status: isStatus(status) ? status : undefined,
      q: p.get('q')?.slice(0, 100) ?? undefined,
      limit: Math.min(Math.max(Number(p.get('limit')) || 50, 1), 200),
      offset: Math.max(Number(p.get('offset')) || 0, 0),
    }),
  )
}

export async function PUT(request: NextRequest) {
  return withUser(async userId => {
    const { lemma, status } = await request.json()
    if (typeof lemma !== 'string' || !getLemma(lemma) || !isStatus(status))
      throw new CardError('Unknown lemma or status', 400)
    await setStatus(userId, getLemma(lemma)!.lemma, status, 'web')
    return { success: true }
  })
}
