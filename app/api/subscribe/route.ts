import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import Stripe from 'stripe'
import { getSupabase } from '@/lib/supabase'
import { prepareCheckout } from '@/lib/stripeAccess'

export const dynamic = 'force-dynamic'

async function getStripeKey(): Promise<string | null> {
  // Try env var first
  if (process.env.STRIPE_SECRET_KEY) return process.env.STRIPE_SECRET_KEY
  // Fall back to Supabase config table
  try {
    const supabase = getSupabase()
    const { data } = await supabase
      .from('config')
      .select('value')
      .eq('key', 'stripe_secret_key')
      .single()
    return data?.value ?? null
  } catch {
    return null
  }
}

export async function POST(req: NextRequest) {
  const stripeKey = await getStripeKey()
  if (!stripeKey) {
    return Response.json({ error: 'Stripe not configured' }, { status: 500 })
  }
  const stripe = new Stripe(stripeKey)
  const { userId } = await auth()
  if (!userId) {
    return Response.json({ error: 'Not logged in' }, { status: 401 })
  }

  const { origin, referral, skipTrial } = await req.json()

  // Already subscribed? Send them to manage it instead of paying twice.
  const prep = await prepareCheckout(stripe, userId, 'family', `${origin}/`)
  if ('portalUrl' in prep) return Response.json({ url: prep.portalUrl, alreadySubscribed: true })

  // Create a Stripe checkout session with clerkUserId in metadata
  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    ...(prep.customerId ? { customer: prep.customerId } : {}),
    payment_method_types: ['card'],
    line_items: [
      {
        price_data: {
          currency: 'usd',
          recurring: { interval: 'month' },
          product_data: { name: 'Word Up Lesson Generator' },
          unit_amount: 999, // $9.99
        },
        quantity: 1,
      },
    ],
    // The user id also goes on the subscription itself, so cancellations and
    // renewals can be matched to this person.
    subscription_data: {
      metadata: { clerkUserId: userId, planKind: 'family' },
      ...(skipTrial ? {} : { trial_period_days: 30 }),
    },
    payment_method_collection: 'always',
    metadata: {
      clerkUserId: userId,
      ...(referral?.trim() ? { referralSource: referral.trim() } : {}),
    },
    success_url: `${origin}/subscribe/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/subscribe`,
  })

  return Response.json({ url: session.url })
}
