import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { listConversations, saveConversation } from '@/lib/conversationStore'

export const dynamic = 'force-dynamic'

// GET: the practitioner's Tablet to Tablet conversations (newest first).
// POST { code, messages }: automatic save while a conversation is going on.
export async function GET() {
  const { userId } = await auth()
  if (!userId) return Response.json({ error: 'Not signed in' }, { status: 401 })
  return Response.json({ conversations: await listConversations(userId) })
}

export async function POST(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return Response.json({ signedIn: false }, { status: 401 })
  const { code, messages, drafts } = await req.json().catch(() => ({}))
  if (typeof code !== 'string' || !/^[A-Za-z0-9]{4,20}$/.test(code) || !Array.isArray(messages)) return Response.json({ error: 'Bad request' }, { status: 400 })
  if (!messages.length && !(Array.isArray(drafts) && drafts.length)) return Response.json({ ok: true, empty: true })
  const c = await saveConversation(userId, code, messages, Array.isArray(drafts) ? drafts : undefined)
  return Response.json({ ok: true, count: c.messages.length, savedTo: c.studentName ?? null })
}
