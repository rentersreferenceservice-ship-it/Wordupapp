import type Stripe from 'stripe'
import { setSubscribed } from './usageStore'
import { setPractitionerSubscription, endPractitionerSubscription, type BillingPeriod } from './practitionerStore'
import { getSupabase } from './supabase'
import { isLive, subscriptionKind, billingPeriodOf, resolveClerkUserId, findLiveSubscription } from './stripeAccess'

/** Gives or ends access to match one subscription. Throws on a failed save. */
export async function applySubscription(stripe: Stripe, sub: Stripe.Subscription, ended: boolean): Promise<string> {
  const clerkUserId = await resolveClerkUserId(stripe, sub)
  if (!clerkUserId) return `no Word Up user found for ${sub.id}`
  const kind = await subscriptionKind(stripe, sub)
  const live = !ended && isLive(sub)

  if (live) {
    if (kind === 'practitioner') await setPractitionerSubscription(clerkUserId, billingPeriodOf(sub) as BillingPeriod, true)
    else await setSubscribed(clerkUserId, true)
  } else {
    // Keep access if they have another live subscription of the same kind.
    const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id
    const other = await findLiveSubscription(stripe, clerkUserId, kind, { customerId, exceptId: sub.id })
    if (other) return `${kind} ${sub.id} is ${sub.status}, but ${other.id} is still live — access kept for ${clerkUserId}`
    if (kind === 'practitioner') {
      const r = await endPractitionerSubscription(clerkUserId)
      if (r === 'kept-access-code') return `practitioner ${clerkUserId} keeps access-code access`
    } else {
      // Family access codes are stored separately and aren't affected.
      await setSubscribed(clerkUserId, false)
    }
  }
  if (kind === 'family') {
    const { error } = await getSupabase().from('user_usage')
      .update({ subscription_status: ended ? 'canceled' : sub.status }).eq('user_id', clerkUserId)
    if (error) throw new Error(`saving subscription status failed: ${error.message}`)
  }
  return `${kind} ${clerkUserId}: ${live ? 'access on' : 'access off'} (${ended ? 'ended' : sub.status})`
}

