import { auth } from '@clerk/nextjs/server'
import { publicLessonIds } from '@/lib/newPublicLessons'
import { ombre } from '@/lib/brandOmbre'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { getStudents, getSessions, getPractitionerSubscription } from '@/lib/practitionerStore'
import { getSupabase } from '@/lib/supabase'
import { generateQRDataUrlFromUrl } from '@/lib/qrcode'
import Link from 'next/link'
import AccessCodeManager from './AccessCodeManager'
import AddToHomeScreen from '../AddToHomeScreen'
import SuggestEditButton from '@/app/lessons/[id]/SuggestEditButton'
import InvoiceLookup from './InvoiceLookup'
import GettingStarted from './GettingStarted'
import CopyLinkButton from '@/app/components/CopyLinkButton'
import { getBooks } from '@/lib/bookStore'
import { getBookMaker, lessonsWithoutBooks, familyBooksThisMonth, familyCapFor, nhMonth } from '@/lib/bookMakerSetting'
import { nhDay } from '@/lib/siteEvents'
import BookMakerNotice from './BookMakerNotice'
import BookCapNotice from './BookCapNotice'
import { listConversations } from '@/lib/conversationStore'

export const dynamic = 'force-dynamic'

export default async function PractitionerDashboard() {
  const { userId } = await auth()
  if (!userId) redirect('/practitioner/get-started')
  const isAdmin = userId === 'user_3CDvdqpvQ2gtVYzPEzJZuleRX9p'

  const subscription = await getPractitionerSubscription(userId)
  if (!subscription?.isActive) redirect('/practitioner/subscribe')

  // Forms families have submitted that still need the practitioner's review.
  const { count: toReviewCount } = await getSupabase()
    .from('intake_requests')
    .select('id', { count: 'exact', head: true })
    .eq('practitioner_id', userId)
    .eq('status', 'submitted')
  const toReview = toReviewCount ?? 0

  // Flip books made from lessons that are drawn and waiting to be shared.
  const myBooks = await getBooks(userId)
  const readyBooks = myBooks.filter(b => b.lessonId && b.visibility === 'private' && b.pages.length > 0 && b.pages.every(p => p.imageUrl) && b.pages.some(p => p.scene))
  // Books for public-library lessons get their own notice: they need approval before families see them.
  const publicIds = await publicLessonIds(readyBooks.map(b => b.lessonId!))
  const publicToApprove = readyBooks.filter(b => publicIds.has(b.lessonId!)).length
  const booksToReview = readyBooks.length - publicToApprove
  // Paused flip-book maker: ask again once its date comes.
  const bookMaker = isAdmin ? await getBookMaker() : null
  const askBookMaker = !!(bookMaker?.paused && bookMaker.askAfter && nhDay() >= bookMaker.askAfter)
  const booksRemaining = askBookMaker ? await lessonsWithoutBooks(userId!) : 0
  // Families' lesson pictures hit this month's cap: ask whether to raise it.
  const capHit = !!(bookMaker && bookMaker.capNotified === nhMonth() && bookMaker.capDismissed !== nhMonth())
  const capBooks = capHit ? (await familyBooksThisMonth(userId!)).books : 0
  // Tablet to Tablet conversations from the last 2 weeks not yet saved to a speller.
  const unsavedConversations = (await listConversations(userId!).catch(() => [])).filter(c => !c.sessionId && c.count > 0 && Date.now() - c.updatedAt < 14 * 864e5).length

  const [students, sessions, { data: rawUnpaid }] = await Promise.all([
    getStudents(userId),
    getSessions(userId),
    getSupabase()
      .from('invoices')
      .select('id, invoice_number, student_id, amount, amount_paid, extra_items')
      .eq('practitioner_id', userId)
      .eq('is_paid', false)
      .order('invoice_number', { ascending: false }),
  ])

  const studentNameMap = Object.fromEntries(students.map(s => [s.id, s.name]))

  const outstandingInvoices = (rawUnpaid ?? [])
    .map(inv => {
      const base = parseFloat(String(inv.amount)) || 0
      const paid = parseFloat(String(inv.amount_paid)) || 0
      const extras = ((inv.extra_items ?? []) as Array<{ amount: number }>).reduce((s, e) => s + (e.amount || 0), 0)
      return {
        id: inv.id as string,
        invoiceNumber: inv.invoice_number as number,
        studentName: (studentNameMap[inv.student_id as string] ?? 'Unknown'),
        total: base + extras,
        balanceDue: Math.max(0, base + extras - paid),
      }
    })
    .filter(inv => inv.balanceDue > 0)

  const recentSessions = sessions.slice(0, 5)

  const hdrs = await headers()
  const shareBaseUrl = `${hdrs.get('x-forwarded-proto') ?? 'https'}://${hdrs.get('host') ?? 'wordups2c.com'}`
  // The public library's front page: lessons, the lesson generator, Type to
  // Talk, the games and at-home activities are all one tap from there.
  const typeToTalkShareUrl = `${shareBaseUrl}/lessons`
  const typeToTalkQrDataUrl = await generateQRDataUrlFromUrl(typeToTalkShareUrl).catch(() => null)

  return (
    <main className="min-h-screen px-6 py-8 max-w-5xl mx-auto">
      {askBookMaker && booksRemaining > 0 && <BookMakerNotice remaining={booksRemaining} />}
      {capHit && bookMaker && <BookCapNotice cap={familyCapFor(bookMaker)} books={capBooks} />}
      <div className="flex flex-col gap-3 mb-8">
        <div className="flex items-center gap-4">
          <img src="/word_up_clean.jpeg" alt="Word Up" style={{ width: 100 }} />
          <h1 className="text-2xl font-bold text-gray-900">Practitioner Dashboard</h1>
        </div>
        {/* Buttons flow in the website's colors, espresso → gold (lib/brandOmbre.ts). */}
        {(() => {
          const links: { href: string; label: React.ReactNode }[] = [
            { href: '/practitioner/generate', label: 'Lesson Generator' },
            { href: '/practitioner/library', label: 'Lesson Library' },
            { href: '/lessons', label: 'Public Library' },
            { href: '/practitioner/submit', label: 'Upload Lesson' },
            { href: '/practitioner/calendar', label: '📅 Calendar' },
            { href: '/practitioner/open-session', label: '+ Open Session' },
            { href: '/practitioner/no-lesson-session', label: 'No Lesson Session' },
            { href: '/practitioner/upload-videos', label: '🎬 Upload session videos' },
            { href: '/type-to-talk/conversation', label: 'Tablet to Tablet' },
            { href: '/practitioner/conversations', label: <>💬 Conversations{unsavedConversations > 0 && <span className="bg-red-600 text-white rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none">{unsavedConversations} not saved</span>}</> },
            { href: '/practitioner/books', label: <>📖 My Flip Books{booksToReview > 0 && <span className="bg-red-600 text-white rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none">{booksToReview} to review</span>}{publicToApprove > 0 && <span className="bg-red-600 text-white rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none">{publicToApprove} public {publicToApprove === 1 ? 'book' : 'books'} to approve</span>}</> },
            { href: '/ocular-motor-games', label: '👀 Ocular Motor Games' },
            { href: '/motor-planning', label: '🖐️ Motor Planning Exercises' },
            { href: '/at-home', label: '🏠 At-Home Activities' },
            { href: '/calm', label: '🌿 Calm Corner' },
            { href: '/practitioner/tools-assessments', label: 'Tools & Assessments' },
            { href: '/practitioner/finances', label: 'Finances' },
            { href: '/practitioner/settings', label: 'Business Settings' },
            ...(isAdmin ? [{ href: '/practitioner/testimonials', label: '✦ Testimonials' }] : []),
            ...(isAdmin ? [{ href: '/practitioner/traffic', label: '📈 Traffic' }] : []),
          ]
          const n = links.length + 2 // + Suggest an Edit and Add to Home Screen
          return (
            <div className="flex flex-wrap gap-2">
              {links.map((l, i) => (
                <Link key={l.href} href={l.href} style={ombre(i, n)}
                  className="inline-flex items-center gap-1.5 border-2 px-4 py-2 rounded-lg text-sm font-semibold hover:brightness-110 transition">
                  {l.label}
                </Link>
              ))}
              <SuggestEditButton lessonId="" lessonTitle="(General Feedback)" variant="button" buttonStyle={ombre(links.length, n)} />
              <AddToHomeScreen variant="button" buttonStyle={ombre(links.length + 1, n)} />
            </div>
          )
        })()}
      </div>

      {/* Share Type to Talk */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 mb-8 flex items-center gap-4 flex-wrap">
        {typeToTalkQrDataUrl && (
          <a href={typeToTalkShareUrl} className="shrink-0" title="Open the public library">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={typeToTalkQrDataUrl} alt="QR code linking to the free Word Up library — tap to open, or scan with a camera" width={80} height={80} className="bg-white rounded-lg border border-gray-100 hover:border-[#C9A435] transition-colors" />
          </a>
        )}
        <div className="flex-1 min-w-[220px]">
          <p className="text-sm font-semibold text-gray-700">Share the Word Up library with a family</p>
          <p className="text-xs text-gray-400 mt-0.5">Free, no account needed. Opens the public lesson library, with the lesson generator, Type to Talk, the games and at-home activities one tap away.</p>
        </div>
        <div className="flex items-center gap-2">
          <CopyLinkButton url={typeToTalkShareUrl} />
          {typeToTalkQrDataUrl && (
            <a
              href={typeToTalkQrDataUrl}
              download="word-up-library-qr.png"
              className="bg-[#fdf9f4] text-[#2a1f17] border-[#a08060] hover:bg-[#f0ede8] border-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap"
            >
              Save QR Code
            </a>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 mb-8">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 text-center">
          <p className="text-3xl font-bold text-[#2a1f17]">{students.length}</p>
          <p className="text-sm text-gray-500 mt-1">Students</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 text-center">
          <p className="text-3xl font-bold text-[#8a7060]">{sessions.length}</p>
          <p className="text-sm text-gray-500 mt-1">Total Sessions</p>
        </div>
      </div>

      {students.length === 0 && <GettingStarted />}
      <InvoiceLookup outstandingInvoices={outstandingInvoices} />

      <div className="mb-6">
        <AccessCodeManager />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Caseload */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-900">My Students</h2>
            <div className="flex items-center gap-3">
              {/* Stands out when a family has submitted a form that needs review */}
              {toReview > 0 ? (
                <Link href="/practitioner/inquiries" className="inline-flex items-center gap-1 bg-[#C9A435] text-[#2a1f17] border-[#ab8b2d] hover:bg-[#d4b14a] border-2 px-2.5 py-1 rounded-lg text-xs font-bold animate-pulse">
                  ⭐ Pending Intakes &amp; Updates
                  <span className="bg-red-600 text-white rounded-full px-1.5 py-0.5 text-[10px] leading-none">{toReview} to review</span>
                </Link>
              ) : (
                <Link href="/practitioner/inquiries" className="text-xs text-gray-500 hover:underline">
                  Pending Intakes &amp; Updates
                </Link>
              )}
              <Link href="/practitioner/inquiries/new" className="bg-[#fdf9f4] text-[#2a1f17] border-[#a08060] hover:bg-[#f0ede8] border-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors">
                + New Intake
              </Link>
              <Link href="/practitioner/students/new" className="bg-[#2a1f17] text-[#fdf9f4] hover:bg-[#5a4a3a] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors">
                + Add Student
              </Link>
            </div>
          </div>
          {students.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-6">No students yet. Add your first student to get started.</p>
          ) : (
            <ul className="space-y-2">
              {students.map(s => (
                <li key={s.id}>
                  <Link href={`/practitioner/students/${s.id}`} className="flex items-center justify-between p-4 rounded-xl hover:bg-gray-50 transition-colors group">
                    <div>
                      <p className="font-medium text-gray-900 group-hover:text-[#8a7060]">{s.name}</p>
                      <p className="text-xs text-gray-400">{s.ageGroup}</p>
                    </div>
                    <span className="flex items-center justify-center w-9 h-9 rounded-full bg-[#a08060] text-[#fdf9f4] text-lg font-bold shrink-0">›</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recent Sessions */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Recent Sessions</h2>
          {recentSessions.length === 0 ? (
            <p className="text-sm text-gray-400 text-center py-6">No sessions yet. Start a session from a student&apos;s profile.</p>
          ) : (
            <ul className="space-y-2">
              {recentSessions.map(s => (
                <li key={s.id}>
                  <Link href={`/practitioner/transcript/${s.id}`} className="flex items-center justify-between p-3 rounded-lg hover:bg-gray-50 transition-colors group">
                    <div>
                      <p className="font-medium text-gray-900 text-sm group-hover:text-[#8a7060]">{s.lessonTitle}</p>
                      <p className="text-xs text-gray-400">{new Date(s.sessionDate + 'T00:00:00').toLocaleDateString()}</p>
                    </div>
                    <span className="text-xs text-[#8a7060] font-semibold group-hover:underline">View</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </main>
  )
}
