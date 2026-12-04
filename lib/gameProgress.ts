import { randomBytes } from 'crypto'
import { getSupabase } from './supabase'

// Games progress: every finished game (or game level) a speller plays in a
// session, on their paired tablet, or at home through their family games
// link is saved here, so the practitioner and family can see progress over
// time. Families get a private link (students.games_token) — no account,
// no login; turning the link off or making a new one stops the old link.

export interface GameResultRow {
  id: string
  game: string
  level: number | null
  score: number | null
  total: number | null
  source: 'session' | 'tablet' | 'home'
  played_at: string
}

const int = (v: unknown, max: number) => {
  const n = typeof v === 'number' ? Math.round(v) : NaN
  return Number.isFinite(n) && n >= 0 && n <= max ? n : null
}

/** Checks and saves one finished game. Returns false if the input isn't a real game result. */
export async function recordGameResult(input: {
  studentId: string; practitionerId: string; source: GameResultRow['source']
  game: unknown; level?: unknown; score?: unknown; total?: unknown
}): Promise<boolean> {
  const game = typeof input.game === 'string' && /^[a-z]{2,20}$/.test(input.game) ? input.game : null
  if (!game || game === 'levels') return false
  const { error } = await getSupabase().from('game_results').insert({
    student_id: input.studentId,
    practitioner_id: input.practitionerId,
    game,
    level: int(input.level, 100),
    score: int(input.score, 1000),
    total: int(input.total, 1000),
    source: input.source,
  })
  if (error) console.error('recordGameResult failed:', error.message)
  return !error
}

export async function getGameResults(studentId: string): Promise<GameResultRow[]> {
  const { data, error } = await getSupabase()
    .from('game_results')
    .select('id, game, level, score, total, source, played_at')
    .eq('student_id', studentId)
    .order('played_at', { ascending: false })
    .limit(1000)
  if (error) return []
  return (data ?? []) as GameResultRow[]
}

export async function getStudentByGamesToken(token: string): Promise<{ id: string; name: string; ageGroup: string; practitionerId: string } | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null
  const { data } = await getSupabase().from('students').select('id, name, age_group, practitioner_id').eq('games_token', token).maybeSingle()
  return data ? { id: data.id, name: data.name, ageGroup: data.age_group ?? '', practitionerId: data.practitioner_id } : null
}

export async function getGamesToken(studentId: string): Promise<string | null> {
  const { data } = await getSupabase().from('students').select('games_token').eq('id', studentId).maybeSingle()
  return data?.games_token ?? null
}

/** 'create' keeps an existing link; 'reset' makes a new one (the old stops working); 'off' turns it off. */
export async function setGamesToken(studentId: string, practitionerId: string, action: 'create' | 'reset' | 'off'): Promise<{ token: string | null } | { error: string }> {
  const supabase = getSupabase()
  const { data: student } = await supabase.from('students').select('id, games_token').eq('id', studentId).eq('practitioner_id', practitionerId).maybeSingle()
  if (!student) return { error: 'Not found' }
  if (action === 'create' && student.games_token) return { token: student.games_token }
  const token = action === 'off' ? null : randomBytes(18).toString('base64url')
  const { error } = await supabase.from('students').update({ games_token: token }).eq('id', studentId)
  return error ? { error: error.message } : { token }
}
