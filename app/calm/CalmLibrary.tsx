'use client'

import { useState } from 'react'
import { CALM_TOOLS, type CalmToolKey } from '@/app/components/CalmTools'
import { BrainBreakOverlay } from '@/app/components/BrainBreakCard'
import { useTabletConnection } from '@/app/components/TabletConnectionProvider'

export default function CalmLibrary() {
  const tablet = useTabletConnection()
  const [open, setOpen] = useState<CalmToolKey | null>(null)
  const [sent, setSent] = useState<CalmToolKey | null>(null)
  return (
    <div className="space-y-3">
      {CALM_TOOLS.map(t => (
        <div key={t.key} className="border-2 border-[#e8d79f] bg-[#fbf5e3] rounded-2xl p-4 flex items-start justify-between gap-3 flex-wrap">
          <div className="flex gap-3 items-start min-w-0 flex-1">
            <span className="text-4xl leading-none">{t.emoji}</span>
            <div className="min-w-0">
              <p className="font-bold text-gray-900">{t.name}</p>
              <p className="text-sm text-gray-600">{t.desc}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => setOpen(t.key)} className="bg-[#2a1f17] text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-[#5a4a3a]">▶ Open</button>
            {tablet.code && (
              <button type="button" onClick={() => { tablet.sendGame({ type: 'calm', tool: t.key }); setSent(t.key); setTimeout(() => setSent(null), 1500) }}
                className="bg-white text-[#5a4a3a] border-2 border-[#e8d79f] px-4 py-2 rounded-lg text-sm font-semibold">{sent === t.key ? '✓ Sent' : '📲 Send to tablet'}</button>
            )}
          </div>
        </div>
      ))}
      {open && <BrainBreakOverlay game={{ type: 'calm', tool: open }} onClose={() => setOpen(null)} />}
    </div>
  )
}
