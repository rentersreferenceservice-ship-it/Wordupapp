'use client'

import { useEffect, useState } from 'react'

type Msg = { name: string; text: string; at: number }

// Saves a Tablet to Tablet conversation to a speller's record (a session in
// their history, with the whole conversation in the transcript). Shown only
// to a signed-in practitioner. A speller whose name matches someone in the
// chat is picked automatically.
export default function SaveToRecord({ messages, drafts = [], code, cloud }: { messages: Msg[]; drafts?: Msg[]; code?: string; cloud?: { savedTo: string | null; ok: boolean } | null }) {
  const [students, setStudents] = useState<{ id: string; name: string }[] | null>(null)
  const [open, setOpen] = useState(false)
  const [studentId, setStudentId] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ sessionId: string; studentName: string } | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/practitioner/conversation-save').then(r => r.json()).then(d => { if (d.signedIn) setStudents(d.students ?? []) }).catch(() => {})
  }, [])
  if (!students) return null

  function openPicker() {
    setError(''); setResult(null)
    const names = [...new Set([...messages, ...drafts].map(m => m.name.trim().toLowerCase()))]
    const match = students!.find(s => names.some(n => n && s.name.toLowerCase().split(/\s+/)[0] === n.split(/\s+/)[0]))
    setStudentId(match?.id ?? '')
    setOpen(true)
  }

  async function save() {
    if (!studentId) { setError('Choose the speller first.'); return }
    setBusy(true); setError('')
    try {
      const res = await fetch('/api/practitioner/conversation-save', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentId, messages, drafts, code, sessionDate: new Date(messages[0]?.at ?? drafts[0]?.at ?? Date.now()).toLocaleDateString('en-CA') }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || !d.sessionId) throw new Error(d.error || 'Could not save — please try again.')
      setResult({ sessionId: d.sessionId, studentName: d.studentName })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const savedTo = result?.studentName ?? cloud?.savedTo ?? null
  return (
    <>
      {/* Signed in: the conversation saves itself to Word Up; this says where it stands. */}
      {cloud && (messages.length > 0 || drafts.length > 0) && (
        <span className={`text-xs px-2 py-1 rounded-lg ${savedTo ? 'bg-green-50 text-green-800' : 'bg-[#fbf5e3] text-[#5a4a3a] border border-[#e8d79f]'}`}>
          {savedTo ? `✓ Saved to ${savedTo}'s record` : cloud.ok ? '☁ Kept in Word Up · not saved to a speller yet' : '⚠ Not kept yet — check the internet'}
        </span>
      )}
      <button type="button" onClick={openPicker} disabled={messages.length === 0 && drafts.length === 0}
        className="text-sm bg-[#2a1f17] text-[#fdf9f4] border-2 border-[#2a1f17] px-3 py-1.5 rounded-lg hover:bg-[#5a4a3a] disabled:opacity-50">
        💾 Save to a speller&apos;s record
      </button>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={() => !busy && setOpen(false)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-5 space-y-3" onClick={e => e.stopPropagation()}>
            {result ? (
              <>
                <p className="text-lg font-bold text-[#2a1f17]">✓ Saved to {result.studentName}&apos;s record</p>
                <p className="text-sm text-gray-600">It&apos;s in their session history as &ldquo;Tablet to Tablet conversation&rdquo;, with the whole conversation in the transcript.</p>
                <div className="flex gap-2">
                  <a href={`/practitioner/transcript/${result.sessionId}`} className="bg-[#2a1f17] text-[#fdf9f4] px-4 py-2 rounded-lg text-sm font-semibold">Open the transcript</a>
                  <button type="button" onClick={() => setOpen(false)} className="border-2 border-[#a08060] text-[#2a1f17] px-4 py-2 rounded-lg text-sm font-semibold">Close</button>
                </div>
              </>
            ) : (
              <>
                <p className="text-lg font-bold text-[#2a1f17]">💾 Save to a speller&apos;s record</p>
                <p className="text-sm text-gray-600">{messages.length} message{messages.length === 1 ? '' : 's'}{drafts.length ? ` plus ${drafts.length} unsent` : ''} will be saved as a session in the speller&apos;s history.</p>
                <select value={studentId} onChange={e => setStudentId(e.target.value)} className="w-full border border-gray-300 rounded-lg px-3 py-2.5 bg-white">
                  <option value="">— Choose the speller —</option>
                  {students.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
                {error && <p className="text-sm text-red-600">{error}</p>}
                <div className="flex gap-2 justify-end">
                  <button type="button" onClick={() => setOpen(false)} disabled={busy} className="border-2 border-[#a08060] text-[#2a1f17] px-4 py-2 rounded-lg text-sm font-semibold">Cancel</button>
                  <button type="button" onClick={save} disabled={busy || !studentId} className="bg-[#2a1f17] text-[#fdf9f4] px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-50">{busy ? 'Saving…' : 'Save'}</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}
