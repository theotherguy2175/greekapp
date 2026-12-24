// Imports the "Koine Greek lexicon" note from Second Brain: "## Known (n)" style sections
// followed by dated "Update" lines. Words are transliterated and may be inflected forms.
import { Lemma, resolveWord } from './lemmas'
import { setStatus, statusMap, Status } from './vocab'

interface Entry {
  forms: string[]
  status: Status
  date: string
}

export function parseNote(note: string) {
  const entries: Entry[] = []
  const unparsed: string[] = []
  const baseDate = note.match(/^- (\d{4}-\d{2}-\d{2})/m)?.[1] ?? new Date().toISOString().slice(0, 10)
  // Glosses in parentheses may contain semicolons and other words, so drop them first
  const plain = note.replace(/\([^()]*\)/g, '')
  const add = (list: string, status: string, date: string) => {
    for (const item of list.replace(/\.\s*$/, '').split(';')) {
      const forms = item.split(/[,/]|\band\b/).map(s => s.trim()).filter(Boolean)
      if (forms.length) entries.push({ forms, status: status.toLowerCase() as Status, date })
    }
  }

  let section: string | undefined
  for (const line of plain.split('\n').map(l => l.trim())) {
    const heading = line.match(/^##\s+(\w+)/)
    const update = line.match(/^Update (\d{4}-\d{2}-\d{2}):\s*(.*)$/)
    if (heading) {
      section = /^(known|learning|review)$/i.test(heading[1]) ? heading[1] : undefined
    } else if (update) {
      section = undefined
      let understood = false
      for (const sentence of update[2].split(/\.(?:\s+|$)/)) {
        const added = sentence.match(/added to (known|learning|review):\s*(.+)$/i)
        const moved = sentence.match(/moved (.+?) from \w+ to (known|learning|review)/i)
        if (added) add(added[2], added[1], update[1])
        else if (moved) add(moved[1], moved[2], update[1])
        understood ||= !!(added || moved)
      }
      if (!understood) unparsed.push(line)
    } else if (section && line) {
      add(line, section, baseDate)
    }
  }
  return { entries, unparsed }
}

// Forms listed together belong to one word if they share a lemma (kosmos, kosmon)
function lemmasFor(forms: string[]) {
  const found = forms.map(form => ({ form, hits: resolveWord(form) })).filter(f => f.hits.length)
  const unknown: string[] = found.length ? [] : [forms.join(' / ')]
  const ambiguous: string[] = []
  let shared: Lemma[] = found[0]?.hits ?? []
  for (const f of found.slice(1)) shared = shared.filter(l => f.hits.includes(l))
  if (shared.length === 1) return { lemmas: [shared[0].lemma], unknown, ambiguous }
  const lemmas: string[] = []
  for (const f of found) {
    if (f.hits.length === 1) lemmas.push(f.hits[0].lemma)
    else ambiguous.push(`${f.form}: ${f.hits.map(h => h.lemma).join(' or ')}`)
  }
  return { lemmas, unknown, ambiguous }
}

export function planImport(note: string) {
  const { entries, unparsed } = parseNote(note)
  const words = new Map<string, { status: Status; date: string; from: Set<string> }>()
  const unknown: string[] = []
  const ambiguous: string[] = []
  for (const entry of entries) {
    const r = lemmasFor(entry.forms)
    unknown.push(...r.unknown)
    ambiguous.push(...r.ambiguous)
    for (const lemma of new Set(r.lemmas)) {
      const from = words.get(lemma)?.from ?? new Set<string>()
      from.add(entry.forms.join(', '))
      // Later lines win
      words.set(lemma, { status: entry.status, date: entry.date, from })
    }
  }
  const merged = [...words]
    .filter(([, w]) => w.from.size > 1)
    .map(([lemma, w]) => ({ lemma, entries: [...w.from] }))
  const counts = { known: 0, learning: 0, review: 0, unseen: 0 }
  for (const w of words.values()) counts[w.status]++
  return { words, counts, merged, unknown, ambiguous, unparsed }
}

// By default only fills in words with no status yet, so re-running never undoes later study
export async function importNote(userId: string, note: string, { dryRun = false, overwrite = false } = {}) {
  const plan = planImport(note)
  const existing = await statusMap(userId)
  let changed = 0
  const kept: string[] = []
  for (const [lemma, w] of [...plan.words].sort((a, b) => a[1].date.localeCompare(b[1].date))) {
    const now = existing.get(lemma)
    if (now === w.status) continue
    if (now && !overwrite) {
      kept.push(`${lemma} stays ${now} (note says ${w.status})`)
      continue
    }
    const noon = new Date(`${w.date}T12:00:00Z`)
    if (!dryRun) await setStatus(userId, lemma, w.status, 'import', noon > new Date() ? new Date() : noon)
    changed++
  }
  const { counts, merged, unknown, ambiguous, unparsed } = plan
  return { dryRun, changed, words: plan.words.size, counts, merged, unknown, ambiguous, unparsed, kept }
}
