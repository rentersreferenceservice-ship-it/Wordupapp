import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { generateLesson } from '@/lib/generateLesson'
import { saveLesson } from '@/lib/lessonStore'
import { kickBookMaker } from '@/lib/kickBookMaker'

// Research + writing can take a couple of minutes.
export const maxDuration = 300

export async function POST(request: NextRequest) {
  try {
    const { userId } = await auth()
    if (!userId) return Response.json({ error: 'Unauthorized' }, { status: 401 })

    const { getPractitionerSubscription } = await import('@/lib/practitionerStore')
    const sub = await getPractitionerSubscription(userId)
    if (!sub?.isActive) return Response.json({ error: 'Subscription required' }, { status: 403 })

    const { topic, ageGroup, style, genre, story } = await request.json()
    if (!topic || !ageGroup) return Response.json({ error: 'Topic and age group are required' }, { status: 400 })

    const storyOpts = story && typeof story === 'object' ? { types: Array.isArray(story.types) ? story.types.map(String).slice(0, 2) : story.type ? [String(story.type)] : [], other: String(story.other ?? '').slice(0, 120), idea: String(story.idea ?? '').slice(0, 300) } : undefined
    const lesson = await generateLesson(topic, ageGroup, style, genre, storyOpts)
    lesson.practitionerId = userId
    await saveLesson(lesson)
    kickBookMaker(request.nextUrl.origin) // drawn pictures + flip book, in the background

    return Response.json(lesson)
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    console.error('Practitioner generate error:', e)
    return Response.json({ error: message }, { status: 500 })
  }
}
