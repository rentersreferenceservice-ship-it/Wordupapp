import { ImageResponse } from 'next/og'
import { getBook } from '@/lib/bookStore'

export const dynamic = 'force-dynamic'

// Square home-screen icon for a flip book: its cover picture, or its title
// on a colored square if it has no cover.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const size = new URL(req.url).searchParams.get('size') === '192' ? 192 : 512
  const book = await getBook(id)
  if (!book || book.visibility === 'private') return new Response('Not found', { status: 404 })
  return new ImageResponse(
    book.coverImageUrl ? (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: '#ffffff' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={book.coverImageUrl} alt="" width={size} height={size} style={{ width: size, height: size, objectFit: 'cover' }} />
      </div>
    ) : (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#7c3aed', color: '#ffffff', fontSize: size / 7, fontWeight: 700, textAlign: 'center', padding: size / 10 }}>
        {book.title}
      </div>
    ),
    { width: size, height: size, headers: { 'Cache-Control': 'public, max-age=3600' } },
  )
}
