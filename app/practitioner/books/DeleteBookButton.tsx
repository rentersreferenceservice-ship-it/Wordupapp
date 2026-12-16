'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

// Deletes a book (e.g. one whose pictures can't be drawn). A lesson's book
// isn't made again by the hourly book maker.
export default function DeleteBookButton({ bookId, title, afterDelete, className }: { bookId: string; title: string; afterDelete?: string; className?: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  async function del() {
    if (!confirm(`Delete the book "${title}"? This can't be undone, and it won't be made again.`)) return
    setBusy(true)
    const res = await fetch(`/api/practitioner/books/${bookId}`, { method: 'DELETE' }).catch(() => null)
    setBusy(false)
    if (!res?.ok) { alert('Could not delete the book. Please try again.'); return }
    if (afterDelete) router.push(afterDelete)
    else router.refresh()
  }
  return (
    <button type="button" onClick={del} disabled={busy} className={className ?? 'text-[11px] text-red-700 underline disabled:opacity-50'}>
      {busy ? 'Deleting…' : '🗑 Delete book'}
    </button>
  )
}
