import Stripe from 'stripe'
import { setSubscribed } from './usageStore'
import { setPractitionerSubscription } from './practitionerStore'
import { verifyCheckoutForUser, billingPeriodOf, saveCustomerId, type PlanKind } from './stripeAccess'

/** Backup to the Stripe webhook, run on the page people land on after paying.
 *  Turns access on only for a finished checkout by THIS signed-in user whose
 *  subscription is active or in its free trial. Returns the plan it turned on,
 *  or null (the webhook will still handle it). */
export async function activateVerifiedCheckout(sessionId: string | null | undefined, userId: string | null | undefined, expect: PlanKind): Promise<PlanKind | null> {
  if (!sessionId || !userId || !process.env.STRIPE_SECRET_KEY) return null
  try {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY)
    const v = await verifyCheckoutForUser(stripe, sessionId, userId)
    if (!v.ok) { console.log('Checkout backup activation skipped:', v.reason); return null }
    if (v.kind !== expect) return null
    if (v.customerId) await saveCustomerId(userId, v.customerId)
    if (v.kind === 'practitioner') await setPractitionerSubscription(userId, billingPeriodOf(v.subscription), true)
    else await setSubscribed(userId, true)
    return v.kind
  } catch (e) {
    console.error('Checkout backup activation failed:', e instanceof Error ? e.message : e)
    return null
  }
}
