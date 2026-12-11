import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getSupabase } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

// Attaches an uploaded YouTube video to a session (its transcript's video).
export async function POST(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return Response.json({ error: 'Not logged in' }, { status: 401 })
  const { sessionId, videoUrl } = await req.json().catch(() => ({}))
  if (typeof sessionId !== 'string' || typeof videoUrl !== 'string' || !/^https:\/\/(youtu\.be|www\.youtube\.com)\//.test(videoUrl)) {
    return Response.json({ error: 'Bad request' }, { status: 400 })
  }
  const supabase = getSupabase()
  const { data: session } = await supabase.from('sessions').select('id').eq('id', sessionId).eq('practitioner_id', userId).maybeSingle()
  if (!session) return Response.json({ error: 'Session not found' }, { status: 404 })
  await supabase.from('session_responses').delete().eq('session_id', sessionId).eq('question_type', 'SESSION_VIDEO')
  const { error } = await supabase.from('session_responses').insert({
    session_id: sessionId, hunk_number: -1, question_type: 'SESSION_VIDEO', question_text: 'Session Video',
    expected_answer: '', captured_answer: videoUrl, misspoke_count: 0,
  })
  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({ ok: true })
}
