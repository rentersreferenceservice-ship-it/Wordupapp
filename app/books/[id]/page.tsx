import { auth } from '@clerk/nextjs/server'
import type { Metadata, Viewport } from 'next'
import { getBook } from '@/lib/bookStore'
import BookViewer from './BookViewer'
import AddToTablet from './AddToTablet'

export const dynamic = 'force-dynamic'
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' }

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const book = await getBook(id)
  if (!book) return {}
  // Lets the book be added to a tablet's home screen as its own icon.
  const homeScreen: Metadata = book.visibility === 'private' ? {} : {
    manifest: `/books/${id}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: book.title, statusBarStyle: 'default' },
    icons: { icon: `/books/${id}/icon?size=192`, apple: `/books/${id}/icon?size=192` },
  }
  const canonical = { alternates: { canonical: `/books/${id}` } }
  if (book.visibility === 'private') return { title: book.title, robots: { index: false, follow: false } }
  if (!book.coverImageUrl) return { title: book.title, ...canonical, ...homeScreen }
  return {
    title: book.title,
    ...canonical,
    icons: { icon: book.coverImageUrl, apple: book.coverImageUrl },
    ...homeScreen,
    openGraph: {
      title: book.title,
      images: [{ url: book.coverImageUrl }],
    },
    twitter: {
      card: 'summary_large_image',
      title: book.title,
      images: [book.coverImageUrl],
    },
  }
}

export default async function PublicBookPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ add?: string }> }) {
  const { id } = await params
  const { add } = await searchParams
  const book = await getBook(id)

  if (!book) {
    return (
      <main className="min-h-screen bg-white flex items-center justify-center px-4">
        <p className="text-gray-500 text-sm">This book was not found.</p>
      </main>
    )
  }

  if (book.visibility === 'private') {
    // Private — only the owning, logged-in practitioner may view it here.
    const { userId } = await auth()
    if (!userId || userId !== book.practitionerId) {
      return (
        <main className="min-h-screen bg-white flex items-center justify-center px-4">
          <p className="text-gray-500 text-sm">This book isn&apos;t available.</p>
        </main>
      )
    }
  }

  return (
    <>
      <BookViewer book={book} />
      {add && book.visibility !== 'private' && <AddToTablet title={book.title} coverUrl={book.coverImageUrl} />}
    </>
  )
}
