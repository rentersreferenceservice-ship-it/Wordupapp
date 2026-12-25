import { NextRequest } from 'next/server'
import { makeNextBook } from '@/lib/autoBooks'
import { topUpColoringLibrary } from '@/lib/coloringLibrary'
import { getBookMaker } from '@/lib/bookMakerSetting'
import { getSupabase } from '@/lib/supabase'
import { kickBookMaker } from '@/lib/kickBookMaker'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

const LOCK = 'book_maker_lock'

// Flip-book maker: runs hourly (24 daily slots in vercel.json) and right
// after a lesson is made (?kick=1). Each run makes or finishes ONE book; when
// kicked and there's more to do, it starts the next run itself.
// While paused (dashboard), only NEW lessons get books — see lib/autoBooks.ts.
// To stop everything: set BOOK_AUTOMAKE=off in Vercel.
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (process.env.BOOK_AUTOMAKE === 'off') return Response.json({ paused: true })

  // One run at a time, so two runs never draw the same pages.
  const supabase = getSupabase()
  const { data: lock } = await supabase.from('config').select('value').eq('key', LOCK).maybeSingle()
  if (lock && Date.now() - Number(lock.value) < 290_000) return Response.json({ busy: true })
  if (lock) await supabase.from('config').update({ value: String(Date.now()) }).eq('key', LOCK)
  else await supabase.from('config').insert({ key: LOCK, value: String(Date.now()) })

  try {
    const { paused } = await getBookMaker()
    // Build up the Ocular Motor coloring collection (one page per run) only when not paused.
    const coloring = paused || req.nextUrl.searchParams.get('kick') ? null : await topUpColoringLibrary().catch(() => null)
    const r = await makeNextBook()
    // More to draw: keep going now rather than waiting for the next hour.
    const progressed = Number(r.drawn ?? 0) > 0 || !!r.created
    const more = !r.done && !r.error && progressed
    if (more) kickBookMaker(req.nextUrl.origin)
    return Response.json({ ...r, coloring, continuing: more }, { status: r.error ? 500 : 200 })
  } finally {
    await supabase.from('config').delete().eq('key', LOCK)
  }
}
