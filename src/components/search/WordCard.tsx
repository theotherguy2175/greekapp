'use client'

import { useState } from 'react'
import { useSession } from 'next-auth/react'
import { LexiconEntry, Spelling } from '@/types/lexicon'
import { SpellingNote } from './SpellingNote'
import { accentKey } from '@/lib/lexicon/transliteration'
import { clsx } from 'clsx'
import { STATUS_COLORS } from '@/components/vocab/colors'
import type { VocabStatus, VocabWords } from '@/hooks/useVocabStatus'

interface WordCardProps {
  entry: LexiconEntry
  matchType: 'exact' | 'prefix' | 'fuzzy'
  form?: { greek: string; grammar: string }
  spelling?: Spelling
  typed: string
  isBookmarked: boolean
  onToggleBookmark: () => void
  word?: VocabWords[string]
  onSetStatus: (lemma: string, status: VocabStatus) => void
}

export function WordCard({ entry, matchType, form, spelling, typed, isBookmarked, onToggleBookmark, word, onSetStatus }: WordCardProps) {
  const { data: session } = useSession()
  const [expanded, setExpanded] = useState(false)
  const [bookmarking, setBookmarking] = useState(false)

  const handleBookmark = async () => {
    setBookmarking(true)
    try {
      await onToggleBookmark()
    } finally {
      setBookmarking(false)
    }
  }

  return (
    <div className="bg-white rounded-xl border border-stone-200 shadow-sm hover:shadow-md transition-shadow p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          {/* Top: transliteration + quick English */}
          <div className="flex items-baseline gap-2 flex-wrap">
            <h3 className="text-2xl font-bold text-stone-800">
              {entry.transliteration}
            </h3>
            {matchType === 'fuzzy' && (
              <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700">
                root form
              </span>
            )}
          </div>

          {form && (
            <p className="mt-1 text-sm text-stone-500">
              <span className="text-base text-stone-700" style={{ fontFamily: "'Noto Serif', serif" }}>
                {form.greek}
              </span>{' '}
              {accentKey(form.greek) !== accentKey(entry.greek) && <>is a form of {entry.greek}{' '}</>}
              · {form.grammar}
              {/* Show Latin-letter input next to the Greek it matched */}
              {/^[a-z]+$/i.test(typed) && <> · you typed “{typed}”</>}
            </p>
          )}

          <p className="mt-1 text-xl text-amber-800 font-semibold">
            {entry.shortDef}
          </p>

          {form && <SpellingNote entry={entry} form={form.greek} spelling={spelling} />}

          {/* Divider */}
          <div className="mt-3 pt-3 border-t border-stone-100">
            {/* Greek word + Strong's number */}
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-lg text-stone-600" style={{ fontFamily: "'Noto Serif', serif" }}>
                {entry.greek}
              </span>
              <span className="text-sm text-stone-400">
                ({entry.pronunciation})
              </span>
              <a
                href={`https://www.blueletterbible.org/lexicon/${entry.strongsId.toLowerCase()}/kjv/tr/0-1/`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-amber-100 text-amber-800 hover:bg-amber-200 transition-colors"
                onClick={e => e.stopPropagation()}
              >
                {entry.strongsId} ↗
              </a>
            </div>

            {/* Full Dodson definition */}
            {entry.fullDef !== entry.shortDef && (
              <p className="mt-1.5 text-sm text-stone-600">
                {entry.fullDef}
              </p>
            )}

            {(entry.strongsDef || entry.derivation) && (
              <button
                onClick={() => setExpanded(!expanded)}
                className="mt-2 text-sm text-amber-700 hover:text-amber-800 font-medium transition-colors"
              >
                {expanded ? 'Show less' : 'Show more'}
              </button>
            )}

            {expanded && (
              <div className="mt-3 space-y-2 text-sm text-stone-600">
                {entry.strongsDef && (
                  <p>
                    <span className="font-medium text-stone-700">Strong&apos;s:</span>{' '}
                    {entry.strongsDef}
                  </p>
                )}
                {entry.derivation && (
                  <p>
                    <span className="font-medium text-stone-700">Derivation:</span>{' '}
                    {entry.derivation}
                  </p>
                )}
              </div>
            )}
          </div>

          {session && (
            <div className="mt-3 pt-3 border-t border-stone-100 flex flex-wrap items-center gap-2 text-sm">
              <button
                onClick={handleBookmark}
                disabled={bookmarking}
                className={clsx('px-3 py-1.5 rounded-lg font-medium disabled:opacity-50',
                  isBookmarked ? 'bg-amber-100 text-amber-800' : 'bg-stone-100 text-stone-700 hover:bg-stone-200')}
                title={isBookmarked ? 'Remove from flash cards' : 'Add to flash cards'}
              >
                {isBookmarked ? '★ In flash cards' : '☆ Add flash card'}
              </button>
              {word && (
                <label className="flex items-center gap-1.5 text-stone-500">
                  Vocabulary
                  <select
                    value={word.status}
                    onChange={e => onSetStatus(word.lemma, e.target.value as VocabStatus)}
                    className={clsx('rounded-lg px-2 py-1.5 capitalize', STATUS_COLORS[word.status])}
                  >
                    <option value="unseen">unseen</option>
                    <option value="learning">learning</option>
                    <option value="review">review</option>
                    <option value="known">known</option>
                  </select>
                </label>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
