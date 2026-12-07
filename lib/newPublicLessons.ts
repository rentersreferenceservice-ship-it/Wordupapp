import { getSupabase } from './supabase'

/** Lesson ids (from the given ones) that are in the public library. */
export async function publicLessonIds(lessonIds: string[]): Promise<Set<string>> {
  if (!lessonIds.length) return new Set()
  const { data } = await getSupabase().from('lessons').select('id').in('id', lessonIds).is('practitioner_id', null)
  return new Set((data ?? []).map(l => l.id as string))
}
