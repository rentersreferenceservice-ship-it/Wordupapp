import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { SITE_EVENTS, logSiteEvent, type SiteEvent } from '@/lib/siteEvents'

export const dynamic = 'force-dynamic'

const OWNER = 'user_3CDvdqpvQ2gtVYzPEzJZuleRX9p'
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|monitor|curl|python|wget/i

export async function POST(req: NextRequest) {
  const { userId } = await auth()
  // The owner's own visits are marked "me" (and that device remembers it).
  const owner = userId === OWNER
  if (BOT.test(req.headers.get('user-agent') ?? '')) return Response.json({ ok: true })
  const b = await req.json().catch(() => ({}))
  if (!SITE_EVENTS.includes(b.event as SiteEvent) || b.event === 'paid' || b.event === 'donated') return Response.json({ ok: false })
  await logSiteEvent({
    event: b.event, visitor: b.visitor, path: b.path, referrer: b.referrer,
    detail: [owner || b.me === true ? 'me' : '', userId && !owner ? 'signed-in' : '', b.detail ?? ''].filter(Boolean).join(' · ') || null,
  }).catch(() => {})
  return Response.json(owner ? { owner: true } : { ok: true })
}
