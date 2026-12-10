'use client'

import { useState } from 'react'
import { useTabletConnection } from './TabletConnectionProvider'

// On a lesson page with a connected tablet: send this hunk's picture to the
// speller's tablet, where it opens big.
export default function SendPictureButton({ url, caption }: { url: string; caption?: string }) {
  const { code, sendImage } = useTabletConnection()
  const [sent, setSent] = useState(false)
  if (!code) return null
  return (
    <button type="button" onClick={() => { sendImage(url, caption); setSent(true); setTimeout(() => setSent(false), 1500) }}
      className="print:hidden -mt-1 mb-3 text-xs font-semibold bg-[#fdf9f4] text-[#2a1f17] border-2 border-[#a08060] px-3 py-1.5 rounded-lg hover:bg-[#f0ede8]">
      {sent ? '✓ Sent' : '📲 Send picture to tablet'}
    </button>
  )
}
