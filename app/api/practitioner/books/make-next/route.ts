import { auth } from '@clerk/nextjs/server'
import { makeNextBook, OWNER } from '@/lib/autoBooks'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

// "Make the next book now" on My Flip Books (Word Up's account only).
export async function POST() {
  const { userId } = await auth()
  if (userId !== OWNER) return Response.json({ error: 'Not allowed' }, { status: 403 })
  const r = await makeNextBook()
  return Response.json(r, { status: r.error ? 500 : 200 })
}
