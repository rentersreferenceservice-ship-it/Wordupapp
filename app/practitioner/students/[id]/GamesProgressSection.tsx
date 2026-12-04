'use client'

import { useEffect, useState } from 'react'
import type { GameResultRow } from '@/lib/gameProgress'
import GameProgressView from '@/app/components/GameProgressView'

// The speller's game progress, plus their private family games link: the
// family opens it (no login) to play games at home and see progress. Games
// played in sessions and on the session tablet are saved automatically.
export default function GamesProgressSection({ studentId, studentName, initialToken, results }: {
  studentId: string
  studentName: string
  initialToken: string | null
  results: GameResultRow[]
}) {
  const [token, setToken] = useState(initialToken)
  const [origin, setOrigin] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { setOrigin(window.location.origin) }, [])

  const link = token ? `${origin}/games/${token}` : ''
  const first = studentName.split(' ')[0]
  const message = `Hi! Here is ${first}'s private Word Up games page. ${first} can play the eye and motor games at home, and you can see their progress anytime: ${link}`

  async function act(action: 'create' | 'reset' | 'off') {
    if (action === 'reset' && !confirm('Make a new link? The old link will stop working.')) return
    if (action === 'off' && !confirm('Turn off the family link? It will stop working until you make a new one.')) return
    setBusy(true); setError('')
    try {
      const res = await fetch(`/api/practitioner/students/${studentId}/games-link`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not update the link.')
      setToken(data.token ?? null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 mb-6">
      <h2 className="text-lg font-semibold text-gray-900 mb-1">🎮 Games Progress</h2>
      <p className="text-sm text-gray-500 mb-4">Games {first} finishes in sessions are saved here automatically — and games played at home through the family link.</p>

      <div className="bg-[#fbf5e3] border border-[#e8d79f] rounded-xl p-4 mb-5">
        <p className="text-sm font-semibold text-[#5a4a3a] mb-2">Family games link</p>
        {token ? (
          <div className="space-y-2">
            <p className="text-sm text-[#5a4a3a] break-all bg-white border border-[#e8d79f] rounded-lg px-3 py-2">{link}</p>
            <div className="flex gap-2 flex-wrap items-center">
              <a href={`sms:?&body=${encodeURIComponent(message)}`} className="bg-[#2a1f17] text-white px-3 py-1.5 rounded-lg text-sm font-semibold hover:bg-[#5a4a3a]">💬 Text to family</a>
              <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch {} }}
                className="bg-white border-2 border-[#e8d79f] text-[#5a4a3a] px-3 py-1.5 rounded-lg text-sm font-semibold">{copied ? '✓ Copied' : 'Copy link'}</button>
              <a href={link} target="_blank" rel="noopener noreferrer" className="text-sm text-[#5a4a3a] underline">Open it</a>
              <span className="text-gray-300">|</span>
              <button type="button" disabled={busy} onClick={() => act('reset')} className="text-xs text-gray-500 underline">Make a new link</button>
              <button type="button" disabled={busy} onClick={() => act('off')} className="text-xs text-red-600 underline">Turn off</button>
            </div>
            <p className="text-xs text-[#5a4a3a]">Private to {first}: only people you send it to can open it. No account or login needed.</p>
          </div>
        ) : (
          <div className="flex items-center gap-3 flex-wrap">
            <p className="text-sm text-[#5a4a3a]">No family link yet.</p>
            <button type="button" disabled={busy} onClick={() => act('create')} className="bg-[#2a1f17] text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-[#5a4a3a] disabled:opacity-60">
              {busy ? 'Making…' : 'Make a family link'}
            </button>
          </div>
        )}
        {error && <p className="text-xs text-red-600 mt-2">{error}</p>}
      </div>

      <GameProgressView results={results} emptyText={`No games saved yet. Games ${first} finishes from now on will show up here.`} />
    </div>
  )
}
