'use client'

import { useEffect } from 'react'
import { useVocabStatus } from '@/hooks/useVocabStatus'
import { useSession } from 'next-auth/react'
import { useSearch } from '@/hooks/useSearch'
import { useFlashcards } from '@/hooks/useFlashcards'
import { SearchBar } from '@/components/search/SearchBar'
import { SearchResults } from '@/components/search/SearchResults'

export default function DictionaryPage() {
  const { data: session } = useSession()
  const { query, setQuery, results, isLoading } = useSearch()
  const { checkBookmarks, isBookmarked, toggleBookmark } = useFlashcards()

  const { words, loadStatuses, setStatus, error } = useVocabStatus()

  useEffect(() => {
    if (session && results.length > 0) {
      const strongsIds = results.map(r => r.entry.strongsId)
      checkBookmarks(strongsIds)
      loadStatuses(strongsIds)
    }
  }, [session, results, checkBookmarks, loadStatuses])

  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      <div className="mb-8">
        <SearchBar query={query} onChange={setQuery} isLoading={isLoading} />
      </div>

      {error && <p role="alert" className="text-sm text-red-600 mb-3">{error}</p>}

      <SearchResults
        results={results}
        isLoading={isLoading}
        query={query}
        isBookmarked={isBookmarked}
        onToggleBookmark={toggleBookmark}
        words={words}
        onSetStatus={setStatus}
      />
    </div>
  )
}
