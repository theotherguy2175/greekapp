'use client'

import { useEffect, useState } from 'react'
import { getProviders, signIn } from 'next-auth/react'
import { useRouter } from 'next/navigation'

export function SignInForm() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [pocketId, setPocketId] = useState(false)
  const [demo, setDemo] = useState(false)

  useEffect(() => {
    getProviders().then(p => {
      setPocketId(!!p?.['pocket-id'])
      setDemo(!!p?.demo)
    })
    // next-auth sends failed Pocket ID sign-ins back here with ?error=
    if (new URLSearchParams(window.location.search).has('error')) {
      queueMicrotask(() => setError('Sign in failed, or this account is not allowed'))
    }
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    const result = await signIn('credentials', {
      email,
      password,
      redirect: false,
    })

    setLoading(false)

    if (result?.error) {
      setError('Invalid email or password')
    } else {
      router.push('/')
      router.refresh()
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {demo && (
        <button
          type="button"
          onClick={() => signIn('demo', { callbackUrl: '/' })}
          className="w-full py-2.5 px-4 rounded-lg bg-stone-800 text-white font-medium hover:bg-stone-900 transition-colors"
        >
          Sign in as demo (local testing)
        </button>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">
          {error}
        </div>
      )}

      <div>
        <label htmlFor="email" className="block text-sm font-medium text-stone-700 mb-1">
          Email
        </label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          required
          className="w-full px-4 py-2.5 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
        />
      </div>

      <div>
        <label htmlFor="password" className="block text-sm font-medium text-stone-700 mb-1">
          Password
        </label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          required
          className="w-full px-4 py-2.5 rounded-lg border border-stone-300 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
        />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full py-2.5 px-4 bg-amber-700 text-white rounded-lg font-medium hover:bg-amber-800 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 disabled:opacity-50 transition-colors"
      >
        {loading ? 'Signing in...' : 'Sign in'}
      </button>

      {pocketId && (
        <button
          type="button"
          onClick={() => signIn('pocket-id', { callbackUrl: '/' })}
          className="w-full py-2.5 px-4 rounded-lg border border-amber-700 text-amber-700 font-medium hover:bg-amber-50 transition-colors"
        >
          Sign in with Pocket ID
        </button>
      )}
    </form>
  )
}
