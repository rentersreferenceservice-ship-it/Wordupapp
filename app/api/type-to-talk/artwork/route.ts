import { NextRequest } from 'next/server'
import { getSupabase } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

// A coloring page the speller finished on their paired tablet: attached to
// the session the tablet is linked to (with the transcript's pictures).
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null)
  const code = String(form?.get('code') ?? '').toUpperCase()
  const file = form?.get('file') as File | null
  if (!/^[A-Z0-9]{4,10}$/.test(code) || !file) return Response.json({ ok: false }, { status: 400 })
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) return Response.json({ ok: false }, { status: 400 })

  const supabase = getSupabase()
  const { data: pairing } = await supabase.from('tt_session_pairings').select('session_id, practitioner_id').eq('code', code).maybeSingle()
  if (!pairing?.session_id || pairing.practitioner_id === 'public') return Response.json({ ok: false, reason: 'No session linked to this tablet.' })
  const { data: session } = await supabase.from('sessions').select('notes_images, practitioner_id').eq('id', pairing.session_id).maybeSingle()
  if (!session) return Response.json({ ok: false })

  const path = `${session.practitioner_id}/${pairing.session_id}/coloring-${Date.now()}.jpg`
  const { error } = await supabase.storage.from('session-images').upload(path, await file.arrayBuffer(), { contentType: file.type })
  if (error) return Response.json({ ok: false, reason: error.message }, { status: 500 })
  const url = supabase.storage.from('session-images').getPublicUrl(path).data.publicUrl
  await supabase.from('sessions').update({ notes_images: [...(session.notes_images ?? []), url] }).eq('id', pairing.session_id)
  return Response.json({ ok: true })
}
