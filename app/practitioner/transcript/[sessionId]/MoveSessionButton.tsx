'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

// "Wrong speller?" — moves this session (and its invoice) to the right speller.
export default function MoveSessionButton({ sessionId, currentStudentId, students }: {
  sessionId: string; currentStudentId: string; students: { id: string; name: string }[]
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [to, setTo] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const others = students.filter(s => s.id !== currentStudentId)

  async function move() {
    const name = others.find(s => s.id === to)?.name
    if (!to || !confirm(`Move this session to ${name}'s file? Its invoice (if any) moves too.`)) return
    setBusy(true); setError('')
    const res = await fetch(`/api/practitioner/sessions/${sessionId}/move`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId: to }),
    })
    const d = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) { setError(d.error || 'Could not move the session.'); return }
    setOpen(false)
    router.refresh()
  }

  if (!open) {
    return <button type="button" onClick={() => setOpen(true)} className="print:hidden text-xs text-[#8a7060] underline">Wrong speller? Move this session</button>
  }
  return (
    <div className="print:hidden flex items-center gap-2 flex-wrap text-sm">
      <select value={to} onChange={e => setTo(e.target.value)} disabled={busy} className="border border-gray-300 rounded-lg px-2 py-1.5 bg-white">
        <option value="">— Move to which speller? —</option>
        {others.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <button type="button" onClick={move} disabled={busy || !to} className="bg-[#2a1f17] text-[#fdf9f4] px-3 py-1.5 rounded-lg font-semibold disabled:opacity-50">{busy ? 'Moving…' : 'Move'}</button>
      <button type="button" onClick={() => setOpen(false)} disabled={busy} className="text-[#8a7060] underline text-xs">Cancel</button>
      {error && <span className="text-red-600 text-xs">{error}</span>}
    </div>
  )
}
