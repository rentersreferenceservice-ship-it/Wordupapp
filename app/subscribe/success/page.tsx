import Link from 'next/link'
import { auth } from '@clerk/nextjs/server'
import { activateVerifiedCheckout } from '@/lib/activateCheckout'
import { getUserUsage } from '@/lib/usageStore'

export const dynamic = 'force-dynamic'

export default async function SubscribeSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>
}) {
  const { session_id } = await searchParams

  // Backup to the Stripe webhook: only for a finished checkout that belongs to
  // the signed-in person and whose subscription (or free trial) is live.
  const { userId } = await auth()
  const activated = await activateVerifiedCheckout(session_id, userId, 'family')
  const active = !!activated || (userId ? (await getUserUsage(userId).catch(() => null))?.isSubscribed ?? false : false)

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-md bg-white/90 backdrop-blur-sm rounded-3xl shadow-xl p-8 text-center">
        <div className="text-5xl mb-4">{active ? '🎉' : '⏳'}</div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">{active ? 'You’re all set!' : 'Almost there'}</h1>
        <p className="text-gray-600 mb-6">
          {active
            ? 'Welcome to Word Up. Generate and print as many lessons as you need — your subscription is active now.'
            : 'We’re confirming your subscription with Stripe. This usually takes less than a minute — refresh this page in a moment.'}
        </p>
        <Link
          href="/"
          className="bg-[#2a1f17] text-white px-6 py-3 rounded-lg font-medium text-sm hover:bg-[#5a4a3a] transition-colors inline-block"
        >
          Start Generating Lessons
        </Link>
      </div>
    </main>
  )
}
