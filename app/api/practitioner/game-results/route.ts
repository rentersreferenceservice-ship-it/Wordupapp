import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getSupabase } from '@/lib/supabase'
import { recordGameResult } from '@/lib/gameProgress'

export const dynamic = 'force-dynamic'

// A game finished during a session on the practitioner's screen.
export async function POST(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return Response.json({ error: 'Not logged in' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  if (typeof body.studentId !== 'string') return Response.json({ error: 'No speller' }, { status: 400 })
  const { data: student } = await getSupabase().from('students').select('id').eq('id', body.studentId).eq('practitioner_id', userId).maybeSingle()
  if (!student) return Response.json({ error: 'Not found' }, { status: 404 })
  const ok = await recordGameResult({ studentId: student.id, practitionerId: userId, source: 'session', game: body.game, level: body.level, score: body.score, total: body.total })
  return Response.json({ ok })
}
