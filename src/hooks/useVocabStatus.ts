'use client'

import { useCallback, useState } from 'react'

export type VocabStatus = 'known' | 'learning' | 'review' | 'unseen'
export type VocabWords = Record<string, { lemma: string; status: VocabStatus }>

// Vocabulary status of the dictionary entries on screen, keyed by Strong's number
export function useVocabStatus() {
  const [words, setWords] = useState<VocabWords>({})
  const [error, setError] = useState('')

  const loadStatuses = useCallback(async (strongsIds: string[]) => {
    const res = await fetch(`/api/vocab/status?strongsIds=${strongsIds.join(',')}`)
    if (!res.ok) return
    const data = await res.json()
    setWords(prev => ({ ...prev, ...data.words }))
  }, [])

  const setStatus = useCallback(async (lemma: string, status: VocabStatus) => {
    const res = await fetch('/api/vocab', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lemma, status }),
    })
    if (!res.ok) return setError('Could not save')
    setError('')
    // Two dictionary entries can share one word
    setWords(prev => Object.fromEntries(
      Object.entries(prev).map(([id, w]) => [id, w.lemma === lemma ? { lemma, status } : w]),
    ))
  }, [])

  return { words, loadStatuses, setStatus, error }
}
