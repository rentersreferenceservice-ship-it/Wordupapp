import { getSupabase } from './supabase'
import { getLesson } from './lessonStore'
import { createBook, getBook, updateBook, updatePages, type BookPage } from './bookStore'
import { applyBookPicturesToLesson } from './bookToLesson'
import { CharacterLessonError, SKIPPED_SUBTITLE, drawBookPage, writeBookFromLesson } from './bookPictures'
import { COST_PER_BOOK, NEW_LESSONS_SINCE, familyBooksThisMonth, familyCapFor, getBookMaker, nhMonth, setBookMaker } from './bookMakerSetting'
import { notifyFamilyCapReached } from './bookCapNotice'

// The flip-book maker: each call makes (or finishes) ONE book for the next
// lesson without one — practitioner lessons first, then public ones. Books
// are written from their lesson, drawn in the house style, linked to the
// lesson and left PRIVATE until the practitioner reviews and shares them.
// Used by the hourly job (app/api/cron/make-books) and "Make the next book now".

export const OWNER = 'user_3CDvdqpvQ2gtVYzPEzJZuleRX9p' // books belong to Word Up's account
const MAX_TRIES = 2 // per page; a page that fails twice is left for Redraw
const FAILS = 'book_maker_failures' // config: { lessonId: times its book couldn't be written }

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
        ageGroup: book.ageGroup, referenceUrl, art: pages[0]?.art,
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
  // Book finished: its pictures become the lesson's pictures too.
  const left = pages.filter(p => !p.imageUrl && (p.tries ?? 0) < MAX_TRIES).length
  if (!left) await applyBookPicturesToLesson(bookId).catch(() => 0)
  return { drawn, left }
}


export async function makeNextBook(): Promise<Record<string, unknown>> {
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
    return ({ finished: unfinished.id, ...r })
  }

  // 2. New lessons (made since NEW_LESSONS_SINCE, newest first) always get a
  // book — and so drawn pictures — even while the maker is paused: the
  // owner's first, then families' up to this month's cap.
  const has = new Set((books ?? []).map(b => b.lesson_id as string))
  const setting = await getBookMaker()
  const { data: recent } = await supabase.from('lessons').select('id, practitioner_id').gte('created_at', NEW_LESSONS_SINCE).order('created_at', { ascending: false }).limit(1000)
  // A lesson whose book couldn't be written twice is left alone (so it can't block the others).
  const { data: failRow } = await supabase.from('config').select('value').eq('key', FAILS).maybeSingle()
  const fails: Record<string, number> = (() => { try { return JSON.parse(String(failRow?.value ?? '{}')) } catch { return {} } })()
  const waiting = (recent ?? []).filter(l => !has.has(l.id as string) && (fails[l.id as string] ?? 0) < 2)
  let nextId: string | undefined = waiting.find(l => l.practitioner_id === OWNER)?.id as string | undefined
  let capReached = false
  if (!nextId) {
    const family = waiting.find(l => l.practitioner_id !== OWNER)
    if (family) {
      const spent = await familyBooksThisMonth(OWNER)
      if (spent.dollars + COST_PER_BOOK <= familyCapFor(setting) + 0.001) nextId = family.id as string
      else {
        capReached = true
        if (setting.capNotified !== nhMonth()) {
          await setBookMaker({ capNotified: nhMonth() })
          await notifyFamilyCapReached(familyCapFor(setting), spent.books).catch(e => console.error('cap notice failed:', e))
        }
      }
    }
  }

  // 3. Older lessons, only when the maker isn't paused (practitioner lessons first, oldest first).
  if (!nextId && !setting.paused) {
    const { data: own } = await supabase.from('lessons').select('id').eq('practitioner_id', OWNER).order('created_at', { ascending: true }).limit(2000)
    const { data: pub } = await supabase.from('lessons').select('id').is('practitioner_id', null).order('created_at', { ascending: true }).limit(2000)
    nextId = [...(own ?? []), ...(pub ?? [])].map(l => l.id as string).find(id => !has.has(id))
  }
  if (!nextId) return capReached
    ? { done: true, capReached: true, message: "This month's cap for families' lessons is reached." }
    : { done: true, message: setting.paused ? 'Every new lesson has a flip book (older ones are paused).' : 'Every lesson has a flip book.' }

  const lesson = await getLesson(nextId)
  if (!lesson) return ({ skipped: nextId })
  try {
    const draft = await writeBookFromLesson(lesson)
    // The cover shows the lesson's own title.
    const book = await createBook(OWNER, { title: lesson.title, ageGroup: lesson.ageGroup })
    await updateBook(book.id, OWNER, { lessonId: lesson.id })
    await updatePages(book.id, OWNER, draft.pages.map(p => ({ imageUrl: '', caption: p.caption, scene: p.scene, look: draft.look, art: draft.art })))
    const r = await drawMissing(book.id)
    return ({ created: book.id, lesson: lesson.title, ...r })
  } catch (e) {
    if (e instanceof CharacterLessonError) {
      // No book for character lessons — a hidden placeholder so it isn't tried again.
      await supabase.from('books').insert({ practitioner_id: OWNER, title: lesson.title, subtitle: SKIPPED_SUBTITLE, lesson_id: lesson.id, pages: [], visibility: 'private' })
      return { skipped: lesson.title, reason: e.character }
    }
    console.error('make-books: could not make a book for', lesson.title, e)
    fails[lesson.id] = (fails[lesson.id] ?? 0) + 1
    const value = JSON.stringify(fails)
    if (failRow) await supabase.from('config').update({ value }).eq('key', FAILS)
    else await supabase.from('config').insert({ key: FAILS, value })
    return { error: e instanceof Error ? e.message : String(e), lesson: lesson.title }
  }
}
