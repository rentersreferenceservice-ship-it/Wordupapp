import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import Stripe from 'stripe'
import { getSupabase } from '@/lib/supabase'
import { PLAN_PRICE, BillingPeriod } from '@/lib/practitionerStore'
import { prepareCheckout } from '@/lib/stripeAccess'

export const dynamic = 'force-dynamic'

async function getStripeKey(): Promise<string | null> {
  if (process.env.STRIPE_SECRET_KEY) return process.env.STRIPE_SECRET_KEY
  try {
    const { data } = await getSupabase().from('config').select('value').eq('key', 'stripe_secret_key').single()
    return data?.value ?? null
  } catch {
    return null
  }
}

export async function POST(req: NextRequest) {
  const stripeKey = await getStripeKey()
  if (!stripeKey) return Response.json({ error: 'Stripe not configured' }, { status: 500 })

  const { userId } = await auth()
  if (!userId) return Response.json({ error: 'Not logged in' }, { status: 401 })

  const { billing, origin, source, skipTrial } = await req.json()
  if (!billing) return Response.json({ error: 'Missing billing period' }, { status: 400 })

  const billingPeriod = billing as BillingPeriod
  const unitAmount = billingPeriod === 'annual' ? PLAN_PRICE.annual : PLAN_PRICE.monthly
  const interval = billingPeriod === 'annual' ? 'year' : 'month'

  const stripe = new Stripe(stripeKey)
  // Already subscribed? Send them to manage it instead of paying twice.
  const prep = await prepareCheckout(stripe, userId, 'practitioner', `${origin}/practitioner/dashboard`)
  if ('portalUrl' in prep) return Response.json({ url: prep.portalUrl, alreadySubscribed: true })

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    ...(prep.customerId ? { customer: prep.customerId } : {}),
    payment_method_types: ['card'],
    line_items: [{
      price_data: {
        currency: 'usd',
        recurring: { interval },
        product_data: { name: 'Word Up — Practitioner Portal' },
        unit_amount: unitAmount,
      },
      quantity: 1,
    }],
    // The user id also goes on the subscription itself, so cancellations and
    // renewals can be matched to this person.
    subscription_data: {
      metadata: { clerkUserId: userId, planKind: 'practitioner', practitionerTier: 'standard', billingPeriod: billing },
      ...(skipTrial ? {} : { trial_period_days: 30 }),
    },
    payment_method_collection: 'always',
    metadata: { clerkUserId: userId, practitionerTier: 'standard', billingPeriod: billing, source: source ?? 'direct' },
    success_url: `${origin}/practitioner/welcome?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/practitioner/subscribe`,
  })

  return Response.json({ url: session.url })
}
