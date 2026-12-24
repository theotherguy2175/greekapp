import { SignedIn } from '@/components/auth/SignedIn'
import { Vocabulary } from '@/components/vocab/Vocabulary'

export default function Page() {
  return (
    <SignedIn title="vocabulary">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold text-stone-800 mb-6">Vocabulary</h1>
        <Vocabulary />
      </div>
    </SignedIn>
  )
}
