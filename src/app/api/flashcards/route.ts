import { NextRequest } from 'next/server'
import { withUser } from '@/lib/api'
import { createCard, listCards } from '@/lib/cards'

export async function GET(request: NextRequest) {
  return withUser(async userId => {
    const ids = request.nextUrl.searchParams.get('strongsIds')?.split(',').filter(Boolean)
    if (!ids?.length) return { cards: await listCards(userId) }
    const cards = await listCards(userId, { strongsIds: ids })
    return { bookmarked: Object.fromEntries(ids.map(id => [id, cards.find(c => c.strongsId === id)?.id ?? null])) }
  })
}

export async function POST(request: NextRequest) {
  return withUser(async userId => ({ card: await createCard(userId, await request.json()) }))
}
