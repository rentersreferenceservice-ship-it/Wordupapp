import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getSupabase } from '@/lib/supabase'
import { hasFullAccess } from '@/lib/access'
import { drawColoringPage, PictureError } from '@/lib/bookPictures'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

// Makes (once) and returns a lesson's coloring page. Saved on the lesson's
// last hunk, so it's only ever drawn once. Subscribers, practitioners and the
// lesson's owner can make one; everyone can use one that exists.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = getSupabase()
  const { data: lesson } = await supabase.from('lessons').select('id, title, age_group, hunks, hashtags, practitioner_id').eq('id', id).single()
  if (!lesson) return Response.json({ error: 'Lesson not found' }, { status: 404 })
  const hunks = (lesson.hunks ?? []) as { text: string; coloringPage?: { imageUrl: string } }[]
  const existing = hunks[hunks.length - 1]?.coloringPage?.imageUrl
  if (existing) return Response.json({ imageUrl: existing })

  const { userId } = await auth()
  // Drawing costs money per picture, so it needs an account (free).
  if (!userId) return Response.json({ error: 'Please create a free account (or log in) to make coloring pages.' }, { status: 401 })
  if (!(await hasFullAccess()) && !(userId && userId === lesson.practitioner_id)) {
    return Response.json({ error: 'Please sign in with a subscription to make coloring pages.' }, { status: 403 })
  }
  // Trace the flip book's cover when there is one, so the page matches the book.
  const { data: books } = await supabase.from('books').select('cover_image_url, subtitle').eq('lesson_id', id).not('cover_image_url', 'is', null)
  const coverUrl = (books ?? []).find(b => !(b.subtitle ?? '').startsWith('SKIPPED:'))?.cover_image_url ?? null
  try {
    const imageUrl = await drawColoringPage({
      lessonId: id, title: lesson.title, ageGroup: lesson.age_group ?? '', coverUrl,
      summary: (hunks[0]?.text ?? '').replace(/\([^)]*\)/g, '').slice(0, 400),
      isStory: Array.isArray(lesson.hashtags) && lesson.hashtags.some((h: string) => /^#?story$/i.test(h)),
    })
    const next = hunks.map((h, i) => (i === hunks.length - 1 ? { ...h, coloringPage: { imageUrl } } : h))
    await supabase.from('lessons').update({ hunks: next }).eq('id', id)
    return Response.json({ imageUrl })
  } catch (e) {
    console.error('coloring page failed:', e)
    return Response.json({ error: e instanceof PictureError ? e.message : 'Could not make the coloring page — please try again.' }, { status: 502 })
  }
}
