import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import Stripe from 'stripe'
import { findLiveSubscription, storedCustomerId } from '@/lib/stripeAccess'

export const dynamic = 'force-dynamic'

// Pay what you can: a one-time or monthly donation of any amount.
// No account needed. A signed-in family subscriber can choose to switch their
// $9.99 plan to this monthly donation (the old plan stops at the end of the
// month they've paid for — handled by the Stripe webhook).
export async function POST(req: NextRequest) {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) return Response.json({ error: 'Donations aren’t set up yet.' }, { status: 500 })
  const body = await req.json().catch(() => ({}))
  const dollars = Number(body.amount)
  if (!Number.isFinite(dollars) || dollars < 1 || dollars > 1000) {
    return Response.json({ error: 'Please choose an amount from $1 to $1,000.' }, { status: 400 })
  }
  const cents = Math.round(dollars * 100)
  const monthly = body.monthly === true
  const origin = typeof body.origin === 'string' && /^https?:\/\//.test(body.origin) ? body.origin : 'https://www.worduplessongenerator.com'

  const { userId } = await auth()
  const stripe = new Stripe(key)

  let customer: string | null = null
  let replaces: string | null = null
  if (userId) {
    customer = await storedCustomerId(userId).catch(() => null)
    if (monthly && body.replaceSubscription === true) {
      const live = await findLiveSubscription(stripe, userId, 'family', { customerId: customer })
      if (live) {
        replaces = live.id
        customer = typeof live.customer === 'string' ? live.customer : live.customer.id
      }
    }
  }

  const metadata: Record<string, string> = { planKind: 'donation', ...(userId ? { clerkUserId: userId } : {}), ...(replaces ? { replacesSubscription: replaces } : {}) }
  const session = await stripe.checkout.sessions.create({
    mode: monthly ? 'subscription' : 'payment',
    ...(customer ? { customer } : {}),
    ...(monthly ? {} : { submit_type: 'donate' as const }),
    line_items: [{
      price_data: {
        currency: 'usd',
        ...(monthly ? { recurring: { interval: 'month' as const } } : {}),
        product_data: { name: monthly ? 'Word Up — Monthly donation' : 'Word Up — Donation' },
        unit_amount: cents,
      },
      quantity: 1,
    }],
    ...(monthly
      ? { subscription_data: { metadata } }
      : { payment_intent_data: { metadata } }),
    metadata,
    success_url: `${origin}/donate/thanks`,
    cancel_url: `${origin}/donate`,
  })
  return Response.json({ url: session.url })
}
