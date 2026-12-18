'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

// Shown once the paused flip-book maker is due to ask again.
export default function BookMakerNotice({ remaining }: { remaining: number }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  async function act(action: 'resume' | 'later') {
    setBusy(true)
    await fetch('/api/practitioner/book-maker', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) }).catch(() => null)
    router.refresh()
  }
  return (
    <div className="mb-6 p-4 rounded-2xl border-2 border-[#e8d79f] bg-[#fbf5e3]">
      <p className="font-bold text-[#5a4a3a]">📖 The flip book maker is paused</p>
      <p className="text-sm text-[#5a4a3a] mt-1">{remaining} lessons still don&apos;t have a flip book. Finishing them costs about 70¢ each (about ${Math.round(remaining * 0.7)}), one book an hour. Want to finish them?</p>
      <div className="flex gap-2 flex-wrap mt-3">
        <button type="button" disabled={busy} onClick={() => act('resume')} className="bg-[#2a1f17] text-[#fdf9f4] px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-50">Yes, finish them</button>
        <button type="button" disabled={busy} onClick={() => act('later')} className="bg-white text-[#5a4a3a] border-2 border-[#a08060] px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-50">Ask me again in a month</button>
      </div>
    </div>
  )
}
