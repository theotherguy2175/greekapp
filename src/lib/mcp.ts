// MCP tools over the same functions the website uses. One server per request (stateless).
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { createCard, deleteCard, listCards, reviewCard, updateCard } from './cards'
import { resolveWord } from './lemmas'
import { importNote } from './seed'
import { getHistory, getStats, getStatus, listVocabulary, setWords, STATUSES } from './vocab'

const reply = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value) }] })

const INSTRUCTIONS = `Koine Greek study: New Testament vocabulary status, flashcards and progress.
Statuses: known (recalled unprompted), learning (taught, not yet recalled cold), review (missed or mixed up), unseen.
Words are counted by lemma, so any inflected form (θεόν, "theon") counts once as θεός. Words may be Greek or
transliterated (ē=η, ō=ω). After a tutoring session record results with set_word_status. This app is the
master record of what the user knows.`

const read = { readOnlyHint: true }

export function buildServer(userId: string) {
  const server = new McpServer({ name: 'koine-search', version: '1.0.0' }, { instructions: INSTRUCTIONS })
  const status = z.enum(STATUSES)

  server.registerTool('lookup_word', {
    description: 'Find the lemma, gloss, New Testament frequency and your status for a word in any form.',
    inputSchema: { word: z.string().max(100) },
    annotations: read,
  }, async ({ word }) => reply(await Promise.all(
    resolveWord(word).slice(0, 10).map(async l => ({ ...l, status: await getStatus(userId, l.lemma) })))))

  server.registerTool('set_word_status', {
    description: 'Set the status of one or more words. Ambiguous or unknown words are returned, not guessed.',
    inputSchema: { words: z.array(z.string().max(100)).min(1).max(200), status },
  }, async a => reply(await setWords(userId, a.words, a.status, 'mcp')))

  server.registerTool('list_vocabulary', {
    description: 'New Testament lemmas, most frequent first. Filter by status ("unseen" suggests what to learn next).',
    inputSchema: {
      status: status.optional(),
      query: z.string().max(100).optional(),
      limit: z.number().int().min(1).max(200).default(50),
      offset: z.number().int().min(0).default(0),
    },
    annotations: read,
  }, async a => reply(await listVocabulary(userId, { ...a, q: a.query })))

  server.registerTool('get_stats', {
    description: 'Known, learning, review and unseen lemma counts, and percent of NT word occurrences known.',
    annotations: read,
  }, async () => reply(await getStats(userId)))

  server.registerTool('get_history', {
    description: 'Totals at the end of each day something changed, for plotting progress.',
    annotations: read,
  }, async () => reply(await getHistory(userId)))

  server.registerTool('import_lexicon_note', {
    description: 'Import the "Koine Greek lexicon" note (its sections and Update lines). By default only fills ' +
      'words that have no status yet. Use dry_run first.',
    inputSchema: {
      note: z.string().max(100_000),
      dry_run: z.boolean().default(false),
      overwrite: z.boolean().default(false),
    },
  }, async a => reply(await importNote(userId, a.note, { dryRun: a.dry_run, overwrite: a.overwrite })))

  server.registerTool('list_flashcards', {
    description: 'Flashcards. due_only returns those ready for review.',
    inputSchema: { due_only: z.boolean().default(false) },
    annotations: read,
  }, async a => reply(await listCards(userId, { dueOnly: a.due_only })))

  server.registerTool('create_flashcard', {
    description: 'Create a flashcard. It is linked to a lemma when the word is unambiguous.',
    inputSchema: { front: z.string().max(2000), back: z.string().max(2000), lemma: z.string().max(100).optional() },
  }, async a => reply(await createCard(userId, a)))

  server.registerTool('update_flashcard', {
    description: 'Change the text or linked word of a flashcard.',
    inputSchema: {
      id: z.string(),
      front: z.string().max(2000).optional(),
      back: z.string().max(2000).optional(),
      lemma: z.string().max(100).optional(),
    },
  }, async ({ id, ...changes }) => reply(await updateCard(userId, id, changes)))

  server.registerTool('delete_flashcard', {
    description: 'Permanently delete a flashcard.',
    inputSchema: { id: z.string() },
    annotations: { destructiveHint: true },
  }, async ({ id }) => {
    await deleteCard(userId, id)
    return reply({ deleted: id })
  })

  server.registerTool('review_flashcard', {
    description: 'Record a review: again (missed), hard, good or easy. Schedules the next one and updates word status.',
    inputSchema: { id: z.string(), rating: z.enum(['again', 'hard', 'good', 'easy']) },
  }, async a => reply(await reviewCard(userId, a.id, ['again', 'hard', 'good', 'easy'].indexOf(a.rating) + 1)))

  return server
}
