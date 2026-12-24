import { withUser } from '@/lib/api'
import { getHistory, getStats } from '@/lib/vocab'

export async function GET() {
  return withUser(async userId => ({ stats: await getStats(userId), history: await getHistory(userId) }))
}
