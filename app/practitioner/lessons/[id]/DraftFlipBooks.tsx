import Link from 'next/link'
import { getSupabase } from '@/lib/supabase'

// On the practitioner's own lesson page: flip books for this lesson that are
// still private (made by "Make a flip book" or overnight), with Preview and
// Review & share — so a book can be checked before families ever see it.
export default async function DraftFlipBooks({ lessonId, practitionerId }: { lessonId: string; practitionerId: string }) {
  const { data } = await getSupabase()
    .from('books')
    .select('id, title, cover_image_url, pages')
    .eq('lesson_id', lessonId)
    .eq('practitioner_id', practitionerId)
    .eq('visibility', 'private')
    .or('subtitle.is.null,subtitle.not.like.SKIPPED:*') // not the "no book" placeholders
  if (!data?.length) return null
  return (
    <div className="print:hidden my-4 border-2 border-dashed border-[#C9A435] bg-[#fbf5e3] rounded-2xl p-4">
      <p className="text-[11pt] font-bold text-[#5a4a3a] mb-1">📖 Flip book waiting for your review</p>
      <p className="text-[9pt] text-gray-600 mb-3">Only you can see this. Preview it, redraw any page, then share it so families see it here and in transcripts.</p>
      <div className="space-y-3">
        {data.map(b => {
          const pages = (b.pages ?? []) as { imageUrl?: string }[]
          const drawn = pages.filter(p => p.imageUrl).length
          return (
            <div key={b.id} className="flex items-center gap-4 flex-wrap">
              {b.cover_image_url
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={b.cover_image_url} alt="" className="w-16 h-16 rounded-lg object-cover border border-[#e8d79f]" />
                : <span className="w-16 h-16 rounded-lg bg-white border border-[#e8d79f] flex items-center justify-center text-2xl">📖</span>}
              <div className="flex-1 min-w-[180px]">
                <p className="font-semibold text-gray-900 text-[12pt]">{b.title}</p>
                <p className="text-[9pt] text-gray-500">{drawn === pages.length ? `✓ All ${pages.length} pictures drawn` : `${drawn} of ${pages.length} pictures drawn so far`}</p>
                <div className="flex gap-2 mt-2 flex-wrap">
                  <a href={`/books/${b.id}`} target="_blank" rel="noopener noreferrer"
                    className="inline-block bg-[#fdf9f4] text-[#2a1f17] border-2 border-[#a08060] px-4 py-2 rounded-lg text-[10pt] font-semibold hover:bg-[#f0ede8]">👀 Preview the book</a>
                  <Link href={`/practitioner/books/${b.id}/pictures`}
                    className="inline-block bg-[#2a1f17] text-white px-4 py-2 rounded-lg text-[10pt] font-semibold hover:bg-[#5a4a3a]">✓ Review &amp; share</Link>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
