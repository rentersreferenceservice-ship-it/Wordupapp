import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import Anthropic from '@anthropic-ai/sdk'
import { getLesson } from '@/lib/lessonStore'
import { createBook, updateBook, updatePages } from '@/lib/bookStore'
import { CharacterLessonError, writeBookFromLesson } from '@/lib/bookPictures'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

// Step 1 of a flip book from a lesson: write its pages (words + what to
// draw), save it as a private draft linked to the lesson. The pictures are
// drawn next, one page per request, by the pictures page.
export async function POST(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return Response.json({ error: 'Not logged in' }, { status: 401 })
  const { lessonId } = await req.json().catch(() => ({}))
  const lesson = typeof lessonId === 'string' ? await getLesson(lessonId) : null
  if (!lesson) return Response.json({ error: 'Lesson not found' }, { status: 404 })

  try {
    const draft = await writeBookFromLesson(lesson)
    // The cover shows the lesson's own title.
    const book = await createBook(userId, { title: lesson.title, ageGroup: lesson.ageGroup })
    await updateBook(book.id, userId, { lessonId: lesson.id })
    await updatePages(book.id, userId, draft.pages.map(p => ({ imageUrl: '', caption: p.caption, scene: p.scene, look: draft.look, art: draft.art })))
    return Response.json({ id: book.id })
  } catch (e) {
    if (e instanceof CharacterLessonError) return Response.json({ error: e.message }, { status: 422 })
    console.error('from-lesson failed:', e)
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) {
      return Response.json({ error: "The AI service isn't accepting the app's key right now." }, { status: 503 })
    }
    return Response.json({ error: e instanceof Error ? e.message : 'Could not make the book — please try again.' }, { status: 500 })
  }
}
