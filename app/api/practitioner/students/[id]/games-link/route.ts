import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { setGamesToken } from '@/lib/gameProgress'

export const dynamic = 'force-dynamic'

// Create, replace (old link stops working) or turn off a speller's family games link.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { userId } = await auth()
  if (!userId) return Response.json({ error: 'Not logged in' }, { status: 401 })
  const { action } = await req.json().catch(() => ({}))
  if (!['create', 'reset', 'off'].includes(action)) return Response.json({ error: 'Bad action' }, { status: 400 })
  const result = await setGamesToken(id, userId, action)
  if ('error' in result) return Response.json(result, { status: result.error === 'Not found' ? 404 : 500 })
  return Response.json(result)
}
