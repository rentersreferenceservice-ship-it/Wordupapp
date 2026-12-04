'use client'

import { useState } from 'react'

export default function CopyLinkButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard API unavailable — nothing more we can do here
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="bg-[#2a1f17] text-[#fdf9f4] hover:bg-[#5a4a3a] px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap"
    >
      {copied ? '✓ Copied' : 'Copy Link'}
    </button>
  )
}
