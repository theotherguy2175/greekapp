import { redirect } from 'next/navigation'
import { SignUpForm } from '@/components/auth/SignUpForm'

export const dynamic = 'force-dynamic'

export default function SignUpPage() {
  if (process.env.ALLOW_SIGNUP !== 'true') redirect('/auth/signin')
  return (
    <div className="max-w-sm mx-auto px-4 py-12">
      <h1 className="text-2xl font-bold text-stone-800 mb-6 text-center">Create an account</h1>
      <SignUpForm />
    </div>
  )
}
