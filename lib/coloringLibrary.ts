import { getSupabase } from './supabase'
import { drawColoringPage } from './bookPictures'

// A growing collection of finger-painting coloring pages for the Ocular Motor
// Games page, in two age ranges. Stored in book-images/coloring/ as
// library-young-* and library-older-*; new ones are added on request and,
// until there are enough, one at a time by the hourly job.

export type ColoringAge = 'young' | 'older'
export const LIBRARY_TARGET = 12

const SUBJECTS: Record<ColoringAge, string[]> = {
  young: ['a friendly dinosaur', 'a butterfly', 'a rocket ship', 'a happy fish', 'a little house', 'a cat', 'a train engine', 'a big flower',
    'a turtle', 'an elephant', 'a sailboat', 'a smiling sun and cloud', 'a puppy', 'an owl', 'a fire truck', 'a snail', 'an apple tree', 'a whale'],
  older: ['a lighthouse by the sea', 'a hot air balloon', 'an owl on a branch', 'a castle', 'a sea turtle', 'a vintage bicycle', 'a mountain lake',
    'a tiger', 'a sailing ship', 'a guitar', 'a butterfly with patterned wings', 'a dragonfly', 'a city skyline', 'a horse', 'a treehouse', 'a hummingbird'],
}

export async function listColoringPages(age: ColoringAge): Promise<string[]> {
  const s = getSupabase().storage.from('book-images')
  const { data } = await s.list('coloring', { search: `library-${age}-`, limit: 500 })
  return (data ?? []).filter(f => f.name.startsWith(`library-${age}-`)).map(f => s.getPublicUrl(`coloring/${f.name}`).data.publicUrl)
}

export async function drawLibraryColoringPage(age: ColoringAge, idea?: string): Promise<string> {
  const subject = idea?.trim() || SUBJECTS[age][Math.floor(Math.random() * SUBJECTS[age].length)]
  return drawColoringPage({
    lessonId: `library-${age}`,
    title: subject,
    summary: `Draw ${subject}.`,
    ageGroup: age === 'young' ? 'Young Children (ages 6–8)' : 'Teens (ages 15–17)',
    isStory: false,
  })
}

/** Used by the hourly job: add one page to whichever age range has too few. */
export async function topUpColoringLibrary(): Promise<string | null> {
  for (const age of ['young', 'older'] as const) {
    if ((await listColoringPages(age)).length < LIBRARY_TARGET) return drawLibraryColoringPage(age)
  }
  return null
}
