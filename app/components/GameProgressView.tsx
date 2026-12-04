'use client'

import type { GameResultRow } from '@/lib/gameProgress'
import { gameEmoji, gameName } from './gameCatalog'

const SOURCE: Record<GameResultRow['source'], string> = { session: 'Session', tablet: 'Session tablet', home: 'Home' }
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

// Progress per game: highest level, how often, when last, and a small chart
// of the last plays (level reached — or score, for games that keep score).
export default function GameProgressView({ results, emptyText }: { results: GameResultRow[]; emptyText: string }) {
  if (!results.length) return <p className="text-sm text-gray-400 text-center py-6">{emptyText}</p>

  const byGame = new Map<string, GameResultRow[]>()
  for (const r of results) byGame.set(r.game, [...(byGame.get(r.game) ?? []), r])
  const games = [...byGame.entries()].sort((a, b) => b[1][0].played_at.localeCompare(a[1][0].played_at))
  const thisWeek = results.filter(r => Date.now() - new Date(r.played_at).getTime() < 7 * 864e5).length

  return (
    <div className="space-y-4">
      <div className="flex gap-3 flex-wrap">
        <Stat label="Games finished" value={results.length} />
        <Stat label="This week" value={thisWeek} />
        <Stat label="Different games" value={games.length} />
      </div>

      <div className="space-y-2">
        {games.map(([game, rows]) => {
          const levels = rows.map(r => r.level).filter((l): l is number => l != null)
          const best = levels.length ? Math.max(...levels) : null
          const scored = rows.filter(r => r.score != null && r.total)
          // Oldest → newest for the little chart.
          const recent = rows.slice(0, 12).reverse()
          const val = (r: GameResultRow) => (r.score != null && r.total ? r.score / r.total : r.level != null && best ? r.level / Math.max(best, 1) : 1)
          return (
            <div key={game} className="border border-gray-100 rounded-xl p-3 flex items-center gap-4 flex-wrap">
              <div className="flex-1 min-w-[180px]">
                <p className="font-semibold text-gray-900">{gameEmoji(game)} {gameName(game)}</p>
                <p className="text-xs text-gray-500 mt-0.5">
                  {best != null && <>Highest level <b className="text-purple-700">{best}</b> · </>}
                  {scored.length > 0 && <>Best score <b className="text-purple-700">{Math.max(...scored.map(r => r.score!))} of {scored.find(r => r.score === Math.max(...scored.map(s => s.score!)))!.total}</b> · </>}
                  Played {rows.length}× · Last {day(rows[0].played_at)}
                </p>
              </div>
              <div className="flex items-end gap-1 h-10" title="Most recent plays, oldest to newest">
                {recent.map(r => (
                  <div key={r.id} className={`w-2.5 rounded-sm ${r.source === 'home' ? 'bg-green-400' : 'bg-purple-400'}`}
                    style={{ height: `${Math.max(12, Math.round(val(r) * 100))}%` }}
                    title={`${day(r.played_at)} — ${r.level != null ? `level ${r.level}` : 'finished'}${r.score != null ? `, ${r.score} of ${r.total}` : ''} (${SOURCE[r.source]})`} />
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <p className="text-xs text-gray-400"><span className="inline-block w-2.5 h-2.5 rounded-sm bg-purple-400 align-middle" /> in a session · <span className="inline-block w-2.5 h-2.5 rounded-sm bg-green-400 align-middle" /> at home. Taller bars = higher level or score.</p>

      <details className="text-sm">
        <summary className="cursor-pointer text-gray-600 font-medium">Recent activity</summary>
        <ul className="mt-2 space-y-1">
          {results.slice(0, 30).map(r => (
            <li key={r.id} className="text-gray-700">
              <span className="text-gray-400 w-16 inline-block">{day(r.played_at)}</span>
              {gameEmoji(r.game)} {gameName(r.game)}{r.level != null && ` — level ${r.level}`}{r.score != null && ` — ${r.score} of ${r.total}`}
              <span className="text-xs text-gray-400"> ({SOURCE[r.source]})</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-purple-50 rounded-xl px-4 py-2">
      <p className="text-2xl font-bold text-purple-700">{value}</p>
      <p className="text-xs text-purple-900">{label}</p>
    </div>
  )
}
