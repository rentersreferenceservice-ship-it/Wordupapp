import type Stripe from 'stripe'
import { getSupabase } from './supabase'

// One place for "does this person really have a Stripe subscription?" —
// used by both checkout routes, the Stripe webhook and the two
// after-checkout pages, so they all apply the same rules.

export type PlanKind = 'family' | 'practitioner' | 'donation'

/** user_usage.stripe_customer_id may not exist yet (see
 *  sql/2026-12-23_stripe_customer_id.sql). Until it does, work without it. */
function missingColumn(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  return error.code === '42703' || error.code === 'PGRST204' || /stripe_customer_id/.test(error.message ?? '')
}

/** Only these statuses give access. A subscription that's scheduled to cancel
 *  stays "active" until its paid time runs out, so access lasts until then. */
export function isLive(sub: Pick<Stripe.Subscription, 'status'>): boolean {
  return sub.status === 'active' || sub.status === 'trialing'
}

/** Family ($9.99 lesson plan), practitioner portal, or a monthly donation
 *  (which never changes anyone's access). New subscriptions say so in their
 *  metadata; older ones are told apart by the product name. */
export async function subscriptionKind(stripe: Stripe, sub: Stripe.Subscription): Promise<PlanKind> {
  if (sub.metadata?.practitionerTier) return 'practitioner'
  if (sub.metadata?.planKind === 'family' || sub.metadata?.planKind === 'practitioner' || sub.metadata?.planKind === 'donation') return sub.metadata.planKind as PlanKind
  const product = sub.items?.data?.[0]?.price?.product
  let name = ''
  if (product && typeof product === 'object' && 'name' in product) name = String(product.name ?? '')
  else if (typeof product === 'string') {
    try { name = (await stripe.products.retrieve(product)).name } catch { /* unknown → family */ }
  }
  if (/donation/i.test(name)) return 'donation'
  return /practitioner/i.test(name) ? 'practitioner' : 'family'
}

/** The billing period of a practitioner subscription. */
export function billingPeriodOf(sub: Stripe.Subscription): 'monthly' | 'annual' {
  if (sub.metadata?.billingPeriod === 'annual') return 'annual'
  return sub.items?.data?.[0]?.price?.recurring?.interval === 'year' ? 'annual' : 'monthly'
}

/** Which Word Up user a subscription belongs to: its own metadata first, then
 *  the customer saved in user_usage, then the checkout that created it. */
export async function resolveClerkUserId(stripe: Stripe, sub: Stripe.Subscription): Promise<string | null> {
  if (sub.metadata?.clerkUserId) return sub.metadata.clerkUserId
  const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer?.id
  if (customerId) {
    const { data, error } = await getSupabase().from('user_usage').select('user_id').eq('stripe_customer_id', customerId).limit(1)
    if (error && !missingColumn(error)) throw new Error(`user_usage lookup failed: ${error.message}`)
    if (data?.[0]?.user_id) return data[0].user_id as string
  }
  try {
    const sessions = await stripe.checkout.sessions.list({ subscription: sub.id, limit: 1 })
    const uid = sessions.data[0]?.metadata?.clerkUserId
    if (uid) return uid
  } catch { /* best effort */ }
  return null
}

/** A live subscription of this kind for this user, if any (other than `exceptId`). */
export async function findLiveSubscription(
  stripe: Stripe, userId: string, kind: PlanKind, opts: { customerId?: string | null; exceptId?: string } = {},
): Promise<Stripe.Subscription | null> {
  const seen = new Map<string, Stripe.Subscription>()
  const customerIds = new Set<string>()
  if (opts.customerId) customerIds.add(opts.customerId)
  const stored = await storedCustomerId(userId)
  if (stored) customerIds.add(stored)
  for (const customer of customerIds) {
    try {
      const list = await stripe.subscriptions.list({ customer, status: 'all', limit: 100, expand: ['data.items.data.price.product'] })
      for (const s of list.data) seen.set(s.id, s)
    } catch { /* deleted customer */ }
  }
  try {
    const found = await stripe.subscriptions.search({ query: `metadata['clerkUserId']:'${userId.replace(/'/g, '')}'`, limit: 100 })
    for (const s of found.data) if (!seen.has(s.id)) seen.set(s.id, s)
  } catch { /* search can lag or be unavailable */ }
  for (const s of seen.values()) {
    if (s.id === opts.exceptId || !isLive(s)) continue
    if ((await subscriptionKind(stripe, s)) === kind) return s
  }
  return null
}

/** The Stripe customer saved for this user (if it still exists in Stripe). */
export async function storedCustomerId(userId: string): Promise<string | null> {
  const { data, error } = await getSupabase().from('user_usage').select('stripe_customer_id').eq('user_id', userId).maybeSingle()
  if (missingColumn(error)) return null
  if (error) throw new Error(`user_usage lookup failed: ${error.message}`)
  return (data?.stripe_customer_id as string | null) ?? null
}

async function usableCustomer(stripe: Stripe, customerId: string | null): Promise<string | null> {
  if (!customerId) return null
  try {
    const c = await stripe.customers.retrieve(customerId)
    return c.deleted ? null : customerId
  } catch { return null }
}

/** Before a new checkout: if the person already has a live subscription of
 *  this kind, a billing-portal link instead; otherwise their existing Stripe
 *  customer (if any) so the new subscription lands on the same customer. */
export async function prepareCheckout(
  stripe: Stripe, userId: string, kind: PlanKind, returnUrl: string,
): Promise<{ portalUrl: string } | { customerId: string | null }> {
  const customerId = await usableCustomer(stripe, await storedCustomerId(userId))
  const live = await findLiveSubscription(stripe, userId, kind, { customerId })
  if (live) {
    const customer = typeof live.customer === 'string' ? live.customer : live.customer.id
    const portal = await stripe.billingPortal.sessions.create({ customer, return_url: returnUrl })
    return { portalUrl: portal.url }
  }
  return { customerId }
}

/** After checkout: is this a finished checkout, by this signed-in user, whose
 *  subscription is active or in its free trial right now? */
export async function verifyCheckoutForUser(
  stripe: Stripe, sessionId: string, userId: string,
): Promise<{ ok: true; kind: PlanKind; subscription: Stripe.Subscription; customerId: string | null } | { ok: false; reason: string }> {
  let session: Stripe.Checkout.Session
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId, { expand: ['subscription', 'subscription.items.data.price.product'] })
  } catch { return { ok: false, reason: 'checkout not found' } }
  if (session.status !== 'complete') return { ok: false, reason: 'checkout not complete' }
  if (!session.metadata?.clerkUserId || session.metadata.clerkUserId !== userId) return { ok: false, reason: 'checkout belongs to someone else' }
  const sub = session.subscription
  if (!sub || typeof sub === 'string') return { ok: false, reason: 'no subscription on checkout' }
  if (!isLive(sub)) return { ok: false, reason: `subscription is ${sub.status}` }
  const kind: PlanKind = session.metadata.practitionerTier ? 'practitioner' : await subscriptionKind(stripe, sub)
  if (kind === 'donation') return { ok: false, reason: 'a donation, not a plan' }
  const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id ?? null
  return { ok: true, kind, subscription: sub, customerId }
}

/** Save the Stripe customer for this user (needed for the billing portal and
 *  to recognise their subscription later). Throws if the save fails. */
export async function saveCustomerId(userId: string, customerId: string, referralSource?: string | null): Promise<void> {
  const { data, error: readErr } = await getSupabase().from('user_usage').select('user_id').eq('user_id', userId).maybeSingle()
  if (readErr) throw new Error(`user_usage read failed: ${readErr.message}`)
  const write = (fields: Record<string, unknown>) => data
    ? getSupabase().from('user_usage').update(fields).eq('user_id', userId)
    : getSupabase().from('user_usage').upsert({ user_id: userId, ...fields }, { onConflict: 'user_id' })
  const referral = referralSource?.trim() ? { referral_source: referralSource.trim() } : {}
  let { error } = await write({ stripe_customer_id: customerId, ...referral })
  if (missingColumn(error)) {
    console.warn('user_usage.stripe_customer_id column missing — run sql/2026-12-23_stripe_customer_id.sql')
    error = Object.keys(referral).length ? (await write(referral)).error : null
  }
  if (error) throw new Error(`saving Stripe customer failed: ${error.message}`)
}
