import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getSupabase } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

// Matches each video (by when it was recorded) to a session: the session
// started closest before the recording that day, or else a calendar
// appointment at that time. Returns what the check list needs: student,
// session, whether it's already invoiced, the rate and the funder email.
export async function POST(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return Response.json({ error: 'Not logged in' }, { status: 401 })
  const { videos, tzOffsetMinutes } = await req.json().catch(() => ({}))
  if (!Array.isArray(videos)) return Response.json({ error: 'No videos' }, { status: 400 })
  const supabase = getSupabase()

  const times = videos.map((v: { recordedAt: number }) => Number(v.recordedAt)).filter(Number.isFinite)
  const from = new Date(Math.min(...times) - 2 * 864e5).toISOString()
  const to = new Date(Math.max(...times) + 864e5).toISOString()
  const localDate = (ms: number) => new Date(ms - (Number(tzOffsetMinutes) || 0) * 60_000).toISOString().slice(0, 10)

  const [{ data: sessions }, { data: students }, { data: invoices }, { data: appts }] = await Promise.all([
    supabase.from('sessions').select('id, student_id, session_date, created_at, lesson_title').eq('practitioner_id', userId).gte('created_at', from).lte('created_at', to),
    supabase.from('students').select('id, name, session_rate, funder_email, funder_name').eq('practitioner_id', userId),
    supabase.from('invoices').select('session_id').eq('practitioner_id', userId).not('session_id', 'is', null),
    supabase.from('appointments').select('student_id, appointment_date, appointment_time, duration_minutes').eq('practitioner_id', userId).gte('appointment_date', from.slice(0, 10)).lte('appointment_date', to.slice(0, 10)),
  ])
  const { data: settings } = await supabase.from('practitioner_settings').select('session_rate').eq('practitioner_id', userId).maybeSingle()
  const defaultRate = settings?.session_rate ?? null
  const invoiced = new Set((invoices ?? []).map(i => i.session_id as string))
  // Sessions that already have their video (e.g. a batch that was interrupted).
  const sessionIds = (sessions ?? []).map(s => s.id as string)
  const { data: vids } = sessionIds.length
    ? await supabase.from('session_responses').select('session_id').eq('question_type', 'SESSION_VIDEO').in('session_id', sessionIds)
    : { data: [] as { session_id: string }[] }
  const hasVideo = new Set((vids ?? []).map(v => v.session_id as string))
  const studentById = new Map((students ?? []).map(s => [s.id as string, s]))

  const results = videos.map((v: { name: string; recordedAt: number }) => {
    const t = Number(v.recordedAt)
    const day = localDate(t)
    // 1. The session started closest before the recording (within 3 hours), that day.
    const candidates = (sessions ?? [])
      .filter(s => s.session_date === day)
      .map(s => ({ s, start: new Date(s.created_at as string).getTime() }))
      .filter(x => x.start <= t + 30 * 60_000 && t - x.start < 3 * 3600_000)
      .sort((a, b) => Math.abs(t - a.start) - Math.abs(t - b.start))
    let session: (typeof candidates)[number]["s"] | null = candidates[0]?.s ?? null
    let studentId = session?.student_id as string | undefined
    // 2. Otherwise a calendar appointment at that time, then that student's session that day.
    if (!studentId) {
      const mins = Math.round(((t - (Number(tzOffsetMinutes) || 0) * 60_000) % 864e5) / 60_000)
      const appt = (appts ?? []).find(a => {
        if (a.appointment_date !== day || !a.appointment_time) return false
        const [h, m] = String(a.appointment_time).split(':').map(Number)
        const start = h * 60 + m
        return mins >= start - 30 && mins <= start + (a.duration_minutes ?? 60) + 30
      })
      studentId = appt?.student_id ?? undefined
      if (studentId) session = (sessions ?? []).find(s => s.session_date === day && s.student_id === studentId) ?? null
    }
    const st = studentId ? studentById.get(studentId) : undefined
    return {
      name: v.name, recordedAt: t, day,
      studentId: studentId ?? null, studentName: st?.name ?? null,
      sessionId: session?.id ?? null, lessonTitle: session?.lesson_title ?? null,
      invoiced: session ? invoiced.has(session.id as string) : false,
      hasVideo: session ? hasVideo.has(session.id as string) : false,
      rate: st?.session_rate ?? defaultRate, funderEmail: st?.funder_email ?? null,
    }
  })
  // For changing a match by hand: each student's sessions in this window.
  const sessionsByStudent: Record<string, { id: string; day: string; lessonTitle: string | null; invoiced: boolean }[]> = {}
  for (const s of sessions ?? []) {
    (sessionsByStudent[s.student_id as string] ??= []).push({ id: s.id, day: s.session_date, lessonTitle: s.lesson_title ?? null, invoiced: invoiced.has(s.id as string) })
  }
  return Response.json({
    results,
    students: (students ?? []).map(s => ({ id: s.id, name: s.name, rate: s.session_rate ?? defaultRate, funderEmail: s.funder_email ?? null })).sort((a, b) => String(a.name).localeCompare(String(b.name))),
    sessionsByStudent,
  })
}
