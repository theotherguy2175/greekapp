import { NextRequest } from 'next/server'
import { withUser } from '@/lib/api'
import { deleteCard, updateCard } from '@/lib/cards'

type Context = { params: Promise<{ id: string }> }

export async function PUT(request: NextRequest, { params }: Context) {
  return withUser(async userId => ({ card: await updateCard(userId, (await params).id, await request.json()) }))
}

export async function DELETE(_request: NextRequest, { params }: Context) {
  return withUser(async userId => {
    await deleteCard(userId, (await params).id)
    return { success: true }
  })
}
