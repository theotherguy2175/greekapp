import { NextRequest } from 'next/server'
import { withUser } from '@/lib/api'
import { reviewCard } from '@/lib/cards'

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return withUser(async userId => reviewCard(userId, (await params).id, Number((await request.json()).rating)))
}
