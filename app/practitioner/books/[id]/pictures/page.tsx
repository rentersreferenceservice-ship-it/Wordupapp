import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getBook } from '@/lib/bookStore'
import PicturesClient from './PicturesClient'
import DeleteBookButton from '../../DeleteBookButton'

export const dynamic = 'force-dynamic'

export default async function BookPicturesPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ auto?: string }> }) {
  const { id } = await params
  const { auto } = await searchParams
  const { userId } = await auth()
  if (!userId) redirect('/practitioner/get-started')
  const book = await getBook(id)
  if (!book || book.practitionerId !== userId) redirect('/practitioner/books')
  return (
    <main className="min-h-screen px-4 sm:px-6 py-8 max-w-4xl mx-auto">
      <Link href="/practitioner/books" className="text-sm text-[#8a7060] hover:underline mb-4 block">← My Books</Link>
      <PicturesClient book={book} auto={!!auto} />
      <div className="mt-10 pt-4 border-t border-gray-200">
        <p className="text-sm text-gray-500 mb-2">Some pictures just won&apos;t draw? You can delete this book. It won&apos;t be made again.</p>
        <DeleteBookButton bookId={book.id} title={book.title} afterDelete="/practitioner/books" className="bg-white text-red-700 border-2 border-red-200 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-red-50 disabled:opacity-50" />
      </div>
    </main>
  )
}
