import type Stripe from 'stripe'
import { setSubscribed } from './usageStore'
import { setPractitionerSubscription, endPractitionerSubscription, type BillingPeriod } from './practitionerStore'
import { getSupabase } from './supabase'
import { isLive, subscriptionKind, billingPeriodOf, resolveClerkUserId, findLiveSubscription, saveCustomerId } from './stripeAccess'

/** Gives or ends access to match one subscription. Throws on a failed save. */
export async function applySubscription(stripe: Stripe, sub: Stripe.Subscription, ended: boolean): Promise<string> {
  const clerkUserId = await resolveClerkUserId(stripe, sub)
  if (!clerkUserId) return `no Word Up user found for ${sub.id}`
  const kind = await subscriptionKind(stripe, sub)
  // Monthly donations are a gift: they never turn access on or off.
  if (kind === 'donation') return 'donation ' + sub.id + ' (' + (ended ? 'ended' : sub.status) + ') - no access change'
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


/** checkout.session.completed: save the customer, then give access to match
 *  the new subscription. Throws on a failed save. */
export async function handleCheckoutCompleted(stripe: Stripe, session: Stripe.Checkout.Session): Promise<string> {
  const clerkUserId = session.metadata?.clerkUserId
  if (session.metadata?.planKind === 'donation') return handleDonation(stripe, session)
  if (!clerkUserId || session.status !== 'complete') return 'skipped: no user or not complete'
  // Save the customer first, so later subscription events can find this user.
  if (session.customer) await saveCustomerId(clerkUserId, session.customer as string, session.metadata?.referralSource)
  let result = 'no subscription on checkout'
  const subId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id
  if (subId) {
    const sub = await stripe.subscriptions.retrieve(subId, { expand: ['items.data.price.product'] })
    result = await applySubscription(stripe, sub, false)
  }
  if (session.metadata?.practitionerTier && session.metadata?.source) {
    const { error } = await getSupabase().from('practitioner_subscriptions')
      .update({ source: session.metadata.source }).eq('user_id', clerkUserId).or('source.is.null,source.neq.access_code')
    if (error) throw new Error(`saving practitioner source failed: ${error.message}`)
  }
  return result
}

/** A finished donation. Gives no access (everything it covers is free). If a
 *  family subscriber chose to switch their $9.99 to this monthly donation,
 *  their old subscription stops at the end of the month they've paid for. */
async function handleDonation(stripe: Stripe, session: Stripe.Checkout.Session): Promise<string> {
  if (session.status !== 'complete') return 'donation checkout not complete'
  const clerkUserId = session.metadata?.clerkUserId
  if (clerkUserId && session.customer) await saveCustomerId(clerkUserId, session.customer as string)
  const replaces = session.metadata?.replacesSubscription
  if (!replaces || !clerkUserId) return 'donation received'
  const old = await stripe.subscriptions.retrieve(replaces, { expand: ['items.data.price.product'] })
  // Only their own, still-running family subscription.
  if ((await resolveClerkUserId(stripe, old)) !== clerkUserId) return 'donation received; ' + replaces + ' is not this donor\'s - left alone'
  if ((await subscriptionKind(stripe, old)) !== 'family' || !isLive(old)) return 'donation received; ' + replaces + ' is not a running family plan - left alone'
  if (!old.cancel_at_period_end) await stripe.subscriptions.update(replaces, { cancel_at_period_end: true, metadata: { ...old.metadata, switchedToDonation: session.id } })
  return 'donation received; ' + replaces + ' will stop at the end of its paid month'
}
