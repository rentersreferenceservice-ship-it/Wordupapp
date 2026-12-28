import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { listConversations } from '@/lib/conversationStore'

export const dynamic = 'force-dynamic'

const when = (ms: number) => new Date(ms).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })

// Every Tablet to Tablet conversation you were signed in for, newest first.
export default async function ConversationsPage() {
  const { userId } = await auth()
  if (!userId) redirect('/practitioner/dashboard')
  const list = await listConversations(userId).catch(() => [])
  return (
    <main className="relative z-10 min-h-screen px-4 sm:px-6 py-8 max-w-3xl mx-auto">
      <Link href="/practitioner/dashboard" className="text-sm text-[#8a7060] hover:underline mb-1 block">← Dashboard</Link>
      <h1 className="text-2xl font-bold text-gray-900">💬 Tablet to Tablet conversations</h1>
      <p className="text-sm text-gray-500 mb-5">Saved automatically whenever you&apos;re signed in on one of the tablets. Open one to read it or save it to a speller&apos;s record.</p>
      <Link href="/type-to-talk/conversation" className="inline-block mb-5 bg-[#2a1f17] text-[#fdf9f4] px-4 py-2 rounded-lg text-sm font-semibold">+ Start a new conversation</Link>
      {list.length === 0 ? <p className="text-sm text-gray-400">No conversations yet.</p> : (
        <ul className="space-y-3">
          {list.map(c => (
            <li key={c.code}>
              <Link href={`/practitioner/conversations/${c.code}`} className="block bg-white rounded-2xl border border-gray-100 shadow-sm p-4 hover:border-[#a08060]">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <p className="font-semibold text-gray-900">{when(c.startedAt)}</p>
                  {c.studentName
                    ? <span className="text-xs bg-green-50 text-green-800 px-2 py-1 rounded-lg">✓ Saved to {c.studentName}</span>
                    : <span className="text-xs bg-red-50 text-red-700 px-2 py-1 rounded-lg font-semibold">Not saved to a speller yet</span>}
                </div>
                <p className="text-sm text-gray-600 mt-1">{c.names.join(' & ') || '—'} · {c.count} message{c.count === 1 ? '' : 's'}</p>
                {c.preview && <p className="text-sm text-gray-400 mt-1 truncate">&ldquo;{c.preview}&rdquo;</p>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
