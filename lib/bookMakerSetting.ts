import { getSupabase } from './supabase'

// The hourly flip-book maker can be paused from the dashboard (to save on
// picture costs). Stored in the config table as JSON:
// { paused: boolean, askAfter: 'YYYY-MM-DD' } — on/after askAfter the
// dashboard asks whether to finish the remaining books.
const KEY = 'book_maker'
export type BookMakerSetting = { paused: boolean; askAfter?: string }

export async function getBookMaker(): Promise<BookMakerSetting> {
  const { data } = await getSupabase().from('config').select('value').eq('key', KEY).maybeSingle()
  try { return data?.value ? JSON.parse(data.value as string) : { paused: false } } catch { return { paused: false } }
}

export async function setBookMaker(s: BookMakerSetting): Promise<void> {
  const supabase = getSupabase()
  const value = JSON.stringify(s)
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
