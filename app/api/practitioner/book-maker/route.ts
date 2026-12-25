import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { familyCapFor, getBookMaker, nhMonth, setBookMaker } from '@/lib/bookMakerSetting'
import { kickBookMaker } from '@/lib/kickBookMaker'
import { nhDay } from '@/lib/siteEvents'

export const dynamic = 'force-dynamic'

// Owner only: { action: 'resume' }, { action: 'later' } (ask again in a month),
// { action: 'raise-cap', dollars } (more for families' lesson pictures this month)
// or { action: 'keep-cap' } (leave this month's cap as is).
export async function POST(req: NextRequest) {
  const { userId } = await auth()
  if (userId !== 'user_3CDvdqpvQ2gtVYzPEzJZuleRX9p') return Response.json({ error: 'Not allowed' }, { status: 403 })
  const { action, dollars } = await req.json().catch(() => ({}))
  if (action === 'resume') await setBookMaker({ paused: false })
  else if (action === 'later') await setBookMaker({ paused: true, askAfter: nhDay(new Date(Date.now() + 30 * 86400000)) })
  else if (action === 'raise-cap') {
    const add = Number(dollars)
    if (!(add > 0 && add <= 200)) return Response.json({ error: 'Pick an amount' }, { status: 400 })
    const s = await getBookMaker()
    const month = nhMonth()
    const extra = (s.capExtra?.month === month ? s.capExtra.dollars : 0) + add
    // Clearing capNotified means you're told again if the new cap is reached.
    await setBookMaker({ capExtra: { month, dollars: extra }, capNotified: undefined, capDismissed: undefined })
    kickBookMaker(req.nextUrl.origin) // catch up on families' lessons that were waiting
    return Response.json({ ok: true, cap: familyCapFor({ ...s, capExtra: { month, dollars: extra } }) })
  }
  else if (action === 'keep-cap') await setBookMaker({ capDismissed: nhMonth() })
  else return Response.json({ error: 'Unknown action' }, { status: 400 })
  return Response.json({ ok: true })
}
