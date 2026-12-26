import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import DonateBanner from '@/app/components/DonateBanner'
import { PAY_WHAT_YOU_CAN } from '@/lib/payWhatYouCan'
import ColoringPageCard from '@/app/components/ColoringPageCard'
import SendPictureButton from '@/app/components/SendPictureButton'
import MakeBookButton from '@/app/practitioner/lessons/[id]/MakeBookButton'
import DraftFlipBooks from '@/app/practitioner/lessons/[id]/DraftFlipBooks'
import OmbreRow from '@/app/components/OmbreRow'
import LessonFlipBooks from '@/app/components/LessonFlipBooks'
import { getLesson } from '@/lib/lessonStore'
import { getUserUsage } from '@/lib/usageStore'
import { getPractitionerSubscription } from '@/lib/practitionerStore'
import type { QuestionType } from '@/lib/types'
import PrintButton from './PrintButton'
import DeleteButton from './DeleteButton'
import EditTypesButton from './EditTypesButton'
import SuggestEditButton from './SuggestEditButton'
import VerifyToggle from './VerifyToggle'
import FactCheckButton from './FactCheckButton'
import TranslateButton from './TranslateButton'
import WritingPromptTabs from './WritingPromptTabs'
import VaktVideoQR from '@/app/components/VaktVideoQR'
import TabletConnectionProvider from '@/app/components/TabletConnectionProvider'
import SendToTabletButton from '@/app/components/SendToTabletButton'
import BrainBreakCard from '@/app/components/BrainBreakCard'
import WatchVideoCard from '@/app/components/WatchVideoCard'
import Link from 'next/link'
import AddBrainBreaksButton from '@/app/components/AddBrainBreaksButton'
import { auth } from '@clerk/nextjs/server'
import { generateQRDataUrl } from '@/lib/qrcode'

const ADMIN_USER_ID = 'user_3CDvdqpvQ2gtVYzPEzJZuleRX9p'

export const dynamic = 'force-dynamic'

const QUESTION_COLORS: Record<QuestionType, string> = {
  'KNOWN': 'text-green-700',
  'SEMI-OPEN': 'text-orange-500',
  'PRIOR KNOWLEDGE': 'text-blue-600',
  'MATH': 'text-purple-700',
  'VAKT': 'text-red-500',
  'OPEN': 'text-pink-500',
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const lesson = await getLesson(id).catch(() => null)
  if (!lesson) return {}
  // Practitioners' own lessons stay out of search results.
  if (lesson.practitionerId) return { title: `${lesson.title} | Word Up`, robots: { index: false, follow: false } }
  const age = lesson.ageGroup ? ` for ${lesson.ageGroup}` : ''
  const first = (lesson.hunks[0]?.text ?? '').replace(/\([^)]*\)/g, '').replace(/\b[A-Z]{2,}\b/g, w => w.toLowerCase()).replace(/\s+/g, ' ').trim()
  const description = `Free letterboard lesson${age}: ${first}`.slice(0, 157).replace(/\s+\S*$/, '') + '…'
  const image = lesson.hunks.find(h => h.imageUrl)?.imageUrl
  return {
    title: `${lesson.title} — Free Letterboard Lesson${age} | Word Up`,
    description,
    alternates: { canonical: `/lessons/${id}` },
    openGraph: { title: lesson.title, description, url: `/lessons/${id}`, ...(image ? { images: [{ url: image }] } : {}) },
  }
}

export default async function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const lesson = await getLesson(id)
  if (!lesson) notFound()

  let userId: string | null = null
  try {
    const session = await auth()
    userId = session.userId
  } catch { /* guest */ }

  const isAdmin = userId === ADMIN_USER_ID

  let isSubscribed: boolean = isAdmin || PAY_WHAT_YOU_CAN
  if (userId && !isSubscribed) {
    try {
      const [usage, practSub] = await Promise.all([
        getUserUsage(userId).catch(() => null),
        getPractitionerSubscription(userId).catch(() => null),
      ])
      isSubscribed = (usage?.isSubscribed ?? false) || (practSub?.isActive ?? false)
    } catch {
      isSubscribed = false
    }
  }

  const qrMap: Record<string, string> = {}
  if (isSubscribed) {
    await Promise.all(
      lesson.hunks.flatMap(h =>
        h.questions.map(async (q, qi) => {
          if (q.type === 'VAKT' && q.youtubeQuery) {
            qrMap[`${h.number}-${qi}`] = await generateQRDataUrl(q.youtubeVideoId, q.youtubeQuery)
          }
        })
      )
    )
  }

  // ── PREVIEW MODE for non-subscribers ──────────────────────────────────────
  if (!isSubscribed) {
    const firstHunk = lesson.hunks[0]
    const lockedCount = lesson.hunks.length - 1

    return (
      <div className="min-h-screen">
        <OmbreRow><nav className="relative z-10 print:hidden flex items-center justify-between px-6 py-4 max-w-4xl mx-auto">
          <div className="flex gap-3">
            <Link href="/lessons" className="bg-gray-100 text-gray-700 border-2 border-[#a08060] px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors">← All Lessons</Link>
          </div>
          <div className="flex gap-3">
            <SuggestEditButton lessonId={id} lessonTitle={lesson.title} variant="button" />
            <a href="/donate" className="bg-[#C9A435] text-[#2a1f17] border-2 border-[#ab8b2d] px-5 py-2 rounded-lg text-sm font-black shadow-md hover:brightness-110 transition">
              💛 Donate
            </a>
          </div>
        </nav></OmbreRow>
        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-0 mt-3"><DonateBanner /></div>

        <TabletConnectionProvider>
        <article className="relative z-10 max-w-4xl mx-auto px-8 py-8 my-4 bg-white/95 backdrop-blur-sm rounded-2xl shadow-lg font-[Arial,sans-serif] text-[14pt] leading-snug">
          <div className="flex justify-center mb-1">
            <img src="/word_up_clean.jpeg" alt="Word Up" className="h-20 object-contain" />
          </div>
          <p className="text-center text-[10pt] text-gray-500 mb-3">{lesson.hashtags?.some(h => /^#?story$/i.test(h)) ? '✨ Story Lesson' : lesson.isAiGenerated === false ? 'Letterboard Lesson' : 'AI Generated Letterboard Lesson'}</p>
          <h1 className="text-2xl font-bold text-center mb-1">{lesson.title}</h1>
          {lesson.author && <p className="text-center text-[9pt] text-gray-500 mb-1">By {lesson.author}</p>}
        <LessonFlipBooks lessonId={id} />
          {lesson.hashtags?.length > 0 && (
            <p className="text-center text-sm text-[#8a7060] mb-4">{lesson.hashtags.join(' ')}</p>
          )}
          {lesson.verified && (
            <div className="flex justify-center mb-6">
              <span className="inline-flex items-center gap-1.5 bg-[#C9A435] border border-[#ab8b2d] text-[#2a1f17] text-xs font-semibold px-3 py-1.5 rounded-full">
                ✓ Verified for Accuracy
              </span>
            </div>
          )}

          {/* Preview banner */}
          <div className="mb-6 bg-[#fbf5e3] border-2 border-[#e8d79f] rounded-xl px-5 py-3 text-center">
            <p className="text-sm font-semibold text-[#5a4a3a]">Preview — Section 1 of {lesson.hunks.length}</p>
            <p className="text-xs text-[#5a4a3a] mt-0.5">Subscribe to unlock all {lesson.hunks.length} sections, print, and use this lesson in a live session.</p>
          </div>

          {/* Hunk 1 — fully visible */}
          {firstHunk && (
            <section className="mb-8">
              {firstHunk.imageUrl && (
                <img src={firstHunk.imageUrl} alt={firstHunk.imageAlt || ''} className="w-full max-h-48 object-contain rounded-xl mb-3 bg-gray-50" />
              )}
              <p className="mb-3 text-gray-900 leading-relaxed">{firstHunk.text}</p>
              <div className="space-y-2 pl-2">
                {firstHunk.questions.map((q, qi) => (
                  <div key={qi} className="flex items-start gap-3">
                    <div className="flex-1">
                      <span className={`font-medium ${QUESTION_COLORS[q.type]}`}>{q.question}</span>
                      {q.answer && <div className="ml-4 text-black font-normal">{q.answer}</div>}
                    </div>
                    <SendToTabletButton questionText={q.question} />
                  </div>
                ))}
              </div>
              {(firstHunk.writingPrompts || firstHunk.writingPrompt) && (
                <WritingPromptTabs writingPrompts={firstHunk.writingPrompts} legacyPrompt={firstHunk.writingPrompt} />
              )}
            </section>
          )}

          {/* Locked hunks */}
          {lockedCount > 0 && (
            <div className="space-y-3 mb-8">
              {lesson.hunks.slice(1).map(h => (
                <div key={h.number} className="flex items-center gap-4 bg-gray-50 border border-gray-200 rounded-xl px-5 py-4">
                  <span className="text-2xl">🔒</span>
                  <div>
                    <p className="text-sm font-semibold text-gray-500">Section {h.number}</p>
                    <p className="text-xs text-gray-400">Subscribe to unlock this section</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Subscribe CTA */}
          <div className="text-center py-6 border-t border-gray-100">
            <p className="text-base font-semibold text-gray-700 mb-1">Unlock all {lesson.hunks.length} sections</p>
            <p className="text-sm text-gray-500 mb-4">Subscribe for $9.99/month to access the full library, print lessons, and run live sessions.</p>
            <a href="/subscribe" className="inline-block bg-[#fdf9f4] text-gray-800 px-8 py-3 rounded-xl text-sm font-bold hover:bg-[#f0ede8] transition-colors">
              Subscribe $9.99/mo
            </a>
          </div>
        </article>
        </TabletConnectionProvider>
      </div>
    )
  }

  // ── FULL VIEW for subscribers ──────────────────────────────────────────────
  return (
    <div className="min-h-screen">
      <OmbreRow><nav className="relative z-10 print:hidden flex items-center justify-between px-6 py-4 max-w-4xl mx-auto">
        <div className="flex gap-3">
          <Link href="/generate" className="bg-[#2a1f17] text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-[#5a4a3a] transition-colors">+ New Lesson</Link>
          <Link href="/lessons" className="bg-gray-100 text-gray-700 border-2 border-[#a08060] px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors">← All Lessons</Link>
        </div>
        <div className="flex gap-3 flex-wrap justify-end">
          <SuggestEditButton lessonId={id} lessonTitle={lesson.title} variant="button" />
          <PrintButton />
          <TranslateButton lessonId={id} />
          {(isAdmin || (userId && lesson.practitionerId === userId)) && !lesson.hunks.some(h => h.brainBreak) && <AddBrainBreaksButton lessonId={id} />}
          <a
            href="mailto:wordups2c@gmail.com"
            className="bg-[#2a1f17] text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-[#5a4a3a] transition-colors"
          >
            Contact
          </a>
          {isAdmin && <MakeBookButton lessonId={id} />}
          {isAdmin && <FactCheckButton lessonId={id} />}
          {isAdmin && <VerifyToggle lessonId={id} initialVerified={lesson.verified ?? false} />}
          {isAdmin && <Link href={`/lessons/${id}/edit`} className="bg-[#fdf9f4] text-gray-800 px-4 py-2 rounded-lg text-sm font-medium hover:bg-[#f0ede8] transition-colors">Edit Lesson</Link>}
          {isAdmin && <EditTypesButton lessonId={id} initialHunks={lesson.hunks} />}
          {isAdmin && <DeleteButton />}
        </div>
      </nav></OmbreRow>
        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-0 mt-3"><DonateBanner /></div>

      <TabletConnectionProvider>
      <article className="relative z-10 max-w-4xl mx-auto px-8 py-8 my-4 bg-white/95 backdrop-blur-sm rounded-2xl shadow-lg font-[Arial,sans-serif] text-[14pt] leading-snug">
        <div className="flex justify-center mb-1">
          <img src="/word_up_clean.jpeg" alt="Word Up" className="h-20 object-contain" />
        </div>
        <p className="print:hidden text-center text-[10pt] text-gray-500">worduplessongenerator.com</p>
        <p className="text-center text-[10pt] text-gray-500 mb-3">{lesson.hashtags?.some(h => /^#?story$/i.test(h)) ? '✨ Story Lesson' : lesson.isAiGenerated === false ? 'Letterboard Lesson' : 'AI Generated Letterboard Lesson'}</p>
        <h1 className="text-2xl font-bold text-center mb-1">{lesson.title}</h1>
        {lesson.author && <p className="text-center text-[9pt] text-gray-500 mb-1">By {lesson.author}</p>}
        <LessonFlipBooks lessonId={id} />
        {isAdmin && userId && <DraftFlipBooks lessonId={id} practitionerId={userId} />}
        <ColoringPageCard lessonId={id} title={lesson.title} initialUrl={lesson.hunks[lesson.hunks.length - 1]?.coloringPage?.imageUrl} canMake={isSubscribed && !!userId} />

        {lesson.hashtags?.length > 0 && (
          <p className="text-center text-sm text-[#8a7060] mb-4">
            {lesson.hashtags.join(' ')}
          </p>
        )}
        {lesson.verified && (
          <div className="flex justify-center mb-6">
            <span className="inline-flex items-center gap-1.5 bg-[#C9A435] border border-[#ab8b2d] text-[#2a1f17] text-xs font-semibold px-3 py-1.5 rounded-full">
              ✓ Verified for Accuracy
            </span>
          </div>
        )}

        {lesson.hunks.map((hunk) => (
          <section key={hunk.number} className="mb-8">
            {hunk.imageUrl && (
              <img
                src={hunk.imageUrl}
                alt={hunk.imageAlt || ''}
                className="w-full max-h-48 object-contain rounded-xl mb-3 bg-gray-50"
              />
            )}
            {hunk.imageUrl && <SendPictureButton url={hunk.imageUrl} caption={hunk.imageAlt} />}
            <p className="mb-3 text-gray-900 leading-relaxed">{hunk.text}</p>
            {hunk.watchVideo && <WatchVideoCard video={hunk.watchVideo} />}
            <div className="space-y-2 pl-2">
              {hunk.questions.map((q, qi) => {
                const qrDataUrl = q.type === 'VAKT' ? qrMap[`${hunk.number}-${qi}`] : undefined
                return (
                  <div key={qi}>
                    <div className="flex items-start gap-3">
                      <div className="flex-1">
                        <span className={`font-medium ${QUESTION_COLORS[q.type]}`}>{q.question}</span>
                        {q.answer && (
                          <div className="ml-4 text-black font-normal">{q.answer}</div>
                        )}
                      </div>
                      {qrDataUrl && (
                        <div className="shrink-0 text-center" style={{maxWidth:96}}>
                          <VaktVideoQR
                            qrDataUrl={qrDataUrl}
                            videoId={q.youtubeVideoId}
                            searchQuery={q.youtubeQuery}
                            description={q.youtubeDescription}
                            duration={q.youtubeDuration}
                            videoTitle={q.youtubeVideoTitle}
                          />
                        </div>
                      )}
                      <SendToTabletButton questionText={q.question} />
                    </div>
                  </div>
                )
              })}
            </div>
            {(hunk.writingPrompts || hunk.writingPrompt) && (
              <WritingPromptTabs writingPrompts={hunk.writingPrompts} legacyPrompt={hunk.writingPrompt} />
            )}
            {hunk.brainBreak && <BrainBreakCard game={hunk.brainBreak} />}
          </section>
        ))}

        <section className="mt-10 pt-6 border-t border-gray-200">
          <h2 className="font-bold text-sm mb-2">References</h2>
          <ol className="list-decimal list-inside text-sm text-gray-700 space-y-1">
            {lesson.citations.map((c, i) => <li key={i} className="[overflow-wrap:anywhere]">{c}</li>)}
          </ol>
        </section>

        <SuggestEditButton lessonId={id} lessonTitle={lesson.title} />

        <footer className="print:hidden mt-8 pt-4 border-t border-gray-200 text-xs text-gray-500 text-center">
          Question Type Key:{' '}
          <span className="text-green-700 font-medium">KNOWN</span> |{' '}
          <span className="text-orange-500 font-medium">SEMI-OPEN</span> |{' '}
          <span className="text-purple-700 font-medium">MATH</span> |{' '}
          <span className="text-blue-600 font-medium">PRIOR KNOWLEDGE</span> |{' '}
          <span className="text-[#8a7060] font-medium">OPEN</span> |{' '}
          <span className="text-red-600 font-medium">VAKT</span>
        </footer>

        <div className="hidden print:block text-center border-t border-gray-300 pt-2 mt-8" style={{fontSize:'8pt', fontFamily:'Arial, sans-serif'}}>
          Key: <span style={{color:'#15803d',fontWeight:'bold'}}>KNOWN</span> | <span style={{color:'#f97316',fontWeight:'bold'}}>SEMI-OPEN</span> | <span style={{color:'#7e22ce',fontWeight:'bold'}}>MATH</span> | <span style={{color:'#2563eb',fontWeight:'bold'}}>PRIOR KNOWLEDGE</span> | <span style={{color:'#db2777',fontWeight:'bold'}}>OPEN</span> | <span style={{color:'#dc2626',fontWeight:'bold'}}>VAKT</span>
        </div>
      </article>
      </TabletConnectionProvider>
    </div>
  )
}
