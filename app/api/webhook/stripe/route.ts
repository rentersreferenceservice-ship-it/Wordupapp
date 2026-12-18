import { NextRequest } from 'next/server'
import { logSiteEvent } from '@/lib/siteEvents'
import Stripe from 'stripe'
import { setSubscribed } from '@/lib/usageStore'
import { setPractitionerSubscription, BillingPeriod } from '@/lib/practitionerStore'
import { getSupabase } from '@/lib/supabase'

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

  async function getClerkUserId(customerId: string): Promise<string | null> {
    try {
      const customer = await stripe.customers.retrieve(customerId)
      if (customer.deleted) return null
      return (customer as Stripe.Customer).metadata?.clerkUserId ?? null
    } catch {
      return null
    }
  }

  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session
      await logSiteEvent({ event: 'paid', detail: session.metadata?.practitionerTier ? 'practitioner' : 'family' }).catch(() => {})
      const clerkUserId = session.metadata?.clerkUserId
      const practitionerTier = session.metadata?.practitionerTier
      const billingPeriod = session.metadata?.billingPeriod as BillingPeriod | undefined
      const referralSource = session.metadata?.referralSource
      if (clerkUserId) {
        if (practitionerTier && billingPeriod) {
          await setPractitionerSubscription(clerkUserId, billingPeriod, true)
          const source = session.metadata?.source
          if (source) {
            await getSupabase()
              .from('practitioner_subscriptions')
              .update({ source })
              .eq('user_id', clerkUserId)
          }
          console.log('Practitioner subscribed:', clerkUserId, practitionerTier)
        } else {
          await setSubscribed(clerkUserId, true)
          console.log('Family subscribed:', clerkUserId)
        }
        // Save Stripe customer ID so billing portal can look it up
        if (session.customer) {
          try {
            const supabase = getSupabase()
            await supabase.from('user_usage').upsert({
              user_id: clerkUserId,
              stripe_customer_id: session.customer as string,
              ...(referralSource?.trim() ? { referral_source: referralSource.trim() } : {}),
            }, { onConflict: 'user_id', ignoreDuplicates: false })
          } catch (err) {
            console.error('Could not save customer ID:', err)
          }
        } else if (referralSource) {
          try {
            const supabase = getSupabase()
            await supabase.from('user_usage').upsert({
              user_id: clerkUserId,
              referral_source: referralSource,
            }, { onConflict: 'user_id', ignoreDuplicates: false })
          } catch (err) {
            console.error('Could not save referral source:', err)
          }
        }
      }
      break
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated': {
      const sub = event.data.object as Stripe.Subscription
      const clerkUserId = await getClerkUserId(sub.customer as string)
      if (clerkUserId) {
        const active = sub.status === 'active' || sub.status === 'trialing'
        await setSubscribed(clerkUserId, active)
        await getSupabase()
          .from('user_usage')
          .upsert({ user_id: clerkUserId, subscription_status: sub.status }, { onConflict: 'user_id', ignoreDuplicates: false })
        await getSupabase()
          .from('practitioner_subscriptions')
          .update({ is_active: active })
          .eq('user_id', clerkUserId)
      }
      break
    }
    case 'customer.subscription.deleted': {
      const sub = event.data.object as Stripe.Subscription
      const clerkUserId = await getClerkUserId(sub.customer as string)
      if (clerkUserId) {
        await setSubscribed(clerkUserId, false)
        await getSupabase()
          .from('user_usage')
          .upsert({ user_id: clerkUserId, subscription_status: 'canceled' }, { onConflict: 'user_id', ignoreDuplicates: false })
        await getSupabase()
          .from('practitioner_subscriptions')
          .update({ is_active: false })
          .eq('user_id', clerkUserId)
        console.log('Unsubscribed user:', clerkUserId)
      }
      break
    }
  }

  return new Response('OK', { status: 200 })
}
