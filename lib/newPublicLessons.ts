import { getSupabase } from './supabase'

/** Public-library lessons made in the last 30 days that have no flip book yet
 *  (made by anyone on the public generator) — so the practitioner can make one. */
export async function newPublicLessonsWithoutBook(): Promise<{ id: string; title: string; ageGroup: string; createdAt: string; isStory: boolean }[]> {
  const supabase = getSupabase()
  const since = new Date(Date.now() - 30 * 864e5).toISOString()
  const [{ data: lessons }, { data: books }] = await Promise.all([
    supabase.from('lessons').select('id, title, age_group, created_at, hashtags').is('practitioner_id', null).gte('created_at', since).order('created_at', { ascending: false }),
    supabase.from('books').select('lesson_id').not('lesson_id', 'is', null),
  ])
  const has = new Set((books ?? []).map(b => b.lesson_id as string))
  return (lessons ?? []).filter(l => !has.has(l.id)).map(l => ({
    id: l.id, title: l.title, ageGroup: l.age_group ?? '', createdAt: l.created_at,
    isStory: Array.isArray(l.hashtags) && l.hashtags.some((h: string) => /^#?story$/i.test(h)),
  }))
}
