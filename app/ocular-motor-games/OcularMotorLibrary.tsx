'use client'

import { useEffect, useState } from 'react'
import ColoringLibraryRow from './ColoringLibraryRow'
import { LockedButton } from '@/app/components/SubscribeNudge'
import { ombre } from '@/lib/brandOmbre'
import type { BrainBreak, EyeHandGame, GameSpeed, GameStyle, TargetSize } from '@/lib/types'
import { BrainBreakOverlay } from '@/app/components/BrainBreakCard'
import { useTabletConnection } from '@/app/components/TabletConnectionProvider'
import { PUZZLE_SETS, simpleScene } from '@/app/components/EyeHandGames'
import { MATCH_SETS, levelsFor } from '@/app/components/gameLevels'
import { DRESSUP_SCENARIOS } from '@/app/components/DressUp'
import { savedLevel } from '@/app/components/LevelRunner'

type GameKey = 'cardmatch' | 'bubbles' | 'maze' | 'leftright' | 'dots' | 'findletter' | 'numbergrid' | 'oddone' | 'cups' | 'findall' | 'pattern' | 'spotdiff' | 'puzzle' | 'match' | 'dressup' | 'findit' | 'balloons' | 'fireflies' | 'trackball' | 'lettertrail' | 'updown' | 'clock' | 'shadow' | 'bigwordsearch' | 'fish' | 'hoop' | 'gopher'

const LEVELS_ONLY: GameKey[] = ['findit', 'balloons', 'fireflies', 'trackball', 'lettertrail', 'updown', 'clock', 'shadow', 'bigwordsearch', 'fish', 'hoop', 'gopher']

const GROWNUP_ICON: Partial<Record<GameKey, string>> = { cardmatch: '♠️', bubbles: '🔵', maze: '🔵', leftright: '🟠', cups: '⚪', balloons: '🔵', trackball: '🔴', findall: '🔠', spotdiff: '♦️' }

const GAMES: { key: GameKey; emoji: string; name: string; skill: string; ages: string; how: string }[] = [
  { key: 'gopher', emoji: '🐹', name: 'Gopher Bonk', skill: 'Quick eye jumps', ages: 'All ages', how: 'A gopher pops up out of one of the holes. Tap it to bonk it! At first it waits for you; later it hides again, and flowers pop up too (leave those alone).' },
  { key: 'fish', emoji: '🐟', name: 'Catch the Fish', skill: 'Smooth tracking', ages: 'All ages', how: 'Fish swim across the water, left to right or right to left. Tap each one to catch it in the net.' },
  { key: 'hoop', emoji: '🏀', name: 'Shoot the Hoop', skill: 'Tracking & timing', ages: 'All ages', how: 'The hoop slides side to side (later up and down, then around). Tap the hoop and the ball shoots right into it.' },
  { key: 'clock', emoji: '🐞', name: 'Around the Clock', skill: 'Following in a circle', ages: 'All ages', how: 'A ladybug walks around a circle. Follow it with your eyes — when it stops and glows, tap it. It changes direction now and then.' },
  { key: 'updown', emoji: '↕️', name: 'Up–Down & Diagonal Jump', skill: 'Eye jumps up, down & across', ages: 'All ages', how: 'Like Left–Right Jump, but the target jumps from top to bottom, then corner to corner. Tap each one.' },
  { key: 'shadow', emoji: '👤', name: 'Shadow Match', skill: 'Shape matching', ages: 'All ages', how: 'A picture at the top — tap the dark shadow below that matches its shape. More shadows to choose from as the levels go up.' },
  { key: 'bigwordsearch', emoji: '🔠', name: 'Big Word Search', skill: 'Scanning like reading', ages: 'All ages', how: 'A small grid of BIG letters with 2 to 5 words. Tap a word’s first letter, then its last letter.' },
  { key: 'findit', emoji: '🔎', name: 'Find It', skill: 'Reading & visual scanning', ages: 'All ages', how: 'A busy picture: garden, kitchen, beach and more. Read each word, find that thing in the picture and tap it. Found words get crossed out.' },
  { key: 'balloons', emoji: '🎈', name: 'Balloon Float', skill: 'Smooth tracking', ages: 'All ages', how: 'Balloons drift slowly up the screen. Tap each one before it floats away.' },
  { key: 'fireflies', emoji: '✨', name: 'Fireflies', skill: 'Visual memory', ages: 'All ages', how: 'Fireflies light up one at a time in the dark. Then tap where they lit up, in the same order.' },
  { key: 'trackball', emoji: '⚽', name: 'Track the Ball', skill: 'Tracking & timing', ages: 'All ages', how: 'A ball bounces around. Tap it before it stops to win a point.' },
  { key: 'lettertrail', emoji: '🔡', name: 'Letter Trail', skill: 'Scanning & spelling', ages: 'Teens & adults', how: 'The letters of a word are scattered around. Tap them in order to spell the word. 30 levels: words grow from 3 to 10 letters with more extra letters mixed in, and the last levels show the word for a moment, then you spell it from memory.' },
  { key: 'cardmatch', emoji: '🃏', name: 'Card Match', skill: 'Visual scanning', ages: 'All ages', how: 'All cards face up — find the two that are the same and tap them both.' },
  { key: 'puzzle', emoji: '🧩', name: 'Picture Puzzle', skill: 'Planning & placing', ages: 'All ages', how: 'Three bright pictures, one after another. Drag each piece to its spot (a faint outline shows where) — or tap a piece, then where it goes.' },
  { key: 'dressup', emoji: '👕', name: 'Dress for the Day', skill: 'Motor planning & placing', ages: 'All ages', how: 'Poke a piece of clothing to pick it up, then poke where it goes on the person — snow day, beach, party and more. Later levels mix in clothes that don’t fit the scene.' },
  { key: 'match', emoji: '🚒', name: 'Picture Match (draw a line)', skill: 'Eye-guided reaching', ages: 'All ages', how: 'Draw a line from each picture to the one it goes with — like a fire truck to a fire hat. Or tap one, then the other.' },
  { key: 'bubbles', emoji: '🫧', name: 'Pop the Bubbles', skill: 'Quick eye jumps', ages: 'All ages', how: 'One bubble at a time appears in a new spot. Tap it to pop it.' },
  { key: 'maze', emoji: '⭐', name: 'Star Maze', skill: 'Eye-guided movement', ages: 'All ages', how: 'Guide the star through the maze to the flag — slide it, or tap one square at a time.' },
  { key: 'leftright', emoji: '↔️', name: 'Left–Right Jump', skill: 'Crossing the midline', ages: 'All ages', how: 'Targets jump between the far left and far right. Tap each one.' },
  { key: 'dots', emoji: '🔢', name: 'Connect the Dots', skill: 'Scanning & sequencing', ages: 'All ages', how: 'Tap the dots in order — 1, 2, 3… or A, B, C… or the trail 1, A, 2, B…' },
  { key: 'findletter', emoji: '🔤', name: 'Find the Letter', skill: 'Letterboard scanning', ages: 'All ages', how: 'A letter appears — find and tap it on the board.' },
  { key: 'numbergrid', emoji: '🔲', name: 'Number Grid', skill: 'Wide-field scanning', ages: 'Teens & adults', how: 'Numbers are scattered in a grid — tap them in order, 1 to the end.' },
  { key: 'oddone', emoji: '🔍', name: 'Odd One Out', skill: 'Visual discrimination', ages: 'All ages', how: 'One symbol is different from the rest (like Q among O’s). Find it.' },
  { key: 'cups', emoji: '🥤', name: 'Cup Shuffle', skill: 'Smooth tracking', ages: 'All ages', how: 'Watch the cup with the ball as the cups slowly swap — then tap where it ended up.' },
  { key: 'findall', emoji: '⭐', name: 'Find Them All', skill: 'Visual scanning', ages: 'All ages', how: 'Tap every target hidden among other shapes — like every ⭐, or every E among F, P and B.' },
  { key: 'pattern', emoji: '🟦', name: 'Copy the Pattern', skill: 'Visual memory', ages: 'All ages', how: 'Some squares light up. Remember them, tap “I’m ready”, then tap the same squares.' },
  { key: 'spotdiff', emoji: '👀', name: 'Spot the Difference', skill: 'Comparing side to side', ages: 'All ages', how: 'Two grids side by side — one picture is different. Find it.' },
]

function Choice<T extends string | number>({ label, value, options, onChange }: {
  label: string; value: T; options: { v: T; label: string }[]; onChange: (v: T) => void
}) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-xs font-semibold text-gray-500 w-14">{label}</span>
      {options.map(o => (
        <button key={String(o.v)} type="button" onClick={() => onChange(o.v)}
          className={`px-2.5 py-1 rounded-lg text-xs border-2 ${value === o.v ? 'bg-[#2a1f17] text-white border-[#a08060]' : 'bg-white border-gray-200 text-gray-700'}`}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

const SIZES: { v: TargetSize; label: string }[] = [{ v: 'large', label: 'Large' }, { v: 'medium', label: 'Medium' }, { v: 'small', label: 'Small' }]

// Without a subscription, one game is free to try; the rest show locked.
export const FREE_OCULAR_GAME = 'bubbles'

function LockedGameRow({ meta, shade }: { meta: typeof GAMES[number]; shade: ReturnType<typeof ombre> }) {
  return (
    <div className="border border-gray-200 rounded-2xl p-4 bg-white opacity-90" style={{ borderLeft: `8px solid ${shade.backgroundColor}` }}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="font-bold text-gray-900">{meta.emoji} {meta.name}
            <span className="ml-2 text-xs font-medium text-[#5a4a3a] bg-[#fbf5e3] px-2 py-0.5 rounded-full">{meta.skill}</span></p>
          <p className="text-sm text-gray-500 mt-0.5">{meta.how}</p>
        </div>
        <LockedButton />
      </div>
    </div>
  )
}

function GameRow({ meta, style, shade }: { meta: typeof GAMES[number]; style: GameStyle; shade: ReturnType<typeof ombre> }) {
  const tablet = useTabletConnection()
  // Teens & adults start a step harder; everything is still adjustable.
  const teen = style === 'grownup'
  const [size, setSize] = useState<TargetSize>(teen ? 'medium' : 'large')
  const [count, setCount] = useState(10)
  const [pairs, setPairs] = useState(teen ? 6 : 2)
  const [dotMode, setDotMode] = useState<'numbers' | 'letters' | 'alternating'>(teen ? 'alternating' : 'numbers')
  const [board, setBoard] = useState<'three' | 'alphabet' | 'keyboard'>(teen ? 'keyboard' : 'three')
  const [cells, setCells] = useState(teen ? 8 : 4)
  const [mazeMode, setMazeMode] = useState<'slide' | 'tap'>('slide')
  const [grid, setGrid] = useState(teen ? 5 : 4)
  const [gridMode, setGridMode] = useState<'numbers' | 'letters'>('numbers')
  const [oddGrid, setOddGrid] = useState(teen ? 6 : 4)
  const [cupCount, setCupCount] = useState(3)
  const [swaps, setSwaps] = useState(teen ? 8 : 3)
  const [speed, setSpeed] = useState<GameSpeed>(teen ? 'medium' : 'slow')
  const [findGrid, setFindGrid] = useState(teen ? 8 : 5)
  const [findTargets, setFindTargets] = useState(teen ? 8 : 4)
  const [patGrid, setPatGrid] = useState(teen ? 4 : 3)
  const [patSquares, setPatSquares] = useState(teen ? 5 : 2)
  const [spotGrid, setSpotGrid] = useState(teen ? 5 : 3)
  const [rounds, setRounds] = useState(5)
  const [puzzleSet, setPuzzleSet] = useState(0)
  const [startPieces, setStartPieces] = useState(teen ? 3 : 2)
  const [matchSet, setMatchSet] = useState(0)
  const [scenario, setScenario] = useState('snow')
  const [wrongCount, setWrongCount] = useState(0)
  const [matchCount, setMatchCount] = useState(teen ? 5 : 3)
  const [playing, setPlaying] = useState<BrainBreak | null>(null)
  const [sent, setSent] = useState(false)
  const [sentLevels, setSentLevels] = useState(false)
  const [showCustom, setShowCustom] = useState(false)
  // Level ladder: starts where this device left off.
  const levelCount = levelsFor(meta.key, style).length
  const [startLevel, setStartLevel] = useState(0)
  useEffect(() => { setStartLevel(savedLevel(meta.key, style)) }, [meta.key, style])
  const levelsGame: BrainBreak = { type: 'levels', game: meta.key, style, start: startLevel }

  function build(): BrainBreak {
    switch (meta.key) {
      case 'match': return { type: 'match', pairs: MATCH_SETS[matchSet].pairs.slice(0, matchCount) }
      case 'dressup': return { type: 'dressup', scenario, distractors: wrongCount }
      case 'cardmatch': return { type: 'cardmatch', pairs, style }
      case 'bubbles': return { type: 'bubbles', count, size, style }
      case 'maze': return { type: 'maze', cells, mode: mazeMode, style }
      case 'leftright': return { type: 'leftright', count, size, style }
      case 'dots': return { type: 'dots', count, size, mode: dotMode }
      case 'findletter': return { type: 'findletter', count, board }
      case 'numbergrid': return { type: 'numbergrid', grid, mode: gridMode }
      case 'oddone': return { type: 'oddone', grid: oddGrid, rounds: count, style }
      case 'cups': return { type: 'cups', cups: cupCount, swaps, speed, rounds, style }
      case 'findall': return { type: 'findall', grid: findGrid, targets: findTargets, style }
      case 'pattern': return { type: 'pattern', grid: patGrid, squares: patSquares, rounds }
      case 'spotdiff': return { type: 'spotdiff', grid: spotGrid, rounds, style }
      // Three levels, a new picture each: 4, 4, 9 pieces — or 9, 9, 9.
      case 'findit': case 'balloons': case 'fireflies': case 'trackball': case 'lettertrail':
      case 'updown': case 'clock': case 'shadow': case 'bigwordsearch': case 'fish': case 'hoop': case 'gopher': return levelsGame
      case 'puzzle': return {
        type: 'puzzle', ghost: true,
        levels: PUZZLE_SETS[puzzleSet].emoji.map((e, i) => ({ grid: startPieces === 2 ? [2, 2, 3][i] : 3, scene: simpleScene(e, i) })),
      }
    }
  }

  const counts = meta.key === 'dots' ? [6, 8, 10, 16] : [5, 10, 15, 20]
  const showCount = ['bubbles', 'leftright', 'dots', 'findletter', 'oddone'].includes(meta.key)

  return (
    <div className="border border-gray-200 rounded-2xl p-4 space-y-3 bg-white" style={{ borderLeft: `8px solid ${shade.backgroundColor}` }}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <p className="font-bold text-gray-900">
            {(teen && GROWNUP_ICON[meta.key]) || meta.emoji} {meta.name}
            <span className="ml-2 text-xs font-medium text-[#5a4a3a] bg-[#fbf5e3] px-2 py-0.5 rounded-full">{meta.skill}</span>
            <span className="ml-1 text-xs font-medium text-gray-600 bg-gray-100 px-2 py-0.5 rounded-full">{meta.ages}</span>
          </p>
          <p className="text-sm text-gray-500 mt-0.5">{meta.how}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button type="button" onClick={() => setPlaying(levelsGame)} style={shade} className="border-2 px-4 py-2 rounded-lg text-sm font-semibold hover:brightness-110 transition">
            ▶ Play levels{startLevel > 0 ? ` (from ${startLevel + 1})` : ''}
          </button>
          {tablet.code && (
            <button type="button" onClick={() => { tablet.sendGame(levelsGame); setSentLevels(true); setTimeout(() => setSentLevels(false), 1500) }}
              className="bg-white text-[#5a4a3a] border-2 border-[#e8d79f] px-4 py-2 rounded-lg text-sm font-semibold hover:bg-[#f0ede8]">
              {sentLevels ? '✓ Sent' : '📲 Send levels to tablet'}
            </button>
          )}
        </div>
      </div>
      {levelCount > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-semibold text-gray-500 w-14">Start at</span>
          {Array.from({ length: levelCount }, (_, i) => (
            <button key={i} type="button" onClick={() => setStartLevel(i)}
              className={`w-8 h-8 rounded-full text-xs font-bold border-2 ${startLevel === i ? 'bg-[#2a1f17] text-white border-[#a08060]' : 'bg-white border-gray-200 text-gray-600'}`}>{i + 1}</button>
          ))}
        </div>
      )}
      {!LEVELS_ONLY.includes(meta.key) && <button type="button" onClick={() => setShowCustom(v => !v)} className="text-xs text-gray-500 underline">
        {showCustom ? 'Hide custom settings' : 'Custom settings'}
      </button>}
      {showCustom && (
      <div className="space-y-2 border-t border-gray-100 pt-3">
        <div className="flex gap-2">
          <button type="button" onClick={() => setPlaying(build())} className="bg-white text-[#5a4a3a] border-2 border-[#e8d79f] px-3 py-1.5 rounded-lg text-sm font-semibold">▶ Play with these settings</button>
          {tablet.code && (
            <button type="button" onClick={() => { tablet.sendGame(build()); setSent(true); setTimeout(() => setSent(false), 1500) }}
              className="bg-white text-[#5a4a3a] border-2 border-[#e8d79f] px-3 py-1.5 rounded-lg text-sm font-semibold">{sent ? '✓ Sent' : '📲 Send these to tablet'}</button>
          )}
        </div>
        {meta.key === 'cardmatch' && (
          <Choice label="Cards" value={pairs} onChange={setPairs}
            options={[2, 3, 4, 6, 8, 10].map(p => ({ v: p, label: `${p * 2}${p === 2 ? ' (ages 6–8 start)' : ''}` }))} />
        )}
        {meta.key === 'maze' && (
          <>
            <Choice label="Mode" value={mazeMode} onChange={setMazeMode} options={[{ v: 'slide', label: 'Slide the star' }, { v: 'tap', label: 'Tap the path' }]} />
            <Choice label="Maze" value={cells} onChange={setCells} options={[{ v: 3, label: 'Tiny (3×3)' }, { v: 4, label: 'Small (4×4)' }, { v: 6, label: 'Medium (6×6)' }, { v: 8, label: 'Large (8×8)' }, { v: 10, label: 'Expert (10×10)' }]} />
          </>
        )}
        {['bubbles', 'leftright', 'dots'].includes(meta.key) && <Choice label="Size" value={size} onChange={setSize} options={SIZES} />}
        {meta.key === 'dots' && <Choice label="Use" value={dotMode} onChange={setDotMode} options={[{ v: 'numbers', label: '1, 2, 3' }, { v: 'letters', label: 'A, B, C' }, { v: 'alternating', label: '1, A, 2, B (teens & adults)' }]} />}
        {meta.key === 'findletter' && <Choice label="Board" value={board} onChange={setBoard} options={[{ v: 'three', label: '3-board' }, { v: 'alphabet', label: '26-board' }, { v: 'keyboard', label: 'Keyboard' }]} />}
        {meta.key === 'numbergrid' && (
          <>
            <Choice label="Grid" value={grid} onChange={setGrid} options={[{ v: 3, label: '3×3 (1–9)' }, { v: 4, label: '4×4 (1–16)' }, { v: 5, label: '5×5 (1–25)' }]} />
            <Choice label="Use" value={gridMode} onChange={setGridMode} options={[{ v: 'numbers', label: 'Numbers' }, { v: 'letters', label: 'Letters' }]} />
          </>
        )}
        {meta.key === 'oddone' && <Choice label="Grid" value={oddGrid} onChange={setOddGrid} options={[3, 4, 5, 6, 8].map(g => ({ v: g, label: `${g}×${g}` }))} />}
        {meta.key === 'cups' && (
          <>
            <Choice label="Cups" value={cupCount} onChange={setCupCount} options={[3, 4, 5].map(c => ({ v: c, label: String(c) }))} />
            <Choice label="Swaps" value={swaps} onChange={setSwaps} options={[2, 3, 5, 8, 12].map(c => ({ v: c, label: String(c) }))} />
            <Choice label="Speed" value={speed} onChange={setSpeed} options={[{ v: 'slow', label: 'Slow' }, { v: 'medium', label: 'Medium' }, { v: 'fast', label: 'Fast' }]} />
          </>
        )}
        {meta.key === 'findall' && (
          <>
            <Choice label="Grid" value={findGrid} onChange={setFindGrid} options={[4, 5, 6, 8, 10].map(g => ({ v: g, label: `${g}×${g}` }))} />
            <Choice label="Find" value={findTargets} onChange={setFindTargets} options={[3, 4, 6, 8, 12].map(c => ({ v: c, label: String(c) }))} />
          </>
        )}
        {meta.key === 'pattern' && (
          <>
            <Choice label="Grid" value={patGrid} onChange={setPatGrid} options={[3, 4, 5].map(g => ({ v: g, label: `${g}×${g}` }))} />
            <Choice label="Squares" value={patSquares} onChange={setPatSquares} options={[2, 3, 4, 5, 7].map(c => ({ v: c, label: String(c) }))} />
          </>
        )}
        {meta.key === 'dressup' && (
          <>
            <Choice label="Outing" value={scenario} onChange={setScenario} options={Object.entries(DRESSUP_SCENARIOS).map(([k, v]) => ({ v: k, label: `${v.emoji} ${v.title}` }))} />
            <Choice label="Wrong" value={wrongCount} onChange={setWrongCount} options={[0, 1, 2, 3].map(c => ({ v: c, label: c === 0 ? 'None' : String(c) }))} />
          </>
        )}
        {meta.key === 'match' && (
          <>
            <Choice label="Pictures" value={matchSet} onChange={setMatchSet} options={MATCH_SETS.map((m, i) => ({ v: i, label: m.label }))} />
            <Choice label="Pairs" value={matchCount} onChange={setMatchCount} options={[3, 4, 5].map(c => ({ v: c, label: String(c) }))} />
          </>
        )}
        {meta.key === 'puzzle' && (
          <>
            <Choice label="Pictures" value={puzzleSet} onChange={setPuzzleSet} options={PUZZLE_SETS.map((p, i) => ({ v: i, label: p.label }))} />
            <Choice label="Pieces" value={startPieces} onChange={setStartPieces} options={[{ v: 2, label: '4 → 4 → 9' }, { v: 3, label: '9 → 9 → 9' }]} />
          </>
        )}
        {meta.key === 'spotdiff' && <Choice label="Grid" value={spotGrid} onChange={setSpotGrid} options={[3, 4, 5, 6].map(g => ({ v: g, label: `${g}×${g}` }))} />}
        {['cups', 'pattern', 'spotdiff'].includes(meta.key) && <Choice label="Rounds" value={rounds} onChange={setRounds} options={[3, 5, 8, 10].map(c => ({ v: c, label: String(c) }))} />}
        {showCount && <Choice label={meta.key === 'dots' ? 'Dots' : meta.key === 'oddone' ? 'Rounds' : 'Turns'} value={count} onChange={setCount} options={counts.map(c => ({ v: c, label: String(c) }))} />}
      </div>
      )}
      {playing && <BrainBreakOverlay game={playing} onClose={() => { setPlaying(null); setStartLevel(savedLevel(meta.key, style)) }} />}
    </div>
  )
}

export default function OcularMotorLibrary({ fullAccess = true }: { fullAccess?: boolean }) {
  // Kids: playful emoji and gentle starting settings. Teens & adults: plain
  // shapes and letters, harder starting settings, teen/adult games first.
  const [style, setStyle] = useState<GameStyle>('playful')
  const teen = style === 'grownup'
  const sorted = teen ? [...GAMES].sort((a, b) => Number(b.ages === 'Teens & adults') - Number(a.ages === 'Teens & adults')) : GAMES
  // The free game goes first for visitors without a subscription.
  const games = fullAccess ? sorted : [...sorted].sort((a, b) => Number(b.key === FREE_OCULAR_GAME) - Number(a.key === FREE_OCULAR_GAME))
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap bg-gray-50 rounded-xl px-4 py-3">
        <span className="text-sm font-semibold text-gray-700">Age group:</span>
        <button type="button" onClick={() => setStyle('playful')} className={`px-3 py-1.5 rounded-lg text-sm border-2 ${!teen ? 'bg-[#2a1f17] text-white border-[#a08060]' : 'bg-white border-gray-300'}`}>🐸 Kids</button>
        <button type="button" onClick={() => setStyle('grownup')} className={`px-3 py-1.5 rounded-lg text-sm border-2 ${teen ? 'bg-[#2a1f17] text-white border-[#a08060]' : 'bg-white border-gray-300'}`}>🔵 Teens & adults</button>
        <p className="w-full text-xs text-gray-500">
          {teen
            ? 'Teens & adults: plain shapes and letters instead of animals, harder starting settings, and the teen & adult games first.'
            : 'Kids: playful pictures and easy starting settings (large targets, small mazes, 4 cards).'}
        </p>
      </div>
      <ColoringLibraryRow style={style} fullAccess={fullAccess} />
      {games.map((g, i) => fullAccess || g.key === FREE_OCULAR_GAME
        ? <GameRow key={`${g.key}-${style}`} meta={g} style={style} shade={ombre(i, games.length)} />
        : <LockedGameRow key={`${g.key}-${style}`} meta={g} shade={ombre(i, games.length)} />)}
    </div>
  )
}
