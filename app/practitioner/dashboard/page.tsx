import { auth } from '@clerk/nextjs/server'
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
  const booksToReview = myBooks.filter(b => b.lessonId && b.visibility === 'private' && b.pages.length > 0 && b.pages.every(p => p.imageUrl) && b.pages.some(p => p.scene)).length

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
      <div className="flex flex-col gap-3 mb-8">
        <div className="flex items-center gap-4">
          <img src="/word_up_clean.jpeg" alt="Word Up" style={{ width: 100 }} />
          <h1 className="text-2xl font-bold text-gray-900">Practitioner Dashboard</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/practitioner/generate" className="bg-gray-100 text-gray-700 border-2 border-blue-600 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors">
            Lesson Generator
          </Link>
          <Link href="/practitioner/library" className="bg-gray-100 text-gray-700 border-2 border-blue-600 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors">
            Lesson Library
          </Link>
          <Link href="/lessons" className="bg-gray-100 text-gray-700 border-2 border-blue-600 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors">
            Public Library
          </Link>
          <Link href="/practitioner/submit" className="bg-gray-100 text-gray-700 border-2 border-blue-600 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors border-2 border-blue-600">
            Upload Lesson
          </Link>
          <Link href="/practitioner/calendar" className="bg-gray-100 text-gray-700 border-2 border-blue-600 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors flex items-center gap-1.5">
            📅 Calendar
          </Link>
          <Link href="/practitioner/open-session" className="bg-green-600 text-white border-2 border-green-600 px-4 py-2 rounded-lg text-sm font-medium hover:bg-green-700 transition-colors">
            + Open Session
          </Link>
          <Link href="/practitioner/no-lesson-session" className="bg-gray-100 text-gray-700 border-2 border-blue-600 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors">
            No Lesson Session
          </Link>
          <Link href="/practitioner/type-to-talk-session" className="bg-purple-600 text-white border-2 border-purple-600 px-4 py-2 rounded-lg text-sm font-medium hover:bg-purple-700 transition-colors">
            Type to Talk Session
          </Link>
          <Link href="/type-to-talk/conversation" className="bg-purple-600 text-white border-2 border-purple-600 px-4 py-2 rounded-lg text-sm font-medium hover:bg-purple-700 transition-colors">
            Tablet to Tablet
          </Link>
          <Link href="/practitioner/books" className="inline-flex items-center gap-1.5 bg-amber-100 text-amber-900 border-2 border-amber-400 px-4 py-2 rounded-lg text-sm font-medium hover:bg-amber-200 transition-colors">
            📖 My Flip Books
            {booksToReview > 0 && <span className="bg-red-600 text-white rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none">{booksToReview} to review</span>}
          </Link>
          <Link href="/ocular-motor-games" className="bg-purple-100 text-purple-800 border-2 border-purple-400 px-4 py-2 rounded-lg text-sm font-medium hover:bg-purple-200 transition-colors">
            👀 Ocular Motor Games
          </Link>
          <Link href="/motor-planning" className="bg-orange-100 text-orange-800 border-2 border-orange-400 px-4 py-2 rounded-lg text-sm font-medium hover:bg-orange-200 transition-colors">
            🖐️ Motor Planning Exercises
          </Link>
          <Link href="/at-home" className="bg-green-100 text-green-800 border-2 border-green-400 px-4 py-2 rounded-lg text-sm font-medium hover:bg-green-200 transition-colors">
            🏠 At-Home Activities
          </Link>
          <Link href="/practitioner/tools-assessments" className="bg-gray-100 text-gray-700 border-2 border-blue-600 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors">
            Tools &amp; Assessments
          </Link>
          <Link href="/practitioner/finances" className="bg-gray-100 text-gray-700 border-2 border-blue-600 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors">
            Finances
          </Link>
          <Link href="/practitioner/settings" className="bg-yellow-200 border-2 border-blue-600 text-gray-800 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-yellow-300 transition-colors">
            Business Settings
          </Link>
          <SuggestEditButton lessonId="" lessonTitle="(General Feedback)" variant="button" />
          <AddToHomeScreen variant="button" />
          {isAdmin && (
            <Link href="/practitioner/testimonials" className="bg-amber-100 border-2 border-amber-400 text-amber-800 px-4 py-2 rounded-lg text-sm font-semibold hover:bg-amber-200 transition-colors">
              ✦ Testimonials
            </Link>
          )}
        </div>
      </div>

      {/* Share Type to Talk */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 mb-8 flex items-center gap-4 flex-wrap">
        {typeToTalkQrDataUrl && (
          <a href={typeToTalkShareUrl} className="shrink-0" title="Open the public library">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={typeToTalkQrDataUrl} alt="QR code linking to the free Word Up library — tap to open, or scan with a camera" width={80} height={80} className="bg-white rounded-lg border border-gray-100 hover:border-purple-400 transition-colors" />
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
              className="bg-gray-100 text-gray-700 border-2 border-purple-600 px-4 py-2 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors whitespace-nowrap"
            >
              Save QR Code
            </a>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 mb-8">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 text-center">
          <p className="text-3xl font-bold text-blue-600">{students.length}</p>
          <p className="text-sm text-gray-500 mt-1">Students</p>
        </div>
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 text-center">
          <p className="text-3xl font-bold text-green-600">{sessions.length}</p>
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
              <Link href="/practitioner/books" className="text-xs text-gray-500 hover:underline">
                My Books
              </Link>
              {/* Stands out when a family has submitted a form that needs review */}
              {toReview > 0 ? (
                <Link href="/practitioner/inquiries" className="inline-flex items-center gap-1 bg-amber-100 text-amber-900 border-2 border-amber-400 px-2.5 py-1 rounded-lg text-xs font-bold hover:bg-amber-200 animate-pulse">
                  ⭐ Pending Intakes &amp; Updates
                  <span className="bg-red-600 text-white rounded-full px-1.5 py-0.5 text-[10px] leading-none">{toReview} to review</span>
                </Link>
              ) : (
                <Link href="/practitioner/inquiries" className="text-xs text-gray-500 hover:underline">
                  Pending Intakes &amp; Updates
                </Link>
              )}
              <Link href="/practitioner/inquiries/new" className="bg-white text-blue-700 border-2 border-blue-600 px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-blue-50 transition-colors">
                + New Intake
              </Link>
              <Link href="/practitioner/students/new" className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-xs font-medium hover:bg-blue-700 transition-colors">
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
                      <p className="font-medium text-gray-900 group-hover:text-blue-600">{s.name}</p>
                      <p className="text-xs text-gray-400">{s.ageGroup}</p>
                    </div>
                    <span className="flex items-center justify-center w-9 h-9 rounded-full bg-blue-600 text-white text-lg font-bold shrink-0">›</span>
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
                      <p className="font-medium text-gray-900 text-sm group-hover:text-blue-600">{s.lessonTitle}</p>
                      <p className="text-xs text-gray-400">{new Date(s.sessionDate + 'T00:00:00').toLocaleDateString()}</p>
                    </div>
                    <span className="text-xs text-blue-600 group-hover:underline">View</span>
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
