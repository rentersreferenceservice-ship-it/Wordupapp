// Session Readiness & Context: quick check-offs for what may affect a
// speller's communication access in a session (sleep, illness, a big day…),
// plus three optional ratings. Stored on sessions.session_context (jsonb).
// Goal: context that matters for communication — not a medical tracker.

export const CONTEXT_FACTORS = [
  'Poor sleep', 'Fatigue', 'Illness', 'Allergies',
  'Pain / discomfort', 'Hunger', 'Thirst / dehydration', 'Medication change',
  'Possible seizure activity', 'Emotional dysregulation', 'Sensory overload', 'Something upsetting happened',
  'Big school / activity day', 'Change in routine', 'Hard transition', 'New environment',
  'Other',
] as const

// During the session (saved with the session's responses as SESSION_STATE).
export const STATE_OPTIONS = [
  'Happy', 'Excited', 'Silly', 'High energy',
  'Anxious', 'Frustrated', 'Sad', 'Overwhelmed',
  'Overstimulated', 'Understimulated', 'Sensory seeking',
  'Low energy', 'Shutdown', 'Stuck in loops',
  'Distracted', 'Transition difficulty',
  'Needed extra breaks', 'Impulsive pointing', 'Slow motor',
  'Hungry', 'Tired', 'Sick', 'Pain',
]

// How they left, alongside Departed: Regulated / Dysregulated.
export const AFTER_OPTIONS = ['Tired', 'Calm', 'Proud', 'Wanted to keep going']

export const RATINGS = [
  { key: 'regulation', label: 'Regulation', options: ['Low', 'Moderate', 'High'] },
  { key: 'motor', label: 'Motor readiness', options: ['Low', 'Moderate', 'High'] },
  { key: 'access', label: 'Communication access today', options: ['Limited', 'Variable', 'Strong'] },
] as const

export type RatingKey = typeof RATINGS[number]['key']

export interface SessionContext {
  factors?: string[]
  other?: string
  ratings?: Partial<Record<RatingKey, string>>
  after?: string[]
}

/** One plain line for session notes and transcripts, or '' if nothing is set. */
export function contextSummary(ctx: SessionContext | null | undefined): string {
  if (!ctx) return ''
  const factors = (ctx.factors ?? []).map(f => (f === 'Other' && ctx.other?.trim() ? ctx.other.trim() : f)).filter(f => f !== 'Other')
  const parts: string[] = []
  if (factors.length) parts.push(`Context today: ${factors.join(', ').toLowerCase()}.`)
  const r = ctx.ratings ?? {}
  const ratings = RATINGS.filter(x => r[x.key]).map(x => `${x.label.toLowerCase()} ${r[x.key]!.toLowerCase()}`)
  if (ratings.length) parts.push(`${ratings.join(', ').replace(/^./, c => c.toUpperCase())}.`)
  if (ctx.after?.length) parts.push(`Left the session: ${ctx.after.join(', ').toLowerCase()}.`)
  return parts.join(' ')
}
