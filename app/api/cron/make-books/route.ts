import { NextRequest } from 'next/server'
import { getSupabase } from '@/lib/supabase'
import { getLesson } from '@/lib/lessonStore'
import { createBook, getBook, updateBook, updatePages, type BookPage } from '@/lib/bookStore'
import { drawBookPage, writeBookFromLesson } from '@/lib/bookPictures'

export const dynamic = 'force-dynamic'
export const maxDuration = 300

// Flip-book maker. The Vercel plan allows once-a-day jobs only, so
// vercel.json has 24 daily slots (one per hour); each run makes ONE book —
// about 24 a day — for
// lessons that don't have one yet, practitioner lessons first. Each book is
// written from its lesson, drawn in the house style, linked to the lesson
// and left PRIVATE until the practitioner reviews and shares it.
//
// To pause: set BOOK_AUTOMAKE=off in Vercel (or remove the cron).

const OWNER = 'user_3CDvdqpvQ2gtVYzPEzJZuleRX9p' // books belong to Word Up's account
const MAX_TRIES = 2 // per page; a page that fails twice is left for Redraw

type AutoPage = BookPage & { tries?: number }

async function drawMissing(bookId: string): Promise<{ drawn: number; left: number }> {
  const book = await getBook(bookId)
  if (!book) return { drawn: 0, left: 0 }
  const pages = book.pages as AutoPage[]
  let drawn = 0
  const drawOne = async (i: number, referenceUrl: string | null) => {
    try {
      const url = await drawBookPage({
        practitionerId: book.practitionerId, bookId, index: i,
        caption: pages[i].caption, scene: pages[i].scene || pages[i].caption, look: pages[i].look ?? '',
        ageGroup: book.ageGroup, referenceUrl,
      })
      pages[i] = { ...pages[i], imageUrl: url }
      drawn++
    } catch (e) {
      pages[i] = { ...pages[i], tries: (pages[i].tries ?? 0) + 1 }
      console.error(`make-books: page ${i + 1} of ${bookId} failed:`, e instanceof Error ? e.message : e)
    }
  }
  const started = Date.now()
  // Page 1 first — it sets the style for the rest.
  if (!pages[0].imageUrl && (pages[0].tries ?? 0) < MAX_TRIES) {
    await drawOne(0, null)
    if (pages[0].imageUrl) await updateBook(bookId, book.practitionerId, { coverImageUrl: pages[0].imageUrl })
  }
  if (pages[0].imageUrl) {
    const todo = pages.map((p, i) => (i > 0 && !p.imageUrl && (p.tries ?? 0) < MAX_TRIES ? i : -1)).filter(i => i > 0)
    let next = 0
    // Three at a time; stop starting new pages near the time limit.
    const worker = async () => { while (next < todo.length && Date.now() - started < 200_000) await drawOne(todo[next++], pages[0].imageUrl) }
    await Promise.all([worker(), worker(), worker()])
  }
  await updatePages(bookId, book.practitionerId, pages)
  return { drawn, left: pages.filter(p => !p.imageUrl && (p.tries ?? 0) < MAX_TRIES).length }
}

export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (process.env.BOOK_AUTOMAKE === 'off') return Response.json({ paused: true })
  const supabase = getSupabase()

  // 1. Finish a book that still has pages left to draw.
  const { data: books } = await supabase.from('books').select('id, lesson_id, pages').eq('practitioner_id', OWNER).not('lesson_id', 'is', null)
  // A book whose first picture failed twice can't go on (page 1 sets the
  // style), so it waits for the practitioner — it must not block the rest.
  const unfinished = (books ?? []).find(b => {
    const pages = (b.pages as AutoPage[] | null) ?? []
    if (pages[0] && !pages[0].imageUrl && (pages[0].tries ?? 0) >= MAX_TRIES) return false
    return pages.some(p => !p.imageUrl && p.scene && (p.tries ?? 0) < MAX_TRIES)
  })
  if (unfinished) {
    const r = await drawMissing(unfinished.id)
    return Response.json({ finished: unfinished.id, ...r })
  }

  // 2. Otherwise start the next lesson without a book (practitioner lessons first, oldest first).
  const has = new Set((books ?? []).map(b => b.lesson_id as string))
  const { data: own } = await supabase.from('lessons').select('id').eq('practitioner_id', OWNER).order('created_at', { ascending: true }).limit(2000)
  const { data: pub } = await supabase.from('lessons').select('id').is('practitioner_id', null).order('created_at', { ascending: true }).limit(2000)
  const nextId = [...(own ?? []), ...(pub ?? [])].map(l => l.id as string).find(id => !has.has(id))
  if (!nextId) return Response.json({ done: true, message: 'Every lesson has a flip book.' })

  const lesson = await getLesson(nextId)
  if (!lesson) return Response.json({ skipped: nextId })
  try {
    const draft = await writeBookFromLesson(lesson)
    // The cover shows the lesson's own title.
    const book = await createBook(OWNER, { title: lesson.title, ageGroup: lesson.ageGroup })
    await updateBook(book.id, OWNER, { lessonId: lesson.id })
    await updatePages(book.id, OWNER, draft.pages.map(p => ({ imageUrl: '', caption: p.caption, scene: p.scene, look: draft.look })))
    const r = await drawMissing(book.id)
    return Response.json({ created: book.id, lesson: lesson.title, ...r })
  } catch (e) {
    console.error('make-books: could not make a book for', lesson.title, e)
    return Response.json({ error: e instanceof Error ? e.message : String(e), lesson: lesson.title }, { status: 500 })
  }
}
