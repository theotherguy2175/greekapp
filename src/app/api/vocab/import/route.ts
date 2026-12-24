import { NextRequest } from 'next/server'
import { withUser } from '@/lib/api'
import { CardError } from '@/lib/cards'
import { importNote } from '@/lib/seed'

export async function POST(request: NextRequest) {
  return withUser(async userId => {
    const { note, dryRun, overwrite } = await request.json()
    if (typeof note !== 'string' || note.length > 100_000) throw new CardError('Paste the note text', 400)
    return importNote(userId, note, { dryRun: !!dryRun, overwrite: !!overwrite })
  })
}
