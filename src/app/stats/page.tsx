import { SignedIn } from '@/components/auth/SignedIn'
import { Stats } from '@/components/stats/Stats'

export default function Page() {
  return (
    <SignedIn title="progress">
      <div className="max-w-4xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold text-stone-800 mb-6">Progress</h1>
        <Stats />
      </div>
    </SignedIn>
  )
}
