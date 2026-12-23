import { getSupabase } from './supabase'

// Events counted on the Traffic page. Anything else is ignored.
export const SITE_EVENTS = [
  'page', 'free_lesson', 'lesson_limit', 'subscribe_tap', 'checkout_open', 'checkout_problem',
  'paid', 'donate_tap', 'donated', 'book_open', 'book_read', 'game', 'coloring',
] as const
export type SiteEvent = typeof SITE_EVENTS[number]

/** Today's date in New Hampshire time, e.g. 2026-12-18. */
export function nhDay(d = new Date()): string {
  return d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
}

export async function logSiteEvent(e: { event: SiteEvent; visitor?: string | null; path?: string | null; detail?: string | null; referrer?: string | null }) {
  const cut = (s: string | null | undefined, n: number) => (s ? String(s).slice(0, n) : null)
  await getSupabase().from('site_events').insert({
    day: nhDay(), event: e.event, visitor: cut(e.visitor, 40), path: cut(e.path, 200),
    detail: cut(e.detail, 200), referrer: cut(e.referrer, 120),
  })
}
