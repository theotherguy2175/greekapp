// Flashcards with FSRS spaced repetition
import { createEmptyCard, fsrs, Grade, State } from 'ts-fsrs'
import { prisma } from './prisma'
import { lemmaForStrongs, resolveWord } from './lemmas'
import { getStatus, setStatus, Status } from './vocab'

export class CardError extends Error {
  constructor(message: string, public status: number) {
    super(message)
  }
}

export interface CardInput {
  front?: unknown
  back?: unknown
  strongsId?: unknown
  greekWord?: unknown
  lemma?: unknown
}

const text = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 2000) : '')

// Only link a card to a word when there is no doubt which one it is
function lemmaFor(input: { lemma?: string; strongsId?: string; greekWord?: string; front: string }) {
  if (input.strongsId) {
    const hit = lemmaForStrongs(input.strongsId, input.greekWord)
    if (hit) return hit.lemma
  }
  const hits = resolveWord(input.lemma || input.greekWord || input.front)
  return hits.length === 1 ? hits[0].lemma : null
}

export async function listCards(userId: string, { dueOnly = false, strongsIds }: { dueOnly?: boolean; strongsIds?: string[] } = {}) {
  return prisma.flashcard.findMany({
    where: {
      userId,
      ...(strongsIds && { strongsId: { in: strongsIds } }),
      ...(dueOnly && { OR: [{ due: null }, { due: { lte: new Date() } }] }),
    },
    orderBy: { createdAt: 'desc' },
  })
}

export async function createCard(userId: string, input: CardInput) {
  const front = text(input.front)
  const back = text(input.back)
  if (!front || !back) throw new CardError('Front and back text are required', 400)
  const strongsId = text(input.strongsId) || undefined
  const greekWord = text(input.greekWord) || undefined
  if (strongsId) {
    const existing = await prisma.flashcard.findUnique({ where: { userId_strongsId: { userId, strongsId } } })
    if (existing) throw new CardError('This word is already bookmarked', 409)
  }
  const lemma = lemmaFor({ lemma: text(input.lemma) || undefined, strongsId, greekWord, front })
  return prisma.flashcard.create({ data: { userId, front, back, strongsId, greekWord, lemma } })
}

async function ownCard(userId: string, id: string) {
  const card = await prisma.flashcard.findUnique({ where: { id } })
  if (!card || card.userId !== userId) throw new CardError('Not found', 404)
  return card
}

export async function updateCard(userId: string, id: string, input: CardInput) {
  const card = await ownCard(userId, id)
  const front = input.front === undefined ? card.front : text(input.front)
  const back = input.back === undefined ? card.back : text(input.back)
  if (!front || !back) throw new CardError('Front and back text are required', 400)
  const given = text(input.lemma)
  const lemma = given || (front !== card.front && !card.strongsId)
    ? lemmaFor({ lemma: given || undefined, front, greekWord: card.greekWord ?? undefined })
    : card.lemma
  return prisma.flashcard.update({ where: { id }, data: { front, back, lemma } })
}

export async function deleteCard(userId: string, id: string) {
  await ownCard(userId, id)
  await prisma.flashcard.delete({ where: { id } })
}

// A recall counts as "cold" if the card was last seen at least this long ago.
// A bit under 24 h so that studying at the same time each day qualifies.
const COLD_MS = 20 * 60 * 60 * 1000

export function statusAfterReview(current: Status, rating: number, lastReviewed: Date | null, now: Date): Status {
  if (rating === 1) return 'review'
  if (lastReviewed && now.getTime() - lastReviewed.getTime() >= COLD_MS) return 'known'
  return current === 'unseen' ? 'learning' : current
}

const scheduler = fsrs()

// rating: 1 again, 2 hard, 3 good, 4 easy
export async function reviewCard(userId: string, id: string, rating: number, now = new Date()) {
  if (![1, 2, 3, 4].includes(rating)) throw new CardError('Rating must be 1 (again) to 4 (easy)', 400)
  const card = await ownCard(userId, id)
  // Cards made before words were tracked get linked on their first review
  const lemma = card.lemma ?? lemmaFor({
    strongsId: card.strongsId ?? undefined,
    greekWord: card.greekWord ?? undefined,
    front: card.front,
  })
  const current = card.reps === 0 || !card.due
    ? createEmptyCard(now)
    : {
        due: card.due,
        stability: card.stability,
        difficulty: card.difficulty,
        elapsed_days: 0,
        scheduled_days: card.scheduledDays,
        learning_steps: card.learningSteps,
        reps: card.reps,
        lapses: card.lapses,
        state: card.state as State,
        last_review: card.lastReviewed ?? undefined,
      }
  const { card: next } = scheduler.next(current, now, rating as Grade)
  const [updated] = await prisma.$transaction([
    prisma.flashcard.update({
      where: { id },
      data: {
        lemma,
        due: next.due,
        stability: next.stability,
        difficulty: next.difficulty,
        scheduledDays: next.scheduled_days,
        learningSteps: next.learning_steps,
        reps: next.reps,
        lapses: next.lapses,
        state: next.state,
        known: rating > 1,
        reviewCount: card.reviewCount + 1,
        lastReviewed: now,
      },
    }),
    prisma.reviewLog.create({ data: { userId, cardId: id, rating, at: now } }),
  ])
  let vocabStatus: Status | undefined
  if (lemma) {
    const before = await getStatus(userId, lemma)
    vocabStatus = statusAfterReview(before, rating, card.lastReviewed, now)
    await setStatus(userId, lemma, vocabStatus, 'review', now)
  }
  return { card: updated, vocabStatus }
}
