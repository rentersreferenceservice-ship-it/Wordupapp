import { auth } from '@clerk/nextjs/server'
import { notFound, redirect } from 'next/navigation'
import Link from 'next/link'
import { getConversation } from '@/lib/conversationStore'
import SaveToRecord from '@/app/type-to-talk/conversation/[code]/SaveToRecord'

export const dynamic = 'force-dynamic'

const time = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' })
const day = (ms: number) => new Date(ms).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' })

// One saved Tablet to Tablet conversation: read it, save it to a speller, or pick it back up.
export default async function ConversationPage({ params }: { params: Promise<{ code: string }> }) {
  const { userId } = await auth()
  if (!userId) redirect('/practitioner/dashboard')
  const { code } = await params
  const c = await getConversation(userId, code)
  if (!c) notFound()
  const messages = c.messages.map(m => ({ name: m.name, text: m.text, at: m.at }))
  const drafts = (c.drafts ?? []).map(m => ({ name: m.name, text: m.text, at: m.at }))
  return (
    <main className="relative z-10 min-h-screen px-4 sm:px-6 py-8 max-w-3xl mx-auto">
      <Link href="/practitioner/conversations" className="text-sm text-[#8a7060] hover:underline mb-1 block">← All conversations</Link>
      <h1 className="text-2xl font-bold text-gray-900">💬 {day(c.startedAt)}</h1>
      <div className="flex items-center gap-2 flex-wrap my-4">
        <SaveToRecord messages={messages} drafts={drafts} code={c.code} cloud={{ savedTo: c.studentName ?? null, ok: true }} />
        <Link href={`/type-to-talk/conversation/${c.code}`} className="text-sm border-2 border-[#a08060] text-[#5a4a3a] px-3 py-1.5 rounded-lg">Continue this conversation</Link>
        {c.sessionId && <Link href={`/practitioner/transcript/${c.sessionId}`} className="text-sm border-2 border-[#a08060] text-[#5a4a3a] px-3 py-1.5 rounded-lg">Open the transcript</Link>}
      </div>
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-3">
        {messages.map((m, i) => (
          <div key={i}>
            <p className="text-xs text-gray-500"><b className="text-[#5a4a3a]">{m.name || 'Speller'}</b> · {time(m.at)}</p>
            <p className="text-gray-900 whitespace-pre-wrap">{m.text}</p>
          </div>
        ))}
        {drafts.map((m, i) => (
          <div key={`d${i}`} className="border-2 border-dashed border-gray-300 rounded-xl p-2">
            <p className="text-xs text-gray-500"><b className="text-[#5a4a3a]">{m.name || 'Speller'}</b> · typed, not sent</p>
            <p className="text-gray-900 whitespace-pre-wrap">{m.text}</p>
          </div>
        ))}
      </div>
    </main>
  )
}
