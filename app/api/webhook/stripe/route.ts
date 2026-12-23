import { NextRequest } from 'next/server'
import { logSiteEvent } from '@/lib/siteEvents'
import Stripe from 'stripe'
import { getSupabase } from '@/lib/supabase'
import { saveCustomerId } from '@/lib/stripeAccess'
import { applySubscription } from '@/lib/stripeWebhook'

async function getConfig(key: string): Promise<string | null> {
  if (key === 'stripe_secret_key' && process.env.STRIPE_SECRET_KEY) return process.env.STRIPE_SECRET_KEY
  if (key === 'stripe_webhook_secret' && process.env.STRIPE_WEBHOOK_SECRET) return process.env.STRIPE_WEBHOOK_SECRET
  try {
    const supabase = getSupabase()
    const { data } = await supabase.from('config').select('value').eq('key', key).single()
    return data?.value ?? null
  } catch {
    return null
  }
}

export async function POST(req: NextRequest) {
  const stripeKey = await getConfig('stripe_secret_key')
  const webhookSecret = await getConfig('stripe_webhook_secret')

  if (!stripeKey || !webhookSecret) {
    return new Response('Stripe not configured', { status: 500 })
  }

  const stripe = new Stripe(stripeKey)
  const body = await req.text()
  const sig = req.headers.get('stripe-signature')!

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(body, sig, webhookSecret)
  } catch (err) {
    console.error('Webhook signature verification failed:', err)
    return new Response('Webhook Error', { status: 400 })
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session
        await logSiteEvent({ event: 'paid', detail: session.metadata?.practitionerTier ? 'practitioner' : 'family' }).catch(() => {})
        const clerkUserId = session.metadata?.clerkUserId
        if (!clerkUserId || session.status !== 'complete') break
        // Save the customer first, so later subscription events can find this user.
        if (session.customer) await saveCustomerId(clerkUserId, session.customer as string, session.metadata?.referralSource)
        const subId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id
        if (subId) {
          const sub = await stripe.subscriptions.retrieve(subId, { expand: ['items.data.price.product'] })
          console.log('Checkout completed:', await applySubscription(stripe, sub, false))
        }
        if (session.metadata?.practitionerTier && session.metadata?.source) {
          const { error } = await getSupabase().from('practitioner_subscriptions')
            .update({ source: session.metadata.source }).eq('user_id', clerkUserId).or('source.is.null,source.neq.access_code')
          if (error) throw new Error(`saving practitioner source failed: ${error.message}`)
        }
        break
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription
        console.log(event.type, await applySubscription(stripe, sub, event.type === 'customer.subscription.deleted'))
        break
      }
    }
  } catch (err) {
    // A failed save: tell Stripe, so it tries this event again later.
    console.error(`Webhook ${event.type} ${event.id} failed:`, err instanceof Error ? err.message : err)
    return new Response('Could not save — please retry', { status: 500 })
  }

  return new Response('OK', { status: 200 })
}
