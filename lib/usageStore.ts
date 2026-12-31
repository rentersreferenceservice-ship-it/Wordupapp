import { getSupabase } from './supabase'
import { hasActiveRedemption } from './accessCodeStore'

interface UserUsage {
  lessonsThisMonth: number
  printsThisMonth: number
  monthKey: string
  isSubscribed: boolean
}

function getMonthKey() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

// Free users: actions = lessons + max(0, prints - lessons). Limit = FREE_LESSON_LIMIT.
// Each lesson generated includes one free print; extra prints beyond lesson count cost an action.
export function getFreeActionsUsed(lessons: number, prints: number): number {
  return lessons + Math.max(0, prints - lessons)
}

export async function getUserUsage(userId: string): Promise<UserUsage> {
  const monthKey = getMonthKey()
  const [{ data }, codeAccess] = await Promise.all([
    getSupabase().from('user_usage').select('*').eq('user_id', userId).single(),
    hasActiveRedemption(userId),
  ])
  const isSubscribed = (data?.is_subscribed ?? false) || codeAccess
  if (!data) {
    return { lessonsThisMonth: 0, printsThisMonth: 0, monthKey, isSubscribed }
  }
  // Counts belong to one month: a new month (the 1st) always starts at 0, for every account.
  if (data.month_key !== monthKey) {
    return { lessonsThisMonth: 0, printsThisMonth: 0, monthKey, isSubscribed }
  }
  return {
    lessonsThisMonth: data.lessons_this_month,
    printsThisMonth: data.prints_this_month,
    monthKey: data.month_key,
    isSubscribed,
  }
}

/** The owner gets one email when an account passes this many lessons + prints in a month. */
export const HEAVY_USE_NOTICE = 20
async function checkHeavyUse(userId: string, before: number, after: number) {
  if (before >= HEAVY_USE_NOTICE || after < HEAVY_USE_NOTICE) return // only when it first reaches 20
  const { notifyHeavyUse } = await import('./heavyUseNotice')
  await notifyHeavyUse(userId, after).catch(e => console.error('heavy-use notice failed:', e))
}

export async function incrementLessons(userId: string): Promise<void> {
  const monthKey = getMonthKey()
  const { data } = await getSupabase().from('user_usage').select('*').eq('user_id', userId).single()
  const isSubscribed = data?.is_subscribed ?? false
  const isNewMonth = !data || data.month_key !== monthKey // the 1st of the month starts fresh, for every account
  await getSupabase().from('user_usage').upsert({
    user_id: userId,
    lessons_this_month: isNewMonth ? 1 : (data?.lessons_this_month ?? 0) + 1,
    prints_this_month: isNewMonth ? 0 : (data?.prints_this_month ?? 0),
    month_key: monthKey,
    is_subscribed: isSubscribed,
  })
  const before = isNewMonth ? 0 : (data?.lessons_this_month ?? 0) + (data?.prints_this_month ?? 0)
  await checkHeavyUse(userId, before, before + 1)
}

export async function incrementPrints(userId: string): Promise<void> {
  const monthKey = getMonthKey()
  const { data } = await getSupabase().from('user_usage').select('*').eq('user_id', userId).single()
  const isSubscribed = data?.is_subscribed ?? false
  const isNewMonth = !data || data.month_key !== monthKey // the 1st of the month starts fresh, for every account
  await getSupabase().from('user_usage').upsert({
    user_id: userId,
    lessons_this_month: isNewMonth ? 0 : (data?.lessons_this_month ?? 0),
    prints_this_month: isNewMonth ? 1 : (data?.prints_this_month ?? 0) + 1,
    month_key: monthKey,
    is_subscribed: isSubscribed,
  })
  const before = isNewMonth ? 0 : (data?.lessons_this_month ?? 0) + (data?.prints_this_month ?? 0)
  await checkHeavyUse(userId, before, before + 1)
}

/** Turns a family subscription on or off. Throws if the database save fails,
 *  so callers (e.g. the Stripe webhook) can report it and be retried.
 *  Access-code access is stored separately and isn't touched. */
export async function setSubscribed(userId: string, subscribed: boolean): Promise<void> {
  const monthKey = getMonthKey()
  const { data, error: readErr } = await getSupabase().from('user_usage').select('*').eq('user_id', userId).maybeSingle()
  if (readErr) throw new Error(`user_usage read failed: ${readErr.message}`)
  const isNewMonth = !data || data.month_key !== monthKey
  const { error } = await getSupabase().from('user_usage').upsert({
    user_id: userId,
    lessons_this_month: isNewMonth ? 0 : data.lessons_this_month,
    prints_this_month: isNewMonth ? 0 : data.prints_this_month,
    month_key: monthKey,
    is_subscribed: subscribed,
  })
  if (error) throw new Error(`user_usage save failed: ${error.message}`)
}

export async function storePendingVerification(email: string, code: string): Promise<void> {
  await getSupabase().from('pending_verifications').upsert({
    email: email.toLowerCase(),
    code,
    expires: Date.now() + 10 * 60 * 1000,
  })
}

export async function verifyEmailCode(email: string, code: string): Promise<boolean> {
  const { data } = await getSupabase().from('pending_verifications').select('*').eq('email', email.toLowerCase()).single()
  if (!data) return false
  if (Date.now() > data.expires) return false
  if (data.code !== code) return false
  await getSupabase().from('pending_verifications').delete().eq('email', email.toLowerCase())
  const { data: existing } = await getSupabase().from('verified_emails').select('*').eq('email', email.toLowerCase()).single()
  if (!existing) {
    await getSupabase().from('verified_emails').insert({ email: email.toLowerCase(), lessons_used: 0 })
  }
  return true
}

export async function getVerifiedEmailUsage(email: string): Promise<number> {
  const { data } = await getSupabase().from('verified_emails').select('*').eq('email', email.toLowerCase()).single()
  if (!data) return -1
  return data.lessons_used
}

export async function incrementVerifiedEmailLesson(email: string): Promise<void> {
  const { data } = await getSupabase().from('verified_emails').select('*').eq('email', email.toLowerCase()).single()
  if (data) {
    await getSupabase().from('verified_emails').update({ lessons_used: data.lessons_used + 1 }).eq('email', email.toLowerCase())
  }
}

export const MONTHLY_LIMIT = 20
export const FREE_LESSON_LIMIT = 2
