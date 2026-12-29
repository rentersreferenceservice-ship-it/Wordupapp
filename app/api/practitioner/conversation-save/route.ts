import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getSupabase } from '@/lib/supabase'
import { getConversation, markConversationSaved, saveConversation } from '@/lib/conversationStore'

export const dynamic = 'force-dynamic'

// Tablet to Tablet → a speller's record. GET lists the practitioner's
// spellers (for the picker); POST saves the conversation as a session in that
// speller's history: titled "Tablet to Tablet conversation", the whole
// conversation in the transcript, left out of accuracy.

export async function GET() {
  const { userId } = await auth()
  if (!userId) return Response.json({ signedIn: false, students: [] })
  const { data } = await getSupabase().from('students').select('id, name').eq('practitioner_id', userId).order('name')
  return Response.json({ signedIn: true, students: data ?? [] })
}

type Msg = { name?: string; text?: string; at?: number }

export async function POST(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return Response.json({ error: 'Please sign in to Word Up on this device to save to a speller’s record.' }, { status: 401 })
  const body = await req.json().catch(() => ({}))
  const { studentId, sessionDate } = body
  const code: string | null = typeof body.code === 'string' && /^[A-Za-z0-9]{4,20}$/.test(body.code) ? body.code : null
  // Use the automatically saved copy too, so nothing typed is left out.
  let messages: Msg[] = Array.isArray(body.messages) ? body.messages : []
  let drafts: Msg[] = Array.isArray(body.drafts) ? body.drafts : []
  let already: { sessionId?: string; studentId?: string } | null = null
  if (code) {
    const c = messages.length || drafts.length ? await saveConversation(userId, code, messages as never, Array.isArray(body.drafts) ? body.drafts : undefined) : await getConversation(userId, code)
    if (c) { messages = c.messages; drafts = c.drafts ?? []; already = c }
  }
  if (typeof studentId !== 'string' || (!messages.length && !drafts.length)) {
    return Response.json({ error: 'Choose a speller and make sure the conversation has messages.' }, { status: 400 })
  }
  const supabase = getSupabase()
  const { data: student } = await supabase.from('students').select('id, name').eq('id', studentId).eq('practitioner_id', userId).maybeSingle()
  if (!student) return Response.json({ error: 'Speller not found.' }, { status: 404 })

  const msgs = (messages as Msg[]).filter(m => typeof m.text === 'string' && m.text.trim()).slice(0, 2000)
  const time = (ms?: number) => (ms ? new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }) : '')
  const unsent = drafts.filter(m => typeof m.text === 'string' && m.text.trim())
  const transcript = [
    ...msgs.map(m => `${m.name || 'Speller'}${m.at ? ` (${time(m.at)})` : ''}: ${m.text!.trim()}`),
    // Typed but never sent — kept so nothing a speller wrote is lost.
    ...unsent.map(m => `${m.name || 'Speller'} (typed, not sent): ${m.text!.trim()}`),
  ].join('\n\n')
  const date = typeof sessionDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sessionDate)
    ? sessionDate
    : new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })

  const notes = `Tablet to Tablet conversation\n\n${transcript}`
  // Saved before to the same speller: update that session instead of making a second one.
  if (already?.sessionId && already.studentId === studentId) {
    const { data: existing } = await supabase.from('sessions').select('id').eq('id', already.sessionId).eq('practitioner_id', userId).maybeSingle()
    if (existing) {
      await supabase.from('session_responses').update({ captured_answer: notes }).eq('session_id', existing.id).eq('question_type', 'SESSION_NOTES')
      return Response.json({ ok: true, sessionId: existing.id, studentName: student.name, updated: true })
    }
  }

  const { data: session, error } = await supabase.from('sessions').insert({
    practitioner_id: userId, student_id: studentId, lesson_id: null,
    lesson_title: 'Tablet to Tablet conversation', session_date: date,
  }).select().single()
  if (error || !session) return Response.json({ error: error?.message ?? 'Could not save.' }, { status: 500 })

  const row = (type: string, text: string, answer: string) => ({ session_id: session.id, hunk_number: 0, question_type: type, question_text: text, captured_answer: answer, expected_answer: '', misspoke_count: 0 })
  const { error: rErr } = await supabase.from('session_responses').insert([
    row('SESSION_NOTES', 'Session Notes', notes),
    row('ACCURACY_EXCLUDED', 'Accuracy Excluded', 'true'),
    row('SESSION_COMPLETE', 'Session Complete', 'true'),
  ])
  if (rErr) return Response.json({ error: rErr.message }, { status: 500 })
  if (code) await markConversationSaved(userId, code, { sessionId: session.id, studentId, studentName: student.name }).catch(() => {})
  return Response.json({ ok: true, sessionId: session.id, studentName: student.name })
}
