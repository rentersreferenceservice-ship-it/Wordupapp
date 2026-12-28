import { auth } from '@clerk/nextjs/server'
import { getConversation } from '@/lib/conversationStore'

export const dynamic = 'force-dynamic'

// One saved Tablet to Tablet conversation, with all its messages.
export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { userId } = await auth()
  if (!userId) return Response.json({ error: 'Not signed in' }, { status: 401 })
  const { code } = await params
  const c = await getConversation(userId, code)
  return c ? Response.json(c) : Response.json({ error: 'Not found' }, { status: 404 })
}
