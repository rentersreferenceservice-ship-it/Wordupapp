import { listLessons } from '@/lib/lessonStore'
import LessonBrowser from './LessonBrowser'
import { auth } from '@clerk/nextjs/server'
import { getUserUsage } from '@/lib/usageStore'
import { getSupabase } from '@/lib/supabase'
import { PAY_WHAT_YOU_CAN } from '@/lib/payWhatYouCan'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'Free Letterboard Lessons for Spellers | Word Up',
  description: 'Hundreds of free letterboard lessons for nonspeaking and minimally speaking spellers, by age group: science, history, stories and more, with questions, spelling words and pictures.',
  alternates: { canonical: '/lessons' },
}

const ADMIN_USER_ID = 'user_3CDvdqpvQ2gtVYzPEzJZuleRX9p'

export default async function LessonsPage() {
  // Determine subscription status — guests and non-subscribers get preview mode
  let isSubscribed: boolean = PAY_WHAT_YOU_CAN
  try {
    const { userId } = await auth()
    if (userId === ADMIN_USER_ID) {
      isSubscribed = true
    } else if (userId && !isSubscribed) {
      const usage = await getUserUsage(userId)
      isSubscribed = usage.isSubscribed
    }
  } catch {
    // unauthenticated or auth error — treat as guest
  }

  let lessons: Awaited<ReturnType<typeof listLessons>> = []
  try {
    lessons = await listLessons()
  } catch {
    // show empty library rather than crashing
  }

  // Lessons with a shared flip book get a "Flip book inside" tag.
  let bookLessonIds: string[] = []
  try {
    const { data } = await getSupabase().from('books').select('lesson_id').not('lesson_id', 'is', null).neq('visibility', 'private')
    bookLessonIds = [...new Set((data ?? []).map(b => b.lesson_id as string))]
  } catch {}

  return <LessonBrowser lessons={lessons} isSubscribed={isSubscribed} bookLessonIds={bookLessonIds} />
}
