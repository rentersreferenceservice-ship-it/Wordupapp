import { NextRequest } from 'next/server'
import { generateLesson } from '@/lib/generateLesson'
import { saveLesson } from '@/lib/lessonStore'
import { kickBookMaker } from '@/lib/kickBookMaker'
import { auth } from '@clerk/nextjs/server'
import {
  getUserUsage,
  incrementLessons,
  FREE_LESSON_LIMIT,
  getFreeActionsUsed,
  MONTHLY_LESSON_LIMIT,
} from '@/lib/usageStore'
import { getSupabase } from '@/lib/supabase'
import { PAY_WHAT_YOU_CAN } from '@/lib/payWhatYouCan'

// Research + writing can take a couple of minutes.
export const maxDuration = 300

export async function POST(request: NextRequest) {
  try {
    const { topic, ageGroup, style, genre, email, story } = await request.json()
    const storyOpts = story && typeof story === 'object'
      ? { types: Array.isArray(story.types) ? story.types.map(String).slice(0, 2) : [], other: String(story.other ?? '').slice(0, 120), idea: String(story.idea ?? '').slice(0, 300) }
      : undefined

    if (!topic || !ageGroup) {
      return Response.json({ error: 'Topic and age group are required' }, { status: 400 })
    }

    const { userId } = await auth()

    // Non-logged-in users: gate by email, enforced server-side
    if (!userId) {
      const cleanEmail = (email ?? '').trim().toLowerCase()
      if (!cleanEmail || !cleanEmail.includes('@')) {
        return Response.json({ error: 'Email is required to generate a free lesson' }, { status: 400 })
      }

      const supabase = getSupabase()
      const { data: freeUser } = await supabase
        .from('free_users')
        .select('lessons_used')
        .eq('email', cleanEmail)
        .single()

      const lessonsUsed = freeUser?.lessons_used ?? 0
      if (lessonsUsed >= 2) {
        // Pay what you can: more lessons with a free account.
        return Response.json({ error: PAY_WHAT_YOU_CAN ? 'SIGNUP_REQUIRED' : 'SUBSCRIBE_REQUIRED' }, { status: 403 })
      }

      const lesson = await generateLesson(topic, ageGroup, style, genre, storyOpts)
      await saveLesson(lesson)
    kickBookMaker(request.nextUrl.origin) // drawn pictures + flip book, in the background

      await supabase.from('free_users').upsert(
        { email: cleanEmail, lessons_used: lessonsUsed + 1 },
        { onConflict: 'email' }
      )

      return Response.json(lesson)
    }

    const ADMIN_USER_ID = 'user_3CDvdqpvQ2gtVYzPEzJZuleRX9p'
    const isAdmin = userId === ADMIN_USER_ID
    const usage = await getUserUsage(userId)
    // Pay what you can: every account gets the monthly fair-use allowance.
    const full = usage.isSubscribed || PAY_WHAT_YOU_CAN

    if (!isAdmin && !full) {
      if (getFreeActionsUsed(usage.lessonsThisMonth, usage.printsThisMonth) >= FREE_LESSON_LIMIT) {
        return Response.json({ error: 'SUBSCRIBE_REQUIRED' }, { status: 403 })
      }
    }
    // 20 new lessons a month per account (printing is unlimited). Counts start
    // fresh on the 1st for everyone; the limit begins with January 2027, since
    // December's counts were wrong (old lifetime totals).
    if (!isAdmin && full && usage.monthKey >= '2027-01' && usage.lessonsThisMonth >= MONTHLY_LESSON_LIMIT) {
      return Response.json({ error: 'LESSON_LIMIT_REACHED' }, { status: 403 })
    }

    const lesson = await generateLesson(topic, ageGroup, style, genre, storyOpts)
    await saveLesson(lesson)
    kickBookMaker(request.nextUrl.origin) // drawn pictures + flip book, in the background
    await incrementLessons(userId)
    return Response.json(lesson)

  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Unknown error'
    console.error('Generate error:', e)
    return Response.json({ error: message }, { status: 500 })
  }
}
