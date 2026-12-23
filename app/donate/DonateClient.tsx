'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ombre } from '@/lib/brandOmbre'
import { track } from '@/lib/track'

const AMOUNTS = [5, 10, 25, 50]

export default function DonateClient({ currentPlan }: { currentPlan: { amount: number } | null }) {
  const [monthly, setMonthly] = useState(!!currentPlan)
  const [amount, setAmount] = useState<number | null>(10)
  const [custom, setCustom] = useState('')
  const [replace, setReplace] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const chosen = custom.trim() ? Number(custom) : amount

  async function give() {
    setError('')
    if (!chosen || !Number.isFinite(chosen) || chosen < 1) { setError('Please choose an amount of at least $1.'); return }
    if (chosen > 1000) { setError('For gifts over $1,000, please email wordups2c@gmail.com. Thank you!'); return }
    setBusy(true)
    track('donate_tap', `${monthly ? 'monthly' : 'one-time'} $${chosen}`)
    try {
      const res = await fetch('/api/donate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: chosen, monthly, replaceSubscription: !!currentPlan && monthly && replace, origin: window.location.origin }),
      })
      const d = await res.json().catch(() => ({}))
      if (d.url) { window.location.href = d.url; return }
      track('checkout_problem', `donation: ${d.error || res.status}`)
      setError(d.error || 'Something went wrong. Please try again.')
    } catch {
      track('checkout_problem', 'donation: network')
      setError('Could not reach the payment page. Please try again.')
    }
    setBusy(false)
  }

  const pill = (active: boolean) =>
    `px-4 py-2.5 rounded-xl text-base font-bold border-2 transition ${active ? 'bg-[#2a1f17] border-[#2a1f17] text-[#fdf9f4]' : 'bg-[#fdf9f4] border-[#a08060] text-[#2a1f17] hover:bg-[#f0ede8]'}`

  return (
    <main className="min-h-screen flex flex-col items-center px-4 py-10">
      <div className="w-full max-w-lg bg-white/90 backdrop-blur-sm rounded-3xl shadow-xl p-7">
        <img src="/word_up_clean.jpeg" alt="Word Up" className="mx-auto mb-3" style={{ width: 140 }} />
        <h1 className="text-2xl font-bold text-gray-900 text-center">Give what you can</h1>
        <p className="text-gray-600 text-center mt-2">
          Word Up&apos;s lesson library, flip books, games, coloring pages and lesson maker are <b>free for every family</b>.
          Your gift, of any size, helps pay for the cost of running the site and storing the lessons you create, so Word Up can stay free for spellers everywhere.
        </p>

        {currentPlan && (
          <div className="mt-5 bg-[#fbf5e3] border-2 border-[#e8d79f] rounded-xl px-4 py-3 text-sm text-[#5a4a3a]">
            <p className="font-bold">Thank you for being a subscriber!</p>
            <p className="mt-1">You give ${currentPlan.amount.toFixed(2)} a month now. Everything is free, so you can choose your own amount below, or keep your plan just as it is.</p>
            {monthly && (
              <label className="flex items-start gap-2 mt-2 cursor-pointer">
                <input type="checkbox" checked={replace} onChange={e => setReplace(e.target.checked)} className="mt-1 w-4 h-4 accent-[#2a1f17]" />
                <span>Switch my ${currentPlan.amount.toFixed(2)} plan to this monthly gift (your plan stops at the end of the month you&apos;ve already paid for, so you&apos;re never charged twice).</span>
              </label>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 mt-6">
          <button type="button" onClick={() => setMonthly(false)} className={pill(!monthly)}>One time</button>
          <button type="button" onClick={() => setMonthly(true)} className={pill(monthly)}>Monthly</button>
        </div>

        <div className="grid grid-cols-4 gap-2 mt-4">
          {AMOUNTS.map(a => (
            <button key={a} type="button" onClick={() => { setAmount(a); setCustom('') }} className={pill(!custom.trim() && amount === a)}>${a}</button>
          ))}
        </div>
        <label className="block mt-3 text-sm font-medium text-gray-700">
          Or your own amount
          <div className="mt-1 flex items-center border-2 border-[#a08060] rounded-xl bg-white px-3">
            <span className="text-gray-500">$</span>
            <input type="number" inputMode="decimal" min={1} max={1000} step="1" value={custom} onChange={e => setCustom(e.target.value)}
              placeholder="Any amount" className="w-full px-2 py-2.5 text-base outline-none bg-transparent" />
          </div>
        </label>

        <button type="button" onClick={give} disabled={busy} style={ombre(1, 2)}
          className="w-full mt-5 border-2 py-3 rounded-xl text-lg font-bold hover:brightness-110 transition disabled:opacity-60">
          {busy ? 'Opening secure payment…' : `💛 Give ${chosen && chosen >= 1 ? `$${chosen}` : ''}${monthly ? ' a month' : ''}`}
        </button>
        {error && <p className="text-red-600 text-sm mt-2 text-center">{error}</p>}
        <p className="text-xs text-gray-500 text-center mt-3">Secure payment by Stripe. {monthly ? 'Change or stop your monthly gift any time.' : ''}</p>
        <p className="text-xs text-gray-400 text-center mt-1">Word Up, LLC is a small business, not a charity, so gifts aren&apos;t tax-deductible.</p>

        <div className="mt-6 pt-4 border-t border-gray-100 text-center text-sm">
          <Link href="/lessons" className="text-[#8a7060] underline">Browse the free lesson library →</Link>
        </div>
      </div>
    </main>
  )
}
