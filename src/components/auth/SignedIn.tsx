'use client'

import Link from 'next/link'
import { useSession } from 'next-auth/react'

export function SignedIn({ title, children }: { title: string; children: React.ReactNode }) {
  const { data: session, status } = useSession()
  if (status === 'loading') {
    return <div className="py-12 text-center text-stone-400">Loading…</div>
  }
  if (!session) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-stone-800 mb-3">Sign in to see your {title}</h1>
        <Link href="/auth/signin" className="inline-block px-6 py-2.5 bg-amber-700 text-white rounded-lg font-medium hover:bg-amber-800">
          Sign in
        </Link>
      </div>
    )
  }
  return <>{children}</>
}
