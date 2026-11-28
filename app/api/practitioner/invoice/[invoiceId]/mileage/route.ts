import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getSupabase } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

// Two kinds of mileage per invoice:
// - the trip there ({ miles }): switch between a student's regular and
//   second trip, or none
// - the drive home ({ home: true|false }): the student's miles home, logged
//   as its own row so switching the trip there doesn't remove it
export async function POST(req: NextRequest, { params }: { params: Promise<{ invoiceId: string }> }) {
  const { invoiceId } = await params
  const { userId } = await auth()
  if (!userId) return Response.json({ error: 'Not logged in' }, { status: 401 })

  const body = await req.json()

  // Tolls only: update the toll on this invoice's trip (or drive-home) row.
  if (typeof body.tolls === 'number' || typeof body.tolls === 'string') {
    const supabaseT = getSupabase()
    const tolls = Math.max(0, parseFloat(String(body.tolls)) || 0)
    const homeRow = body.forHome === true
    const { data: inv } = await supabaseT.from('invoices').select('id, student_id, invoice_date').eq('id', invoiceId).eq('practitioner_id', userId).single()
    if (!inv) return Response.json({ error: 'Not found' }, { status: 404 })
    const { data: rows } = await supabaseT.from('mileage_log').select('id').eq('invoice_id', invoiceId).eq('practitioner_id', userId).eq('is_trip_home', homeRow)
    if (rows?.length) {
      const { error } = await supabaseT.from('mileage_log').update({ tolls }).eq('id', rows[0].id)
      if (error) return Response.json({ error: error.message }, { status: 500 })
    } else if (tolls > 0) {
      const { error } = await supabaseT.from('mileage_log').insert({ practitioner_id: userId, student_id: inv.student_id, invoice_id: invoiceId, miles: 0, tolls, trip_date: inv.invoice_date, is_trip_home: homeRow })
      if (error) return Response.json({ error: error.message }, { status: 500 })
    }
    return Response.json({ ok: true })
  }

  const isHome = typeof body.home === 'boolean'
  const supabase = getSupabase()

  const { data: invoice } = await supabase
    .from('invoices')
    .select('id, student_id, session_id, invoice_date')
    .eq('id', invoiceId)
    .eq('practitioner_id', userId)
    .single()
  if (!invoice) return Response.json({ error: 'Not found' }, { status: 404 })

  const { data: existing } = await supabase.from('mileage_log').select('*').eq('invoice_id', invoiceId).limit(1)
  let tripDate: string | null = existing?.[0]?.trip_date ?? null
  if (!tripDate && invoice.session_id) {
    const { data: session } = await supabase.from('sessions').select('session_date').eq('id', invoice.session_id).single()
    tripDate = session?.session_date ?? null
  }

  // Keep a toll already entered on the row being replaced; a new drive-home
  // row starts with the student's usual drive-home toll.
  const { data: sameRow } = await supabase.from('mileage_log').select('*').eq('invoice_id', invoiceId).eq('practitioner_id', userId).eq('is_trip_home', isHome).limit(1)
  let keepTolls: number | undefined = sameRow?.[0]?.tolls != null ? parseFloat(sameRow[0].tolls) : undefined
  let value: number
  if (isHome) {
    const { data: student } = await supabase.from('students').select('*').eq('id', invoice.student_id).single()
    value = body.home && student?.home_mileage ? parseFloat(student.home_mileage) : 0
    if (body.home && keepTolls === undefined && student?.home_tolls != null) keepTolls = parseFloat(student.home_tolls)
  } else {
    value = body.miles != null ? parseFloat(body.miles) : 0
  }

  const { error: deleteError } = await supabase.from('mileage_log').delete()
    .eq('invoice_id', invoiceId).eq('practitioner_id', userId).eq('is_trip_home', isHome)
  if (deleteError) return Response.json({ error: deleteError.message }, { status: 500 })

  // The drive-home row also carries the toll when leaving, so adding or
  // removing the drive home keeps that toll (0 miles when removed).
  // Removing the trip there removes its toll too.
  if (value > 0 || (isHome && (keepTolls ?? 0) > 0)) {
    const { error } = await supabase.from('mileage_log').insert({
      practitioner_id: userId,
      student_id: invoice.student_id,
      invoice_id: invoiceId,
      miles: value,
      trip_date: tripDate ?? invoice.invoice_date,
      is_trip_home: isHome,
      ...(keepTolls !== undefined ? { tolls: keepTolls } : {}),
    })
    if (error) return Response.json({ error: error.message }, { status: 500 })
  }
  return Response.json({ ok: true })
}
