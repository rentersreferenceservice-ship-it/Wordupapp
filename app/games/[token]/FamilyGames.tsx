'use client'

import { useCallback, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { GameResultRow } from '@/lib/gameProgress'
import type { BrainBreak, GameStyle } from '@/lib/types'
import { BrainBreakOverlay } from '@/app/components/BrainBreakCard'
import { GameResultContext, postGameResult, type GameResult } from '@/app/components/gameComplete'
import { GAME_CATALOG } from '@/app/components/gameCatalog'
import { levelsFor } from '@/app/components/gameLevels'
import GameProgressView from '@/app/components/GameProgressView'

export default function FamilyGames({ token, name, grownup, results }: { token: string; name: string; grownup: boolean; results: GameResultRow[] }) {
  const router = useRouter()
  const [style, setStyle] = useState<GameStyle>(grownup ? 'grownup' : 'playful')
  const [playing, setPlaying] = useState<BrainBreak | null>(null)
  const [tab, setTab] = useState<'play' | 'progress'>('play')

  const report = useCallback((r: GameResult) => postGameResult(`/api/games/${token}/results`, { ...r }), [token])

  // Pick up at the next level after the highest one finished (on any device).
  function startLevel(game: string): number {
    const best = Math.max(0, ...results.filter(r => r.game === game && r.level != null).map(r => r.level!))
    return Math.min(best, Math.max(0, levelsFor(game, style).length - 1))
  }

  const section = (group: 'eyes' | 'motor', title: string) => (
    <section>
      <h2 className="text-base font-bold text-gray-800 mb-2">{title}</h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        {GAME_CATALOG.filter(g => g.group === group).map(g => {
          const lv = startLevel(g.key)
          return (
            <button key={g.key} type="button" onClick={() => setPlaying({ type: 'levels', game: g.key, style, start: lv })}
              className="text-left bg-white border-2 border-gray-200 hover:border-purple-400 rounded-2xl p-3 transition-colors">
              <p className="text-3xl">{g.emoji}</p>
              <p className="font-semibold text-gray-900 mt-1">{g.name}</p>
              <p className="text-xs text-gray-500">{g.how}</p>
              {lv > 0 && <p className="text-xs font-semibold text-purple-700 mt-1">Next: level {lv + 1}</p>}
            </button>
          )
        })}
      </div>
    </section>
  )

  return (
    <GameResultContext.Provider value={report}>
      {/* Solid white so the site's faint background words don't show through the text. */}
      <main className="max-w-3xl mx-auto px-4 py-6 bg-white min-h-screen sm:rounded-2xl sm:shadow-sm">
        <h1 className="text-2xl font-bold text-gray-900">🎮 {name}&apos;s Games</h1>
        <p className="text-sm text-gray-500 mt-1">From Word Up. Every game {name} finishes is saved, so you and the practitioner can see progress.</p>

        <div className="flex gap-2 mt-4 mb-5">
          <button type="button" onClick={() => setTab('play')} className={`px-4 py-2 rounded-xl text-sm font-semibold border-2 ${tab === 'play' ? 'bg-purple-600 text-white border-purple-600' : 'bg-white border-gray-200 text-gray-700'}`}>Play</button>
          <button type="button" onClick={() => { setTab('progress'); router.refresh() }} className={`px-4 py-2 rounded-xl text-sm font-semibold border-2 ${tab === 'progress' ? 'bg-purple-600 text-white border-purple-600' : 'bg-white border-gray-200 text-gray-700'}`}>Progress</button>
        </div>

        {tab === 'play' ? (
          <div className="space-y-6">
            <div className="flex items-center gap-2 flex-wrap text-sm">
              <span className="text-gray-600">Pictures:</span>
              <button type="button" onClick={() => setStyle('playful')} className={`px-3 py-1 rounded-lg border-2 ${style === 'playful' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-gray-200'}`}>🐸 Kids</button>
              <button type="button" onClick={() => setStyle('grownup')} className={`px-3 py-1 rounded-lg border-2 ${style === 'grownup' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-gray-200'}`}>🔵 Teens &amp; adults</button>
            </div>
            {section('eyes', '👀 Eye games')}
            {section('motor', '✋ Hand & motor planning games')}
          </div>
        ) : (
          <GameProgressView results={results} emptyText={`No games finished yet. Play a game and ${name}'s progress will show up here.`} />
        )}

        {playing && <BrainBreakOverlay game={playing} onClose={() => { setPlaying(null); router.refresh() }} />}
      </main>
    </GameResultContext.Provider>
  )
}
