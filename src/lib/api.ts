import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from './auth'
import { CardError } from './cards'

// Runs a handler for the signed-in user and turns CardError into its status code
export async function withUser(handler: (userId: string) => Promise<unknown>) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  try {
    return NextResponse.json(await handler(session.user.id), { headers: { 'cache-control': 'no-store' } })
  } catch (error) {
    if (error instanceof CardError) return NextResponse.json({ error: error.message }, { status: error.status })
    if (error instanceof SyntaxError) return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
    throw error
  }
}
