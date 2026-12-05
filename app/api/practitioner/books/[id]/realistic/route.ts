import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getBook, updatePages } from '@/lib/bookStore'
import { getLesson } from '@/lib/lessonStore'
import { writeRealisticScenes } from '@/lib/bookPictures'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

// "Redo in realistic style": keeps the book's sentences, writes new
// realistic picture descriptions, and clears the pictures so the pictures
// page redraws them all (page 1 first, the rest matched to it).
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { userId } = await auth()
  if (!userId) return Response.json({ error: 'Not logged in' }, { status: 401 })
  const book = await getBook(id)
  if (!book || book.practitionerId !== userId) return Response.json({ error: 'Not found' }, { status: 404 })
  try {
    const lesson = book.lessonId ? await getLesson(book.lessonId) : null
    const { look, scenes } = await writeRealisticScenes(lesson, book.title, book.pages.map(p => p.caption))
    const pages = book.pages.map((p, i) => ({ imageUrl: '', caption: p.caption, scene: scenes[i], look }))
    const r = await updatePages(id, userId, pages)
    if ('error' in r) throw new Error(r.error)
    return Response.json({ pages })
  } catch (e) {
    console.error('realistic redo failed:', e)
    return Response.json({ error: e instanceof Error ? e.message : 'Could not redo the book — please try again.' }, { status: 500 })
  }
}
