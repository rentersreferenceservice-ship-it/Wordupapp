import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { activateVerifiedCheckout } from '@/lib/activateCheckout'

export const dynamic = 'force-dynamic'

// Backup to the Stripe webhook for the practitioner welcome page (same checks
// as the family success page: finished checkout, same user, live subscription).
export async function POST(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return Response.json({ error: 'Not logged in' }, { status: 401 })
  const { sessionId } = await req.json().catch(() => ({}))
  const kind = await activateVerifiedCheckout(typeof sessionId === 'string' ? sessionId : null, userId, 'practitioner')
  return Response.json({ activated: kind === 'practitioner' })
}
