import { auth } from '@clerk/nextjs/server'
import { newPublicLessonsWithoutBook } from '@/lib/newPublicLessons'
import MakeBookButton from '@/app/practitioner/lessons/[id]/MakeBookButton'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getBooks } from '@/lib/bookStore'
import MakeNextBookButton from './MakeNextBookButton'

export const dynamic = 'force-dynamic'

export default async function BooksLibraryPage() {
  const { userId } = await auth()
  if (!userId) redirect('/practitioner/get-started')

  const books = await getBooks(userId)
  const newPublic = userId === 'user_3CDvdqpvQ2gtVYzPEzJZuleRX9p' ? await newPublicLessonsWithoutBook() : []

  return (
    <main className="min-h-screen px-6 py-8 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <Link href="/practitioner/dashboard" className="text-sm text-[#8a7060] hover:underline mb-1 block">← Dashboard</Link>
          <h1 className="text-2xl font-bold text-gray-900">My Books</h1>
        </div>
        <div className="flex gap-2">
          <Link href="/practitioner/books/generate" className="bg-white text-[#5a4a3a] border-2 border-[#a08060] px-4 py-2 rounded-lg text-sm font-medium hover:bg-[#f0ede8] transition-colors">
            ✨ Generate with AI
          </Link>
          <Link href="/practitioner/books/new" className="bg-[#2a1f17] text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-[#5a4a3a] transition-colors">
            + New Book
          </Link>
        </div>
      </div>

      {userId === 'user_3CDvdqpvQ2gtVYzPEzJZuleRX9p' && <MakeNextBookButton />}

      {/* New lessons people made in the public library that don't have a flip book yet. */}
      {newPublic.length > 0 && (
        <section className="mb-8 border-2 border-[#C9A435] bg-[#fbf5e3] rounded-2xl p-4">
          <h2 className="text-lg font-bold text-[#2a1f17]">🆕 New public library lessons <span className="text-sm font-normal">({newPublic.length} without a flip book)</span></h2>
          <p className="text-sm text-[#5a4a3a] mb-3">Made on the public Lesson Generator in the last 30 days. Make a book for any you like — it stays private until you review and share it.</p>
          <ul className="space-y-2">
            {newPublic.map(l => (
              <li key={l.id} className="bg-white rounded-xl border border-[#e8d79f] px-3 py-2 flex items-center justify-between gap-3 flex-wrap">
                <div className="min-w-[200px] flex-1">
                  <Link href={`/lessons/${l.id}`} className="font-semibold text-gray-900 hover:text-[#8a7060]">{l.isStory ? '✨ ' : ''}{l.title}</Link>
                  <p className="text-xs text-gray-500">{l.ageGroup} · made {new Date(l.createdAt).toLocaleDateString()}</p>
                </div>
                <MakeBookButton lessonId={l.id} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Books made from lessons (overnight or with "Make a flip book") wait here until shared. */}
      {(() => {
        const toReview = books.filter(b => b.lessonId && b.visibility === 'private' && b.pages.some(p => p.scene))
        if (!toReview.length) return null
        const ready = toReview.filter(b => b.pages.every(p => p.imageUrl))
        return (
          <section className="mb-8 border-2 border-[#e8d79f] bg-[#fbf5e3] rounded-2xl p-4">
            <h2 className="text-lg font-bold text-[#5a4a3a]">📖 New books to review <span className="text-sm font-normal">({ready.length} ready{toReview.length > ready.length ? `, ${toReview.length - ready.length} still being drawn` : ''})</span></h2>
            <p className="text-sm text-[#5a4a3a] mb-3">Flip through each one, redraw any page, then tap <b>Share with families</b>. Families don&apos;t see a book until you share it.</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {toReview.map(b => {
                const done = b.pages.filter(p => p.imageUrl).length
                return (
                  <Link key={b.id} href={`/practitioner/books/${b.id}/pictures`} className="group bg-white rounded-xl border border-[#e8d79f] p-2">
                    <div className="aspect-square bg-gray-100 rounded-lg overflow-hidden mb-1.5 flex items-center justify-center">
                      {b.coverImageUrl
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={b.coverImageUrl} alt={b.title} className="w-full h-full object-cover" />
                        : <span className="text-xs text-gray-400">Drawing…</span>}
                    </div>
                    <p className="text-xs font-semibold text-gray-900 group-hover:text-[#2a1f17] line-clamp-2">{b.title}</p>
                    <p className="text-[11px] text-gray-500">{done === b.pages.length ? '✓ Ready to review' : `${done} of ${b.pages.length} pictures`}</p>
                  </Link>
                )
              })}
            </div>
          </section>
        )
      })()}

      {books.length === 0 ? (
        <p className="text-sm text-gray-400 text-center py-10">No books yet. Create your first one to get started.</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {books.map(b => (
            <Link key={b.id} href={`/practitioner/books/${b.id}/edit`} className="group">
              <div className="aspect-[3/4] bg-gray-100 rounded-xl overflow-hidden border border-gray-200 mb-2 flex items-center justify-center">
                {b.coverImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={b.coverImageUrl} alt={b.title} className="w-full h-full object-cover" />
                ) : (
                  <span className="text-gray-300 text-xs">No cover</span>
                )}
              </div>
              <p className="text-sm font-medium text-gray-900 group-hover:text-[#2a1f17] truncate">{b.title}</p>
              <p className="text-xs text-gray-400">
                {b.pages.length} page{b.pages.length === 1 ? '' : 's'} · {b.visibility === 'link' ? 'Shared by link' : b.visibility === 'public' ? 'Public' : 'Private'}
              </p>
              {b.ageGroup && <p className="text-xs text-[#8a7060] mt-0.5">{b.ageGroup}</p>}
            </Link>
          ))}
        </div>
      )}
    </main>
  )
}
