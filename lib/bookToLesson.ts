import { getSupabase } from './supabase'

// A lesson's pictures come from its flip book: once the book is fully drawn,
// each hunk gets the book page that covers the same part of the lesson.
// The book follows the lesson in order, so each hunk is matched to the pages
// near its place in the book, picking the one that shares the most words.
// Free (no AI). The hunk's earlier stock photo is kept as stockImageUrl.

const STOP = new Set('the a an and or of to in on at is are was were it its for with as by from that this these those be has have had but not they their them he she his her you your we our'.split(' '))
const words = (t: string) => new Set((t.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter(w => !STOP.has(w)))

type Page = { imageUrl?: string; caption?: string; scene?: string; tries?: number }
type Hunk = { text: string; imageUrl?: string; imageAlt?: string; stockImageUrl?: string; [k: string]: unknown }

export function matchPagesToHunks(hunks: Hunk[], pages: Page[]): number[] {
  const H = hunks.length, P = pages.length
  const pageWords = pages.map(p => words(`${p.caption ?? ''} ${p.scene ?? ''}`))
  const used = new Set<number>()
  return hunks.map((h, i) => {
    const hw = words(h.text)
    const center = Math.floor(((i + 0.5) * P) / H)
    let best = -1, bestScore = -1
    for (let j = Math.max(0, center - 2); j <= Math.min(P - 1, center + 2); j++) {
      if (!pages[j]?.imageUrl || used.has(j)) continue
      let score = 0
      for (const w of pageWords[j]) if (hw.has(w)) score++
      score -= Math.abs(j - center) * 0.5 // prefer the page at the hunk's place
      if (score > bestScore) { bestScore = score; best = j }
    }
    if (best < 0) best = Math.min(P - 1, center)
    used.add(best)
    return best
  })
}

/** Copies a finished book's pictures into its lesson. Returns how many hunks changed. */
export async function applyBookPicturesToLesson(bookId: string): Promise<number> {
  const supabase = getSupabase()
  const { data: book } = await supabase.from('books').select('lesson_id, pages, visibility').eq('id', bookId).single()
  const pages = (book?.pages ?? []) as Page[]
  // Done = every page drawn, or given up on after 2 tries (those hunks keep their photo).
  if (!book?.lesson_id || !pages.length || !pages[0].imageUrl || pages.some(p => !p.imageUrl && (p.tries ?? 0) < 2)) return 0
  const { data: lesson } = await supabase.from('lessons').select('hunks, practitioner_id').eq('id', book.lesson_id).single()
  // Public-library lessons only switch once the book is approved (shared), so
  // families never see pictures that haven't been checked.
  if (lesson && !lesson.practitioner_id && book.visibility === 'private') return 0
  const hunks = (lesson?.hunks ?? []) as Hunk[]
  if (!hunks.length) return 0
  const match = matchPagesToHunks(hunks, pages)
  let changed = 0
  const next = hunks.map((h, i) => {
    const page = pages[match[i]]
    if (!page?.imageUrl || page.imageUrl === h.imageUrl) return h
    changed++
    const stock = h.stockImageUrl ?? (h.imageUrl && !/\/book-images\//.test(h.imageUrl) ? h.imageUrl : undefined)
    return { ...h, imageUrl: page.imageUrl, imageAlt: page.caption ?? h.imageAlt, ...(stock ? { stockImageUrl: stock } : {}) }
  })
  if (changed) await supabase.from('lessons').update({ hunks: next }).eq('id', book.lesson_id)
  return changed
}
