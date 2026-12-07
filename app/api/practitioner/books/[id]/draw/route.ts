import { NextRequest } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getBook } from '@/lib/bookStore'
import { drawBookPage, PictureError } from '@/lib/bookPictures'

export const dynamic = 'force-dynamic'
// A picture can take up to a minute or so.
export const maxDuration = 300

// Draws one page of a flip book and returns the picture's address. The
// pictures page saves the book's pages itself (one writer, no overwrites).
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { userId } = await auth()
  if (!userId) return Response.json({ error: 'Not logged in' }, { status: 401 })
  const book = await getBook(id)
  if (!book || book.practitionerId !== userId) return Response.json({ error: 'Not found' }, { status: 404 })

  const body = await req.json().catch(() => ({}))
  const index = Number(body.index)
  const page = book.pages[index]
  if (!page) return Response.json({ error: 'No such page' }, { status: 400 })
  // Page 1's picture (sent by the page, since it may not be saved yet) keeps the rest matching.
  const referenceUrl = index > 0 ? (typeof body.referenceUrl === 'string' ? body.referenceUrl : book.pages[0]?.imageUrl) || null : null
  const caption = typeof body.caption === 'string' && body.caption.trim() ? body.caption.trim() : page.caption

  try {
    const url = await drawBookPage({
      practitionerId: userId, bookId: id, index,
      // A sentence edited on the pictures page is drawn as written.
      caption, scene: caption !== page.caption ? caption : (page.scene || caption), look: page.look ?? '', ageGroup: book.ageGroup, referenceUrl, art: book.pages[0]?.art,
    })
    return Response.json({ url })
  } catch (e) {
    console.error('draw page failed:', e)
    return Response.json({ error: e instanceof PictureError ? e.message : 'Could not draw this page — tap Redraw.' }, { status: 502 })
  }
}
