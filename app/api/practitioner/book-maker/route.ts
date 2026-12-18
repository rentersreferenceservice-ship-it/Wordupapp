import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { setBookMaker } from '@/lib/bookMakerSetting'
import { nhDay } from '@/lib/siteEvents'

export const dynamic = 'force-dynamic'

// Owner only: { action: 'resume' } or { action: 'later' } (ask again in a month).
export async function POST(req: NextRequest) {
  const { userId } = await auth()
  if (userId !== 'user_3CDvdqpvQ2gtVYzPEzJZuleRX9p') return Response.json({ error: 'Not allowed' }, { status: 403 })
  const { action } = await req.json().catch(() => ({}))
  if (action === 'resume') await setBookMaker({ paused: false })
  else if (action === 'later') await setBookMaker({ paused: true, askAfter: nhDay(new Date(Date.now() + 30 * 86400000)) })
  else return Response.json({ error: 'Unknown action' }, { status: 400 })
  return Response.json({ ok: true })
}
