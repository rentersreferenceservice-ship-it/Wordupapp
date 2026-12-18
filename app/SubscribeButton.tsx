'use client'

import { useState } from 'react'
import { track } from '@/lib/track'

export default function SubscribeButton({ referral, skipTrial, buttonStyle }: { referral?: string; skipTrial?: boolean; buttonStyle?: React.CSSProperties }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubscribe() {
    setLoading(true)
    setError('')
    track('subscribe_tap', skipTrial ? 'subscribe now' : 'free month')
    try {
      const res = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ origin: window.location.origin, referral, skipTrial }),
      })
      const data = await res.json()
      if (data.url) {
        track('checkout_open')
        window.location.href = data.url
      } else {
        track('checkout_problem', String(data.error || 'Unknown error'))
        setError(`Error: ${data.error || 'Unknown error'}`)
        setLoading(false)
      }
    } catch {
      track('checkout_problem', 'network')
      setError('Could not start checkout. Please try again.')
      setLoading(false)
    }
  }

  return (
    <div>
      <button
        style={buttonStyle}
        onClick={handleSubscribe}
        disabled={loading}
        className="bg-[#fdf9f4] text-gray-800 px-4 py-2 rounded-lg text-sm font-bold hover:bg-[#f0ede8] transition-colors disabled:opacity-60"
      >
        {loading ? 'Loading…' : skipTrial ? 'Subscribe Now — $9.99/mo' : 'Start My Free Month'}
      </button>
      {error && <p className="text-red-600 text-xs mt-1">{error}</p>}
    </div>
  )
}
