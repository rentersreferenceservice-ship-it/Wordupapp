import { getBook } from '@/lib/bookStore'

export const dynamic = 'force-dynamic'

// Each flip book is its own home-screen "app": its own title and cover
// icon, opening full screen on just that book (scope = this book only).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const book = await getBook(id)
  if (!book || book.visibility === 'private') return new Response('Not found', { status: 404 })
  const base = `/books/${id}`
  return new Response(JSON.stringify({
    id: base,
    name: book.title,
    short_name: book.title.length > 24 ? `${book.title.slice(0, 22).trim()}…` : book.title,
    description: book.subtitle || 'A Word Up flip book',
    start_url: `${base}?app=1`,
    scope: base,
    display: 'standalone',
    orientation: 'any',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [
      { src: `${base}/icon?size=192`, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: `${base}/icon?size=512`, sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  }), { headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'public, max-age=300' } })
}
