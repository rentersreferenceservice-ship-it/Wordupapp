'use client'

import { useState } from 'react'
import SendToTabletButton from '@/app/components/SendToTabletButton'

export default function WritingPromptTabs({
  writingPrompts,
  legacyPrompt,
}: {
  writingPrompts?: { beginner: string; intermediate: string; pro: string }
  legacyPrompt?: string
}) {
  const [level, setLevel] = useState<'beginner' | 'intermediate' | 'pro'>('intermediate')
  const text = writingPrompts?.[level] ?? legacyPrompt ?? ''

  return (
    <div className="mt-3 border border-[#e8d79f] rounded-lg p-3 bg-[#fbf5e3]">
      <div className="flex items-center justify-between mb-1">
        <p className="text-xs font-semibold text-[#8a7060] uppercase tracking-wide">Writing Prompt</p>
        {writingPrompts && (
          <div className="flex rounded-lg border border-[#e8d79f] overflow-hidden text-[10px] print:hidden">
            {(['beginner', 'intermediate', 'pro'] as const).map(l => (
              <button
                key={l}
                onClick={() => setLevel(l)}
                className={`px-1.5 py-0.5 capitalize transition-colors ${level === l ? 'bg-[#2a1f17] text-white' : 'bg-white text-[#8a7060] hover:bg-[#f0ede8]'}`}
              >
                {l}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm text-[#8a7060]">{text}</p>
        {text && <SendToTabletButton questionText={text} />}
      </div>
    </div>
  )
}
