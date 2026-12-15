import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getSupabase } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

// Moves a session saved under the wrong speller to the right one. The
// session's answers, notes and video belong to the session, so they move with
// it; its invoices (and their mileage/tolls) are moved too, so billing follows.
// The CRP is cleared, since CRPs belong to a speller.
export async function POST(req: NextRequest, { params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params
  const { userId } = await auth()
  if (!userId) return Response.json({ error: 'Not logged in' }, { status: 401 })
  const { studentId } = await req.json().catch(() => ({}))
  if (typeof studentId !== 'string') return Response.json({ error: 'Choose a speller.' }, { status: 400 })

  const supabase = getSupabase()
  const [{ data: session }, { data: student }] = await Promise.all([
    supabase.from('sessions').select('id, student_id').eq('id', sessionId).eq('practitioner_id', userId).maybeSingle(),
    supabase.from('students').select('id, name').eq('id', studentId).eq('practitioner_id', userId).maybeSingle(),
  ])
  if (!session) return Response.json({ error: 'Session not found.' }, { status: 404 })
  if (!student) return Response.json({ error: 'Speller not found.' }, { status: 404 })
  if (session.student_id === studentId) return Response.json({ ok: true, studentName: student.name })

  const { error } = await supabase.from('sessions').update({ student_id: studentId, crp_id: null }).eq('id', sessionId)
  if (error) return Response.json({ error: error.message }, { status: 500 })

  const { data: invoices } = await supabase.from('invoices').select('id').eq('session_id', sessionId).eq('practitioner_id', userId)
  const invoiceIds = (invoices ?? []).map(i => i.id as string)
  if (invoiceIds.length) {
    await supabase.from('invoices').update({ student_id: studentId }).in('id', invoiceIds)
    await supabase.from('mileage_log').update({ student_id: studentId }).in('invoice_id', invoiceIds)
  }
  return Response.json({ ok: true, studentName: student.name, invoicesMoved: invoiceIds.length })
}
