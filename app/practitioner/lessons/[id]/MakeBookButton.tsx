'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

// Makes a flip book from this lesson: writes the pages, then opens the
// pictures page, which draws them. If "Also make a flip book" was ticked on
// Generate, the button is highlighted so it's made after the lesson is
// checked (so the book uses the checked facts).
export default function MakeBookButton({ lessonId }: { lessonId: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [requested, setRequested] = useState(false)

  useEffect(() => {
    try { setRequested(sessionStorage.getItem(`makebook_${lessonId}`) === '1') } catch {}
  }, [lessonId])

  async function make() {
    setBusy(true); setError('')
    try {
      const res = await fetch('/api/practitioner/books/from-lesson', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lessonId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.id) throw new Error(data.error || 'Could not make the book — please try again.')
      try { sessionStorage.removeItem(`makebook_${lessonId}`) } catch {}
      router.push(`/practitioner/books/${data.id}/pictures?auto=1`)
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <span className="inline-flex flex-col items-start">
      <button type="button" onClick={make} disabled={busy}
        className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-60 ${requested ? 'bg-amber-400 text-gray-900 animate-pulse hover:bg-amber-500' : 'bg-purple-100 text-purple-800 border-2 border-purple-400 hover:bg-purple-200'}`}>
        {busy ? '📖 Writing the book…' : requested ? '📖 Make the flip book now' : '📖 Make a flip book'}
      </button>
      {requested && !busy && <span className="text-[11px] text-amber-700 mt-1">Check the lesson first, then tap — the book uses this lesson&apos;s facts.</span>}
      {error && <span className="text-xs text-red-600 mt-1 max-w-[220px]">{error}</span>}
    </span>
  )
}
