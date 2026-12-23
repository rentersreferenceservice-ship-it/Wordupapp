import { NextRequest } from 'next/server'
import { fixOldKeywords } from '@/lib/fixOldKeywords'
import { fixOldQuestions } from '@/lib/fixOldQuestions'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

// Hourly catch-up: older lessons get 5–7 spelling words per hunk, no repeats,
// then questions whose answer is a little everyday word get a meaningful answer.
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const keywords = await fixOldKeywords()
  const questions = await fixOldQuestions().catch(e => ({ error: String(e) }))
  return Response.json({ ...keywords, questions })
}
