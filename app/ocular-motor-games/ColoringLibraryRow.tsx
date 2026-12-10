'use client'

import { useEffect, useState } from 'react'
import type { BrainBreak, GameStyle } from '@/lib/types'
import { BrainBreakOverlay } from '@/app/components/BrainBreakCard'
import { useTabletConnection } from '@/app/components/TabletConnectionProvider'
import { LockedButton } from '@/app/components/SubscribeNudge'

// Finger-painting coloring pages for the Ocular Motor Games page: a growing
// collection per age range — open a random one instantly, or draw a new one
// (optionally from a typed idea), here or on the speller's tablet.
export default function ColoringLibraryRow({ style, fullAccess }: { style: GameStyle; fullAccess: boolean }) {
  const age = style === 'grownup' ? 'older' : 'young'
  const tablet = useTabletConnection()
  const [pages, setPages] = useState<string[]>([])
  const [current, setCurrent] = useState<string | null>(null)
  const [idea, setIdea] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const [sent, setSent] = useState(false)

  useEffect(() => {
    setCurrent(null)
    fetch(`/api/coloring?age=${age}`).then(r => r.json()).then(d => setPages(Array.isArray(d.pages) ? d.pages : [])).catch(() => {})
  }, [age])

  const game = (u: string): BrainBreak => ({ type: 'paint', imageUrl: u })
  function pickRandom(): string | null {
    if (!pages.length) return null
    const choices = pages.length > 1 ? pages.filter(p => p !== current) : pages
    const u = choices[Math.floor(Math.random() * choices.length)]
    setCurrent(u)
    return u
  }
  async function drawNew(): Promise<string | null> {
    setBusy(true); setError('')
    try {
      const res = await fetch('/api/coloring', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ age, idea }) })
      const d = await res.json().catch(() => ({}))
      if (!res.ok || !d.imageUrl) throw new Error(d.error || 'Could not draw a new page — please try again.')
      setPages(p => [d.imageUrl, ...p])
      setCurrent(d.imageUrl)
      setIdea('')
      return d.imageUrl as string
    } catch (e) {
      setError((e as Error).message)
      return null
    } finally {
      setBusy(false)
    }
  }

  const btn = 'px-4 py-2 rounded-lg text-sm font-semibold border-2 disabled:opacity-60'
  return (
    <div className="border border-gray-200 rounded-2xl p-4 space-y-3 bg-white" style={{ borderLeft: '8px solid #C9A435' }}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="font-bold text-gray-900">🎨 Coloring Pages
            <span className="ml-2 text-xs font-medium text-[#5a4a3a] bg-[#fbf5e3] px-2 py-0.5 rounded-full">Finger painting · motor planning</span></p>
          <p className="text-sm text-gray-500 mt-0.5">Tap a color, then color with a finger. {age === 'young' ? 'Simple, bold pictures for kids.' : 'A little more detail for teens and adults.'} Keep this page open in its own tab and send one whenever you like.</p>
        </div>
        {current && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={current} alt="" className="w-20 h-20 rounded-xl border border-[#e8d79f] bg-white object-contain" />
        )}
      </div>

      {!fullAccess ? <LockedButton /> : (
        <>
          <div className="flex gap-2 flex-wrap">
            <button type="button" disabled={busy || !pages.length} onClick={() => { if (pickRandom()) setOpen(true) }}
              className={`${btn} bg-[#2a1f17] text-[#fdf9f4] border-[#2a1f17] hover:bg-[#5a4a3a]`}>🎲 Random page</button>
            {tablet.code && (
              <button type="button" disabled={busy || (!pages.length && !current)} onClick={() => { const u = current ?? pickRandom(); if (u) { tablet.sendGame(game(u)); setSent(true); setTimeout(() => setSent(false), 1500) } }}
                className={`${btn} bg-[#fdf9f4] text-[#2a1f17] border-[#a08060] hover:bg-[#f0ede8]`}>{sent ? '✓ Sent' : current ? '📲 Send this page to tablet' : '📲 Send a random page'}</button>
            )}
            {current && (
              <button type="button" onClick={() => setOpen(true)} className={`${btn} bg-[#fdf9f4] text-[#2a1f17] border-[#a08060] hover:bg-[#f0ede8]`}>▶ Color this one</button>
            )}
          </div>
          <div className="flex gap-2 flex-wrap items-center">
            <input value={idea} onChange={e => setIdea(e.target.value)} disabled={busy} maxLength={80}
              placeholder="Idea for a new page? e.g. a dinosaur, a lighthouse (or leave blank)"
              className="flex-1 min-w-[220px] border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435]" />
            <button type="button" disabled={busy} onClick={drawNew}
              className={`${btn} bg-[#C9A435] text-[#2a1f17] border-[#ab8b2d] hover:bg-[#d4b14a]`}>{busy ? '✨ Drawing… (about a minute)' : '✨ Draw a new one'}</button>
          </div>
          <p className="text-xs text-gray-400">{pages.length ? `${pages.length} page${pages.length === 1 ? '' : 's'} in the collection` : 'The collection is being started — draw a new one, or check back soon.'} New pages are added to the collection.</p>
          {error && <p className="text-xs text-red-600">{error}</p>}
        </>
      )}
      {open && current && <BrainBreakOverlay game={game(current)} onClose={() => setOpen(false)} />}
    </div>
  )
}
