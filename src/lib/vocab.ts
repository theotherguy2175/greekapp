import { prisma } from './prisma'
import { LEMMAS, Lemma, TOTAL_LEMMAS, TOTAL_OCCURRENCES, getLemma, resolveWord, searchLemmas } from './lemmas'

export const STATUSES = ['known', 'learning', 'review', 'unseen'] as const
export type Status = (typeof STATUSES)[number]
export const isStatus = (s: unknown): s is Status => STATUSES.includes(s as Status)

export const TIME_ZONE = process.env.APP_TIME_ZONE || 'America/New_York'
const day = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(d)

export async function getStatus(userId: string, lemma: string): Promise<Status> {
  const row = await prisma.vocabStatus.findUnique({ where: { userId_lemma: { userId, lemma } } })
  return (row?.status as Status) ?? 'unseen'
}

// Returns false when nothing changed, so repeating a call never adds history
export async function setStatus(userId: string, lemma: string, status: Status, source: string, at = new Date()) {
  if (!getLemma(lemma)) throw new Error(`Not a New Testament lemma: ${lemma}`)
  const from = await getStatus(userId, lemma)
  if (from === status) return false
  const where = { userId_lemma: { userId, lemma } }
  await prisma.$transaction([
    status === 'unseen'
      ? prisma.vocabStatus.delete({ where })
      : prisma.vocabStatus.upsert({
          where,
          create: { userId, lemma, status, updatedAt: at },
          update: { status, updatedAt: at },
        }),
    prisma.statusEvent.create({ data: { userId, lemma, fromStatus: from, toStatus: status, source, at } }),
  ])
  return true
}

// Set the status of typed words (any form). Ambiguous and unknown words are reported, never guessed.
export async function setWords(userId: string, words: string[], status: Status, source: string) {
  const updated: string[] = []
  const unchanged: string[] = []
  const unknown: string[] = []
  const ambiguous: { word: string; lemmas: string[] }[] = []
  for (const word of words) {
    const hits = resolveWord(word)
    if (hits.length === 0) unknown.push(word)
    else if (hits.length > 1) ambiguous.push({ word, lemmas: hits.map(h => h.lemma) })
    else ((await setStatus(userId, hits[0].lemma, status, source)) ? updated : unchanged).push(hits[0].lemma)
  }
  return { updated, unchanged, unknown, ambiguous }
}

export async function statusMap(userId: string): Promise<Map<string, Status>> {
  const rows = await prisma.vocabStatus.findMany({ where: { userId } })
  return new Map(rows.map(r => [r.lemma, r.status as Status]))
}

export async function listVocabulary(
  userId: string,
  { status, q, limit = 50, offset = 0 }: { status?: Status; q?: string; limit?: number; offset?: number } = {},
) {
  const statuses = await statusMap(userId)
  let rows: Lemma[] = q?.trim() ? searchLemmas(q) : LEMMAS
  if (status) rows = rows.filter(l => (statuses.get(l.lemma) ?? 'unseen') === status)
  return {
    total: rows.length,
    words: rows.slice(offset, offset + limit).map(l => ({ ...l, status: statuses.get(l.lemma) ?? 'unseen' })),
  }
}

const percent = (occurrences: number) => Math.round((occurrences / TOTAL_OCCURRENCES) * 10000) / 100

function summarize(statuses: Map<string, Status>) {
  const counts = { known: 0, learning: 0, review: 0 }
  let covered = 0
  for (const [lemma, status] of statuses) {
    if (status === 'unseen') continue
    counts[status]++
    if (status === 'known') covered += getLemma(lemma)?.count ?? 0
  }
  return { ...counts, coveredOccurrences: covered, coveragePercent: percent(covered) }
}

export async function getStats(userId: string) {
  const s = summarize(await statusMap(userId))
  return {
    ...s,
    unseen: TOTAL_LEMMAS - s.known - s.learning - s.review,
    totalLemmas: TOTAL_LEMMAS,
    totalOccurrences: TOTAL_OCCURRENCES,
  }
}

// One point per day that had a change: the totals at the end of that day
export async function getHistory(userId: string) {
  const events = await prisma.statusEvent.findMany({ where: { userId }, orderBy: [{ at: 'asc' }, { id: 'asc' }] })
  const state = new Map<string, Status>()
  const points: ({ date: string } & ReturnType<typeof summarize>)[] = []
  for (let i = 0; i < events.length; i++) {
    state.set(events[i].lemma, events[i].toStatus as Status)
    const date = day(events[i].at)
    if (events[i + 1] && day(events[i + 1].at) === date) continue
    points.push({ date, ...summarize(state) })
  }
  return points
}
