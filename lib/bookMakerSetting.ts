import { getSupabase } from './supabase'

// The hourly flip-book maker can be paused from the dashboard (to save on
// picture costs). Stored in the config table as JSON:
// { paused: boolean, askAfter: 'YYYY-MM-DD' } — on/after askAfter the
// dashboard asks whether to finish the remaining books.
// While paused, NEW lessons still get books (and so drawn pictures): the
// owner's always, families' up to a monthly cap (familyCap dollars, default
// $20, plus capExtra for one month when the owner raises it). capNotified is
// the month the owner was told the cap was reached.
const KEY = 'book_maker'
export type BookMakerSetting = {
  paused: boolean
  askAfter?: string
  familyCap?: number
  capExtra?: { month: string; dollars: number }
  capNotified?: string
  capDismissed?: string // month the owner chose to leave the cap as is
}

export const COST_PER_BOOK = 0.4 // dollars, about
export const DEFAULT_FAMILY_CAP = 20
/** Lessons made on/after this get a book even while the maker is paused. */
export const NEW_LESSONS_SINCE = '2026-12-24T00:00:00Z'

export async function getBookMaker(): Promise<BookMakerSetting> {
  const { data } = await getSupabase().from('config').select('value').eq('key', KEY).maybeSingle()
  try { return data?.value ? JSON.parse(data.value as string) : { paused: false } } catch { return { paused: false } }
}

/** Saves a change, keeping the other settings. */
export async function setBookMaker(patch: Partial<BookMakerSetting>): Promise<void> {
  const supabase = getSupabase()
  const value = JSON.stringify({ ...(await getBookMaker()), ...patch })
  const { data } = await supabase.from('config').select('key').eq('key', KEY).maybeSingle()
  if (data) await supabase.from('config').update({ value }).eq('key', KEY)
  else await supabase.from('config').insert({ key: KEY, value })
}

/** Owner's and public-library lessons that have no flip book (or placeholder) yet. */
export async function lessonsWithoutBooks(owner: string): Promise<number> {
  const supabase = getSupabase()
  const ids = new Set<string>()
  for (const q of [
    supabase.from('lessons').select('id').eq('practitioner_id', owner).limit(5000),
    supabase.from('lessons').select('id').is('practitioner_id', null).limit(5000),
  ]) { const { data } = await q; for (const r of data ?? []) ids.add(r.id as string) }
  const { data: books } = await supabase.from('books').select('lesson_id').eq('practitioner_id', owner).not('lesson_id', 'is', null).limit(5000)
  for (const b of books ?? []) ids.delete(b.lesson_id as string)
  return ids.size
}

/** 'YYYY-MM' in New Hampshire time. */
export const nhMonth = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).slice(0, 7)

/** This month's cap for families' lessons, in dollars. */
export function familyCapFor(s: BookMakerSetting, month = nhMonth()): number {
  return (s.familyCap ?? DEFAULT_FAMILY_CAP) + (s.capExtra?.month === month ? s.capExtra.dollars : 0)
}

/** Books started this month for lessons that aren't the owner's, and their rough cost. */
export async function familyBooksThisMonth(owner: string): Promise<{ books: number; dollars: number }> {
  const supabase = getSupabase()
  const month = nhMonth()
  // From a day early (UTC vs New Hampshire), then trimmed to this NH month.
  const start = new Date(`${month}-01T00:00:00Z`); start.setUTCDate(start.getUTCDate() - 1)
  // Only books for lessons made since this feature began count (not the old library catch-up).
  if (start.toISOString() < NEW_LESSONS_SINCE) start.setTime(Date.parse(NEW_LESSONS_SINCE))
  const { data: books } = await supabase.from('books').select('lesson_id, created_at, subtitle')
    .eq('practitioner_id', owner).not('lesson_id', 'is', null).gte('created_at', start.toISOString()).limit(5000)
  const mine = (books ?? []).filter(b => !String(b.subtitle ?? '').startsWith('SKIPPED:') && nhMonth(new Date(b.created_at as string)) === month)
  if (!mine.length) return { books: 0, dollars: 0 }
  const { data: lessons } = await supabase.from('lessons').select('id, practitioner_id, created_at').in('id', mine.map(b => b.lesson_id as string))
  const family = (lessons ?? []).filter(l => l.practitioner_id !== owner && String(l.created_at) >= NEW_LESSONS_SINCE).length
  return { books: family, dollars: Math.round(family * COST_PER_BOOK * 100) / 100 }
}
