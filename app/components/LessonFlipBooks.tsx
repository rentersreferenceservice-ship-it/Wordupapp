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
              <p className="text-[9pt] text-gray-600">Read it right here on this screen, or add it to your speller&apos;s tablet as its own home-screen icon (tap the button there, or scan the code).</p>
              <div className="print:hidden flex gap-2 flex-wrap mt-2">
                <a href={`/books/${b.id}`} target="_blank" rel="noopener noreferrer"
                  className="inline-block bg-[#C9A435] text-[#2a1f17] border-2 border-[#ab8b2d] px-4 py-2 rounded-lg text-[10pt] font-semibold hover:bg-[#d4b14a]">📖 Open the book</a>
                <a href={bookAddUrl(b.id)} target="_blank" rel="noopener noreferrer"
                  className="inline-block bg-[#2a1f17] text-white border-2 border-[#2a1f17] px-4 py-2 rounded-lg text-[10pt] font-semibold hover:bg-[#5a4a3a]">📲 Add to a tablet</a>
              </div>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {qrs[i] && <img src={qrs[i]!} alt={`QR code to add “${b.title}” to a tablet`} width={96} height={96} className="bg-white rounded-lg border border-[#e8d79f]" />}
          </div>
        ))}
      </div>
    </div>
  )
}
