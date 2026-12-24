import { LexiconEntry, Spelling } from '@/types/lexicon'
import { accentKey, formKey } from '@/lib/lexicon/transliteration'

const GREEK_FONT = { fontFamily: "'Noto Serif', serif" }

// An acute on the last syllable turns into a grave when another word follows
function endsInAcute(word: string): boolean {
  return /́ͅ?[^αεηιουώ]*$/.test(word.normalize('NFD').toLowerCase())
}

interface SpellingNoteProps {
  entry: LexiconEntry
  form: string
  spelling?: Spelling
}

export function SpellingNote({ entry, form, spelling }: SpellingNoteProps) {
  // τίς is the exception: it always keeps its acute
  const grave = accentKey(form) === accentKey(entry.greek) && endsInAcute(entry.greek) && entry.strongsId !== 'G5101'
  if (!spelling && !grave) return null

  return (
    <div className="mt-3 rounded-lg bg-stone-50 border border-stone-200 p-3 text-sm text-stone-600">
      {spelling && (
        <>
          <p className="font-medium text-stone-700">Why it’s spelled this way</p>
          <p className="mt-1">{spelling.why}</p>
          <ul className="mt-2 space-y-1">
            {spelling.variants.map(v => {
              const current = formKey(v.form) === formKey(form)
              return (
                <li key={v.form} className={`rounded px-2 py-1 ${current ? 'bg-amber-100 text-stone-800' : ''}`}>
                  <span className="text-base font-semibold" style={GREEK_FONT}>{v.form}</span>
                  {' '}{v.when}
                  {v.change && <span className="text-stone-500"> ({v.change})</span>}
                  {v.example && (
                    <span className="block text-stone-500">
                      <span style={GREEK_FONT}>{v.example}</span> · {v.ref}
                    </span>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
      {grave && (
        <p className={spelling ? 'mt-2' : ''}>
          In a sentence, the accent leans the other way (grave, as in{' '}
          <span style={GREEK_FONT}>{entry.greek.normalize('NFD').replace(/́/g, '̀').normalize('NFC')}</span>)
          when another word follows directly. It is the same word.
        </p>
      )}
    </div>
  )
}
