import { NextRequest } from 'next/server'
import { getStudentByGamesToken, recordGameResult } from '@/lib/gameProgress'

export const dynamic = 'force-dynamic'

// A game finished at home through the speller's family games link.
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const student = await getStudentByGamesToken(token)
  if (!student) return Response.json({ error: 'This link is turned off.' }, { status: 404 })
  const body = await req.json().catch(() => ({}))
  const ok = await recordGameResult({ studentId: student.id, practitionerId: student.practitionerId, source: 'home', game: body.game, level: body.level, score: body.score, total: body.total })
  return Response.json({ ok })
}
