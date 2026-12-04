import { getBooksForLesson } from '@/lib/bookStore'
import { generateQRDataUrlFromUrl } from '@/lib/qrcode'

export const BOOK_SITE = 'https://www.worduplessongenerator.com'
export const bookAddUrl = (bookId: string) => `${BOOK_SITE}/books/${bookId}?add=1`

// Flip books that go with this lesson: tap to add one to the speller's
// tablet (its own home-screen icon), or scan the QR — also on the printout.
export default async function LessonFlipBooks({ lessonId }: { lessonId: string }) {
  const books = await getBooksForLesson(lessonId)
  if (!books.length) return null
  const qrs = await Promise.all(books.map(b => generateQRDataUrlFromUrl(bookAddUrl(b.id)).catch(() => null)))
  return (
    <div className="my-4 border-2 border-[#e8d79f] bg-[#fbf5e3] rounded-2xl p-4 break-inside-avoid">
      <p className="text-[11pt] font-bold text-[#5a4a3a] mb-2">📖 Flip book{books.length > 1 ? 's' : ''} for this lesson</p>
      <div className="space-y-3">
        {books.map((b, i) => (
          <div key={b.id} className="flex items-center gap-4 flex-wrap">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {b.coverImageUrl && <img src={b.coverImageUrl} alt="" className="w-16 h-16 rounded-lg object-cover border border-[#e8d79f]" />}
            <div className="flex-1 min-w-[180px]">
              <p className="font-semibold text-gray-900 text-[12pt]">{b.title}</p>
              <p className="text-[9pt] text-gray-600">On your speller&apos;s tablet, tap the button (or scan the code) to put this book on the home screen as its own icon.</p>
              <a href={bookAddUrl(b.id)} target="_blank" rel="noopener noreferrer"
                className="print:hidden inline-block mt-2 bg-[#2a1f17] text-white px-4 py-2 rounded-lg text-[10pt] font-semibold hover:bg-[#5a4a3a]">📲 Add to a tablet</a>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {qrs[i] && <img src={qrs[i]!} alt={`QR code to add “${b.title}” to a tablet`} width={96} height={96} className="bg-white rounded-lg border border-[#e8d79f]" />}
          </div>
        ))}
      </div>
    </div>
  )
}
