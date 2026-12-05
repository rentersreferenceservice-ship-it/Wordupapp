import { NextRequest } from 'next/server'
import { makeNextBook } from '@/lib/autoBooks'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

// Hourly flip-book maker. The Vercel plan allows once-a-day jobs only, so
// vercel.json has 24 daily slots (one per hour); each run makes ONE book.
// To pause: set BOOK_AUTOMAKE=off in Vercel (or remove the cron entries).
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (process.env.BOOK_AUTOMAKE === 'off') return Response.json({ paused: true })
  const r = await makeNextBook()
  return Response.json(r, { status: r.error ? 500 : 200 })
}
