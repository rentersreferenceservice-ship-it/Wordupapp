import { NextRequest } from 'next/server'
import { getSupabase } from '@/lib/supabase'
import { recordGameResult } from '@/lib/gameProgress'

export const dynamic = 'force-dynamic'

// A game finished on a speller's paired tablet. The pairing code says whose
// tablet it is; public pairings (no speller) aren't saved.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const code = typeof body.code === 'string' ? body.code.toUpperCase() : ''
  if (!/^[A-Z0-9]{4,10}$/.test(code)) return Response.json({ ok: false })
  const supabase = getSupabase()
  const { data: pairing } = await supabase.from('tt_session_pairings').select('student_id, session_id, practitioner_id').eq('code', code).maybeSingle()
  if (!pairing || pairing.practitioner_id === 'public') return Response.json({ ok: false })
  let studentId: string | null = pairing.student_id
  if (!studentId && pairing.session_id) {
    const { data: session } = await supabase.from('sessions').select('student_id').eq('id', pairing.session_id).maybeSingle()
    studentId = session?.student_id ?? null
  }
  if (!studentId) return Response.json({ ok: false })
  const ok = await recordGameResult({ studentId, practitionerId: pairing.practitioner_id, source: 'tablet', game: body.game, level: body.level, score: body.score, total: body.total })
  return Response.json({ ok })
}
