'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import CalmTool, { CALM_TOOLS, FULL_SCREEN_CALM, type CalmToolKey } from '@/app/components/CalmTools'
import { useBackToClose } from '@/app/components/useBackToClose'
import { BrainBreakOverlay } from '@/app/components/BrainBreakCard'
import { useTabletConnection } from '@/app/components/TabletConnectionProvider'

// Picture tools fill the whole screen; one big Done button goes back.
function FullScreenCalm({ tool, onClose }: { tool: CalmToolKey; onClose: () => void }) {
  useBackToClose(onClose)
  return createPortal(
    <div className="fixed inset-0 z-50 bg-black">
      <CalmTool tool={tool} full />
      <button type="button" onClick={onClose}
        className="absolute top-3 right-3 z-30 bg-[#2a1f17]/85 text-[#fdf9f4] px-6 py-3 rounded-xl text-lg font-bold shadow-lg hover:bg-[#2a1f17]">✕ Done</button>
    </div>,
    document.body,
  )
}

export default function CalmLibrary() {
  const tablet = useTabletConnection()
  const [open, setOpen] = useState<CalmToolKey | null>(null)
  const [sent, setSent] = useState<CalmToolKey | null>(null)
  return (
    <div className="space-y-3">
      {CALM_TOOLS.map(t => (
        <div key={t.key} className="border-2 border-[#e8d79f] bg-[#fbf5e3] rounded-2xl p-4 space-y-3">
          <div className="flex gap-3 items-start">
            <span className="text-4xl leading-none">{t.emoji}</span>
            <div>
              <p className="font-bold text-gray-900">{t.name}</p>
              <p className="text-sm text-gray-600">{t.desc}</p>
            </div>
          </div>
          <div className="flex gap-2 flex-wrap">
            <button type="button" onClick={() => setOpen(t.key)} className="bg-[#2a1f17] text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-[#5a4a3a]">▶ Open</button>
            {tablet.code && (
              <button type="button" onClick={() => { tablet.sendGame({ type: 'calm', tool: t.key }); setSent(t.key); setTimeout(() => setSent(null), 1500) }}
                className="bg-white text-[#5a4a3a] border-2 border-[#e8d79f] px-4 py-2 rounded-lg text-sm font-semibold">{sent === t.key ? '✓ Sent' : '📲 Send to tablet'}</button>
            )}
          </div>
        </div>
      ))}
      {open && (FULL_SCREEN_CALM.includes(open)
        ? <FullScreenCalm tool={open} onClose={() => setOpen(null)} />
        : <BrainBreakOverlay game={{ type: 'calm', tool: open }} onClose={() => setOpen(null)} />)}
    </div>
  )
}
