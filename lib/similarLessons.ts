import { getSupabase } from './supabase'

// Finds lessons already in Word Up on a similar topic, so a new lesson can
// take a different direction instead of repeating one that exists.

const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'about', 'what', 'how', 'why', 'when', 'their', 'they', 'your', 'are', 'was', 'were', 'its', 'of', 'a', 'an', 'to', 'in', 'on', 'is', 'lesson', 'lessons', 'story', 'history', 'science', 'world', 'life', 'facts', 'more', 'than'])

function words(text: string): Set<string> {
  return new Set(
    text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
      .filter(w => w.length >= 3 && !STOP.has(w))
      .map(w => w.replace(/(ies)$/, 'y').replace(/(es|s)$/, '')),
  )
}

export type SimilarLesson = { title: string; ageGroup: string; openings: string[] }

/** Up to `max` existing lessons whose topic or title shares the new topic's main words. */
export async function findSimilarLessons(topic: string, max = 4): Promise<SimilarLesson[]> {
  const want = words(topic)
  if (want.size === 0) return []
  const { data, error } = await getSupabase().from('lessons').select('id, title, topic, age_group').limit(5000)
  if (error || !data) return []
  const scored = data
    .map(r => {
      const have = words(`${r.title ?? ''} ${r.topic ?? ''}`)
      let shared = 0
      for (const w of want) if (have.has(w)) shared++
      return { r, score: shared / want.size }
    })
    // Topics of 1–2 words need all of them; longer topics need most of their words.
    .filter(x => x.score >= (want.size <= 2 ? 1 : 0.6))
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
  if (!scored.length) return []
  const { data: full } = await getSupabase().from('lessons').select('id, hunks').in('id', scored.map(x => x.r.id))
  const hunksById = new Map((full ?? []).map(f => [f.id as string, (f.hunks ?? []) as { text?: string }[]]))
  return scored.map(({ r }) => ({
    title: r.title as string,
    ageGroup: r.age_group as string,
    // The first sentence of each part shows the direction the lesson took.
    openings: (hunksById.get(r.id as string) ?? []).slice(0, 8)
      .map(h => (h.text ?? '').split(/(?<=[.!?])\s/)[0]?.trim().slice(0, 160))
      .filter(Boolean) as string[],
  }))
}

/** Prompt text telling the writer what already exists and to go a new way. */
export function newDirectionInstruction(similar: SimilarLesson[]): string {
  if (!similar.length) return ''
  const list = similar.map((s, i) =>
    `${i + 1}. "${s.title}" (${s.ageGroup})${s.openings.length ? `\n   It covers: ${s.openings.join(' / ')}` : ''}`).join('\n')
  return `\n\nLESSONS ALREADY IN THE LIBRARY ON THIS TOPIC:\n${list}\n\nNEW DIRECTION (required): This lesson must take a clearly different direction from every lesson above — a different angle or focus, different main facts and examples, a different order of ideas, and a different title. Do not reuse their titles, openings or main points. Pick an aspect of the topic they don't cover (for example a different time period, place, person, how-it-works detail, everyday connection, or surprising side of the topic), and make that the heart of this lesson.`
}
