import { SignedIn } from '@/components/auth/SignedIn'
import { Reader } from '@/components/reading/Reader'

export default function Page() {
  return (
    <SignedIn title="reading">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold text-stone-800 mb-6">Read</h1>
        <Reader />
      </div>
    </SignedIn>
  )
}
