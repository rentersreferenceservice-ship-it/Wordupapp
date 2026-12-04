import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getBook } from '@/lib/bookStore'
import PicturesClient from './PicturesClient'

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
    </main>
  )
}
