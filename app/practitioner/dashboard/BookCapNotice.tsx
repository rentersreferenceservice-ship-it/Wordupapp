'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

// Shown when families' lessons reach this month's cap for drawn pictures.
export default function BookCapNotice({ cap, books }: { cap: number; books: number }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  async function act(body: object) {
    setBusy(true)
    await fetch('/api/practitioner/book-maker', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
    router.refresh()
  }
  const btn = 'px-4 py-2 rounded-lg text-sm font-semibold disabled:opacity-50'
  return (
    <div className="mb-6 p-4 rounded-2xl border-2 border-[#e8d79f] bg-[#fbf5e3]">
      <p className="font-bold text-[#5a4a3a]">🎨 Families&apos; lesson pictures reached this month&apos;s ${cap} cap</p>
      <p className="text-sm text-[#5a4a3a] mt-1">
        {books} family lessons got drawn pictures and a flip book this month (about 40¢ each). Until the 1st, new family lessons keep the free photos.
        Your own lessons still get drawn pictures. Raise the cap for this month?
      </p>
      <div className="flex gap-2 flex-wrap mt-3">
        <button type="button" disabled={busy} onClick={() => act({ action: 'raise-cap', dollars: 10 })} className={`${btn} bg-[#2a1f17] text-[#fdf9f4]`}>Add $10</button>
        <button type="button" disabled={busy} onClick={() => act({ action: 'raise-cap', dollars: 20 })} className={`${btn} bg-[#5a4a3a] text-[#fdf9f4]`}>Add $20</button>
        <button type="button" disabled={busy} onClick={() => act({ action: 'keep-cap' })} className={`${btn} bg-white text-[#5a4a3a] border-2 border-[#a08060]`}>Keep it at ${cap}</button>
      </div>
    </div>
  )
}
