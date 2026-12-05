'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

// Runs the flip-book maker once, right now (it also runs on its own every
// hour). Makes — or finishes — one book; takes a few minutes.
export default function MakeNextBookButton() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  async function run() {
    setBusy(true); setMsg('')
    try {
      const res = await fetch('/api/practitioner/books/make-next', { method: 'POST' })
      const r = await res.json().catch(() => ({}))
      if (r.done) setMsg('Every lesson has a flip book now.')
      else if (r.created) setMsg(`✓ Made “${r.lesson}” — ${r.drawn} pictures drawn${r.left ? `, ${r.left} still to draw (it finishes on the next run)` : ''}.`)
      else if (r.finished) setMsg(`✓ Finished drawing a book — ${r.drawn} more pictures.`)
      else setMsg(r.error ? `Couldn't make a book: ${r.error}` : 'Nothing to do right now.')
      router.refresh()
    } catch {
      setMsg('The request timed out — the book may still be finishing. Refresh in a minute.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mb-6 flex items-center gap-3 flex-wrap">
      <button type="button" onClick={run} disabled={busy}
        className="bg-[#C9A435] text-[#2a1f17] border-2 border-[#ab8b2d] px-4 py-2 rounded-lg text-sm font-semibold hover:bg-[#d4b14a] disabled:opacity-60">
        {busy ? '📖 Making the next book… (a few minutes — keep this page open)' : '📖 Make the next book now'}
      </button>
      <span className="text-xs text-[#8a7060]">New books are also made automatically, about one an hour.</span>
      {msg && <p className="w-full text-sm text-[#2a1f17]">{msg}</p>}
    </div>
  )
}
