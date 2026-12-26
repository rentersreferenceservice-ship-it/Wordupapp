import { auth } from '@clerk/nextjs/server'
import Stripe from 'stripe'
import { findLiveSubscription } from '@/lib/stripeAccess'
import DonateClient from './DonateClient'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Donate what you can | Word Up',
  description: 'Word Up’s lesson library, games, coloring pages and lesson maker are free. Give what you can to keep them going.',
  alternates: { canonical: '/donate' },
}

export default async function DonatePage() {
  // A family member still on the $9.99 plan can switch it to any amount.
  let currentPlan: { amount: number } | null = null
  const { userId } = await auth()
  if (userId && process.env.STRIPE_SECRET_KEY) {
    try {
      const live = await findLiveSubscription(new Stripe(process.env.STRIPE_SECRET_KEY), userId, 'family')
      const cents = live?.items?.data?.[0]?.price?.unit_amount
      if (live && cents) currentPlan = { amount: cents / 100 }
    } catch { /* show the normal page */ }
  }
  return <DonateClient currentPlan={currentPlan} />
}
