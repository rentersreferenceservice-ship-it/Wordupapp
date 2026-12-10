'use client'

import { useState } from 'react'
import type { BrainBreak } from '@/lib/types'
import { BrainBreakOverlay } from './BrainBreakCard'
import { useTabletConnection } from './TabletConnectionProvider'

// The lesson's coloring page (finger painting): open it here or send it to
// the speller's tablet. Drawn the first time someone with a subscription
// opens it, then saved with the lesson.
export default function ColoringPageCard({ lessonId, title, initialUrl, canMake, onSend, compact = false }: {
  lessonId: string; title: string; initialUrl?: string | null; canMake: boolean
  /** One slim bar (the session screen shows it on every hunk). */
  compact?: boolean
  /** The session screen sends through its own tablet connection. */
  onSend?: (game: BrainBreak) => void
}) {
  const tablet = useTabletConnection()
  const [url, setUrl] = useState(initialUrl ?? null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState(false)
  if (!url && !canMake) return null

  async function ensure(): Promise<string | null> {
    if (url) return url
    setBusy(true); setError('')
    try {
      const res = await fetch(`/api/lessons/${lessonId}/coloring`, { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.imageUrl) throw new Error(data.error || 'Could not make the coloring page — please try again.')
      setUrl(data.imageUrl)
      return data.imageUrl as string
    } catch (e) {
      setError((e as Error).message)
      return null
    } finally {
      setBusy(false)
    }
  }
  const game = (u: string): BrainBreak => ({ type: 'paint', imageUrl: u, title })
  const send = onSend ?? (tablet.code ? tablet.sendGame : null)

  const colorBtn = (
    <button type="button" disabled={busy} onClick={async () => { if (await ensure()) setOpen(true) }}
      className="bg-[#2a1f17] text-[#fdf9f4] px-3 py-1.5 rounded-lg text-sm font-semibold hover:bg-[#5a4a3a] disabled:opacity-60">
      {busy ? '🎨 Drawing… (about a minute)' : '🎨 Color here'}
    </button>
  )
  const sendBtn = send && (
    <button type="button" disabled={busy} onClick={async () => { const u = await ensure(); if (u) { send(game(u)); setSent(true); setTimeout(() => setSent(false), 1500) } }}
      className="bg-[#fdf9f4] text-[#2a1f17] border-2 border-[#a08060] px-3 py-1.5 rounded-lg text-sm font-semibold hover:bg-[#f0ede8] disabled:opacity-60">
      {sent ? '✓ Sent' : '📲 Send to tablet'}
    </button>
  )
  if (compact) {
    return (
      <div className="print:hidden mb-3 border border-[#e8d79f] bg-[#fbf5e3] rounded-xl px-3 py-2 flex items-center gap-2 flex-wrap">
        <span className="text-sm font-semibold text-[#5a4a3a] mr-auto">🎨 Coloring page</span>
        {sendBtn}{colorBtn}
        {error && <p className="w-full text-xs text-red-600">{error}</p>}
        {open && url && <BrainBreakOverlay game={game(url)} onClose={() => setOpen(false)} />}
      </div>
    )
  }

  return (
    <div className="print:hidden my-6 border-2 border-[#C9A435] bg-[#fbf5e3] rounded-2xl p-4 flex items-center gap-4 flex-wrap">
      {url
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={url} alt="" className="w-20 h-20 rounded-xl bg-white border border-[#e8d79f] object-contain" />
        : <span className="w-20 h-20 rounded-xl bg-white border border-[#e8d79f] flex items-center justify-center text-4xl">🎨</span>}
      <div className="flex-1 min-w-[200px]">
        <p className="font-bold text-[#2a1f17]">🎨 Coloring page</p>
        <p className="text-sm text-[#5a4a3a]">Tap a color, then color with a finger. Great for motor planning.</p>
        <div className="flex gap-2 flex-wrap mt-2">
          <button type="button" disabled={busy} onClick={async () => { if (await ensure()) setOpen(true) }}
            className="bg-[#2a1f17] text-[#fdf9f4] px-4 py-2 rounded-lg text-sm font-semibold hover:bg-[#5a4a3a] disabled:opacity-60">
            {busy ? '🎨 Drawing the page… (about a minute)' : '🎨 Color here'}
          </button>
          {send && (
            <button type="button" disabled={busy} onClick={async () => { const u = await ensure(); if (u) { send(game(u)); setSent(true); setTimeout(() => setSent(false), 1500) } }}
              className="bg-[#fdf9f4] text-[#2a1f17] border-2 border-[#a08060] px-4 py-2 rounded-lg text-sm font-semibold hover:bg-[#f0ede8] disabled:opacity-60">
              {sent ? '✓ Sent' : '📲 Send to tablet'}
            </button>
          )}
        </div>
        {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
      </div>
      {open && url && <BrainBreakOverlay game={game(url)} onClose={() => setOpen(false)} />}
    </div>
  )
}
