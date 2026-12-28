import { NextRequest } from 'next/server'
import { withUser } from '@/lib/api'
import { lemmaForStrongs } from '@/lib/lemmas'
import { statusMap } from '@/lib/vocab'

// The vocabulary word behind each dictionary entry. Entries not in the New Testament are left out.
export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams
  const ids = (p.get('strongsIds') ?? '').split(',').filter(Boolean).slice(0, 50)
  return withUser(async userId => {
    const statuses = await statusMap(userId)
    const words: Record<string, { lemma: string; status: string }> = {}
    for (const id of ids) {
      const hit = lemmaForStrongs(id)
      if (hit) words[id] = { lemma: hit.lemma, status: statuses.get(hit.lemma) ?? 'unseen' }
    }
    return { words }
  })
}
