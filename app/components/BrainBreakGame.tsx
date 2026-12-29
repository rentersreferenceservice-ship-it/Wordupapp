'use client'

import { track } from '@/lib/track'
import { GameInfoContext, useSignalComplete } from './gameComplete'
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { playCorrect, playWin, playWrong } from './sounds'
import type { BrainBreak } from '@/lib/types'
import EyeHandGameView from './EyeHandGames'
import DressUp from './DressUp'
import CalmTool from './CalmTools'
import FingerPaint from './FingerPaint'
import dynamic from 'next/dynamic'

// LevelRunner renders BrainBreakGame itself, so load it lazily (no import cycle).
const LevelRunnerLazy = dynamic(() => import('./LevelRunner'), { ssr: false })

// VAKT sensory-break games. Built for spellers: big targets, no timers, no
// penalties beyond the game itself. Anything that can be dragged can also be
// done by tapping, for spellers who can't drag yet.

export const BRAIN_BREAK_NAMES: Record<BrainBreak['type'], string> = {
  hangman: 'Word Guess',
  match: 'Picture Match',
  wordsearch: 'Word Search',
  tictactoe: 'Tic-Tac-Toe',
  calm: 'Calm Corner',
  bubbles: 'Pop the Bubbles',
  followstar: 'Follow the Star',
  leftright: 'Left–Right Jump',
  dots: 'Connect the Dots',
  findletter: 'Find the Letter',
  cardmatch: 'Card Match',
  maze: 'Star Maze',
  numbergrid: 'Number Grid',
  oddone: 'Odd One Out',
  cups: 'Cup Shuffle',
  findall: 'Find Them All',
  pattern: 'Copy the Pattern',
  spotdiff: 'Spot the Difference',
  reachpoke: 'Reach & Poke',
  chase: 'Chase It',
  paint: 'Coloring Page',
  balloons: 'Balloon Float',
  fireflies: 'Fireflies',
  lettertrail: 'Letter Trail',
  trackball: 'Track the Ball',
  shrink: 'Big to Small',
  copytaps: 'Copy My Taps',
  coloring: 'Coloring Page',
  findit: 'Find It',
  puzzle: 'Picture Puzzle',
  levels: 'Levels',
  dressup: 'Dress for the Day',
  updown: 'Up–Down & Diagonal Jump',
  clock: 'Around the Clock',
  shadow: 'Shadow Match',
  fish: 'Catch the Fish',
  hoop: 'Shoot the Hoop',
  gopher: 'Gopher Bonk',
  trace: 'Trace the Path',
  sort: 'Drag and Sort',
  checkers: 'Checkers',
  chess: 'Chess',
  bingo: 'Bingo',
  ispy: 'I Spy',
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

function shuffle<T>(items: T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function Done({ text }: { text: string }) {
  useSignalComplete()
  useEffect(() => { playWin() }, [])
  return <p className="text-center text-2xl font-bold text-green-600 mt-4">{text}</p>
}

// ── Word Guess: guess the word one letter at a time ─────────────────────
// Kept simple for spellers: clear directions, a set number of chances, and
// levels. Spell the word before the chances run out to go to the next
// level; run out and that same word starts over (the answer isn't shown).
const CHANCES = 6

function WordGuess({ word, hint, more }: { word: string; hint: string; more?: { word: string; hint: string }[] }) {
  const levels = [{ word, hint }, ...(more ?? [])]
  const [level, setLevel] = useState(0)
  const [guessed, setGuessed] = useState<string[]>([])
  const target = levels[level].word.toUpperCase()
  const misses = guessed.filter(l => !target.includes(l)).length
  const left = CHANCES - misses
  const won = target.split('').every(l => !/[A-Z]/.test(l) || guessed.includes(l))
  const lost = left <= 0
  const over = won || lost
  const lastLevel = level === levels.length - 1

  function guess(l: string) {
    if (over || guessed.includes(l)) return
    if (target.includes(l)) playCorrect(); else playWrong()
    setGuessed(g => [...g, l])
  }

  return (
    <div className="space-y-4">
      {levels.length > 1 && <p className="text-center text-sm font-bold text-purple-700">Level {level + 1} of {levels.length}</p>}
      <p className="text-center text-lg font-semibold text-gray-800">Guess the word. Tap one letter at a time.</p>
      <p className="text-center text-gray-600"><b>Clue:</b> {levels[level].hint}</p>
      <div className="text-center">
        <p className="text-4xl tracking-widest" aria-hidden>
          {'🎈'.repeat(Math.max(0, left))}<span className="opacity-20">{'🎈'.repeat(Math.min(CHANCES, misses))}</span>
        </p>
        <p className="text-base font-semibold text-gray-700 mt-1">{Math.max(0, left)} {left === 1 ? 'chance' : 'chances'} left</p>
      </div>
      <div className="flex justify-center gap-2 flex-wrap">
        {target.split('').map((l, i) => (
          <span key={i} className="w-10 h-12 sm:w-12 sm:h-14 border-b-4 border-gray-700 text-3xl font-bold flex items-end justify-center">
            {guessed.includes(l) || !/[A-Z]/.test(l) ? l : ''}
          </span>
        ))}
      </div>

      {won && lastLevel && <Done text={`🎉 You got it — ${target}!`} />}
      {won && !lastLevel && (
        <div className="text-center space-y-2">
          <p className="text-2xl font-bold text-green-600">🎉 You got it — {target}!</p>
          <button type="button" onClick={() => { setLevel(v => v + 1); setGuessed([]) }}
            className="px-6 py-3 rounded-xl bg-purple-600 text-white text-lg font-semibold">Go to Level {level + 2} →</button>
        </div>
      )}
      {lost && (
        <div className="text-center space-y-2">
          <p className="text-xl font-semibold text-gray-700">Out of chances. Let&apos;s try this word again!</p>
          <button type="button" onClick={() => setGuessed([])}
            className="px-6 py-3 rounded-xl bg-blue-600 text-white text-lg font-semibold">↻ Try again</button>
        </div>
      )}

      {!over && (
        <div className="grid grid-cols-7 gap-2 max-w-lg mx-auto">
          {ALPHABET.map(l => {
            const used = guessed.includes(l)
            return (
              <button
                key={l}
                type="button"
                disabled={used}
                onClick={() => guess(l)}
                className={`h-12 sm:h-14 rounded-xl text-xl font-bold border-2 transition-colors ${
                  !used ? 'bg-white border-gray-300 hover:bg-blue-50' : target.includes(l) ? 'bg-green-100 border-green-400 text-green-700' : 'bg-gray-100 border-gray-200 text-gray-300'
                }`}
              >
                {l}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── Picture Match: tap a picture, then its partner ───────────────────────
// Tap a picture, then its partner — or drag a line from one to the other
// (like drawing a line on a worksheet). Matched pairs stay joined by a line.
function PictureMatch({ pairs }: { pairs: { a: string; aLabel: string; b: string; bLabel: string }[] }) {
  const right = useMemo(() => shuffle(pairs.map((p, i) => ({ ...p, i }))), [pairs])
  const [picked, setPicked] = useState<number | null>(null)
  const [matched, setMatched] = useState<number[]>([])
  const [wrong, setWrong] = useState<number | null>(null)
  const [lines, setLines] = useState<{ x1: number; y1: number; x2: number; y2: number }[]>([])
  const [live, setLive] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const leftRefs = useRef<(HTMLButtonElement | null)[]>([])
  const rightRefs = useRef<Record<number, HTMLButtonElement | null>>({})
  const drag = useRef<{ from: number; moved: boolean; sx: number; sy: number } | null>(null)
  const justDragged = useRef(false)
  const done = matched.length === pairs.length

  // Edge-center points of a card, relative to the game box.
  function anchor(el: HTMLElement | null | undefined, side: 'left' | 'right') {
    const box = boxRef.current?.getBoundingClientRect()
    const r = el?.getBoundingClientRect()
    if (!box || !r) return null
    return { x: (side === 'right' ? r.right : r.left) - box.left, y: r.top + r.height / 2 - box.top }
  }

  const drawMatched = () => {
    setLines(matched.flatMap(i => {
      const a = anchor(leftRefs.current[i], 'right'), b = anchor(rightRefs.current[i], 'left')
      return a && b ? [{ x1: a.x, y1: a.y, x2: b.x, y2: b.y }] : []
    }))
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(drawMatched, [matched])
  useEffect(() => {
    window.addEventListener('resize', drawMatched)
    return () => window.removeEventListener('resize', drawMatched)
  })

  function tryMatch(i: number, from = picked) {
    if (from === null || matched.includes(i)) return
    if (from === i) { playCorrect(); setMatched(m => [...m, i]); setPicked(null) }
    else { playWrong(); setWrong(i); setTimeout(() => setWrong(null), 600) }
  }

  const card = 'w-full flex items-center gap-3 px-3 py-3 rounded-2xl border-4 text-left transition-colors'
  return (
    <div>
      <p className="text-center text-gray-500 mb-4">Draw a line from a picture on the left to the one it goes with — or tap one, then the other.</p>
      <div ref={boxRef} className="relative grid grid-cols-2 gap-x-16 gap-y-3 max-w-xl mx-auto select-none"
        onPointerMove={e => {
          const d = drag.current
          if (!d) return
          if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 8) d.moved = true
          const a = anchor(leftRefs.current[d.from], 'right'), box = boxRef.current!.getBoundingClientRect()
          if (a) setLive({ x1: a.x, y1: a.y, x2: e.clientX - box.left, y2: e.clientY - box.top })
        }}
        onPointerUp={e => {
          const d = drag.current
          drag.current = null
          setLive(null)
          if (!d?.moved) return
          justDragged.current = true
          setTimeout(() => { justDragged.current = false }, 0)
          const hit = Object.entries(rightRefs.current).find(([, el]) => {
            const r = el?.getBoundingClientRect()
            return r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
          })
          if (hit) tryMatch(Number(hit[0]), d.from)
        }}>
        <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible">
          {lines.map((l, k) => <line key={k} {...l} stroke="#16a34a" strokeWidth={5} strokeLinecap="round" />)}
          {live && <line {...live} stroke="#2563eb" strokeWidth={5} strokeLinecap="round" strokeDasharray="10 8" />}
        </svg>
        <div className="space-y-3">
          {pairs.map((p, i) => (
            <button key={i} ref={el => { leftRefs.current[i] = el }} type="button" disabled={matched.includes(i)}
              style={{ touchAction: 'none' }}
              onPointerDown={e => {
                if (matched.includes(i)) return
                setPicked(i)
                drag.current = { from: i, moved: false, sx: e.clientX, sy: e.clientY }
                boxRef.current?.setPointerCapture(e.pointerId)
              }}
              className={`${card} ${matched.includes(i) ? 'border-green-400 bg-green-50' : picked === i ? 'border-blue-500 bg-blue-50' : 'border-gray-200 bg-white'}`}>
              <span className="text-4xl">{p.a}</span><span className="text-base font-medium">{p.aLabel}</span>
            </button>
          ))}
        </div>
        <div className="space-y-3">
          {right.map(p => (
            <button key={p.i} ref={el => { rightRefs.current[p.i] = el }} type="button" disabled={matched.includes(p.i)}
              onClick={() => { if (!justDragged.current) tryMatch(p.i) }}
              className={`${card} ${matched.includes(p.i) ? 'border-green-400 bg-green-50' : wrong === p.i ? 'border-red-400 bg-red-50' : 'border-gray-200 bg-white'}`}>
              <span className="text-4xl">{p.b}</span><span className="text-base font-medium">{p.bLabel}</span>
            </button>
          ))}
        </div>
      </div>
      {done && <Done text="🎉 All matched!" />}
    </div>
  )
}

// ── Word Search: tap the first letter, then the last letter ──────────────
type Cell = [number, number]

function buildGrid(words: string[], size: number): { grid: string[][]; placed: { word: string; cells: Cell[] }[] } {
  for (let attempt = 0; attempt < 50; attempt++) {
    const grid: string[][] = Array.from({ length: size }, () => Array(size).fill(''))
    const placed: { word: string; cells: Cell[] }[] = []
    let ok = true
    for (const word of [...words].sort((a, b) => b.length - a.length)) {
      let done = false
      for (let tries = 0; tries < 200 && !done; tries++) {
        const horizontal = Math.random() < 0.5 // only left→right or top→down: easier to spot
        const r = Math.floor(Math.random() * (horizontal ? size : size - word.length + 1))
        const c = Math.floor(Math.random() * (horizontal ? size - word.length + 1 : size))
        if (r < 0 || c < 0) continue
        const cells: Cell[] = word.split('').map((_, k) => (horizontal ? [r, c + k] : [r + k, c]))
        if (cells.every(([y, x], k) => grid[y][x] === '' || grid[y][x] === word[k])) {
          cells.forEach(([y, x], k) => { grid[y][x] = word[k] })
          placed.push({ word, cells })
          done = true
        }
      }
      if (!done) { ok = false; break }
    }
    if (!ok) continue
    for (const row of grid) for (let x = 0; x < size; x++) if (!row[x]) row[x] = ALPHABET[Math.floor(Math.random() * 26)]
    return { grid, placed }
  }
  return { grid: [], placed: [] }
}

function WordSearch({ words, size }: { words: string[]; size: number }) {
  const list = useMemo(() => words.map(w => w.toUpperCase()).filter(w => w.length <= size), [words, size])
  const { grid, placed } = useMemo(() => buildGrid(list, size), [list, size])
  const [start, setStart] = useState<Cell | null>(null)
  const [found, setFound] = useState<string[]>([])
  const [miss, setMiss] = useState(false)
  const foundCells = new Set(placed.filter(p => found.includes(p.word)).flatMap(p => p.cells.map(([y, x]) => `${y},${x}`)))
  const done = placed.length > 0 && found.length === placed.length

  function tap(y: number, x: number) {
    if (!start) { setStart([y, x]); return }
    const [y0, x0] = start
    setStart(null)
    const hit = placed.find(p => {
      const a = p.cells[0], b = p.cells[p.cells.length - 1]
      return (a[0] === y0 && a[1] === x0 && b[0] === y && b[1] === x) || (b[0] === y0 && b[1] === x0 && a[0] === y && a[1] === x)
    })
    if (hit && !found.includes(hit.word)) { playCorrect(); setFound(f => [...f, hit.word]) }
    else if (!(y0 === y && x0 === x)) { playWrong(); setMiss(true); setTimeout(() => setMiss(false), 600) }
  }

  if (!grid.length) return <p className="text-center text-gray-500">Couldn&apos;t build this puzzle — try another break.</p>
  return (
    <div>
      <p className="text-center text-gray-500 mb-3">Find each word: tap its <b>first</b> letter, then its <b>last</b> letter.</p>
      <div className="flex flex-wrap justify-center gap-2 mb-4">
        {placed.map(p => (
          <span key={p.word} className={`px-3 py-1 rounded-full text-base font-semibold ${found.includes(p.word) ? 'bg-green-100 text-green-700 line-through' : 'bg-gray-100 text-gray-700'}`}>{p.word}</span>
        ))}
      </div>
      <div className={`grid gap-1 mx-auto max-w-lg ${miss ? 'animate-pulse' : ''}`} style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
        {grid.map((row, y) => row.map((l, x) => {
          const key = `${y},${x}`
          const isStart = start && start[0] === y && start[1] === x
          return (
            <button key={key} type="button" onClick={() => tap(y, x)}
              className={`aspect-square rounded-lg font-bold flex items-center justify-center border-2 ${size > 9 ? 'text-base' : size <= 7 ? 'text-3xl sm:text-4xl' : 'text-xl'} ${
                isStart ? 'bg-blue-500 text-white border-blue-500' : foundCells.has(key) ? 'bg-green-200 border-green-300' : 'bg-white border-gray-200'
              }`}>
              {l}
            </button>
          )
        }))}
      </div>
      {done && <Done text="🎉 You found them all!" />}
    </div>
  )
}

// ── Tic-Tac-Toe: speller vs. partner or vs. the computer ─────────────────
const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]
function winner(b: (string | null)[]): string | null {
  for (const [a, c, d] of LINES) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a]
  return null
}
function computerMove(b: (string | null)[]): number {
  const free = b.map((v, i) => (v ? -1 : i)).filter(i => i >= 0)
  for (const mark of ['O', 'X']) {
    for (const i of free) { const t = [...b]; t[i] = mark; if (winner(t) === mark) return i } // win, else block
  }
  if (free.includes(4)) return 4
  return free[Math.floor(Math.random() * free.length)]
}

function TicTacToe({ x, o }: { x: string; o: string }) {
  const [board, setBoard] = useState<(string | null)[]>(Array(9).fill(null))
  const [vsComputer, setVsComputer] = useState(true)
  const w = winner(board)
  const full = board.every(Boolean)
  const xTurn = board.filter(Boolean).length % 2 === 0

  function tap(i: number) {
    if (board[i] || w) return
    const next = [...board]
    next[i] = xTurn ? 'X' : 'O'
    if (vsComputer && xTurn && !winner(next) && next.some(v => !v)) next[computerMove(next)] = 'O'
    setBoard(next)
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-center gap-2">
        <button type="button" onClick={() => { setVsComputer(true); setBoard(Array(9).fill(null)) }} className={`px-3 py-1.5 rounded-lg text-sm border-2 ${vsComputer ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-gray-300'}`}>Play the computer</button>
        <button type="button" onClick={() => { setVsComputer(false); setBoard(Array(9).fill(null)) }} className={`px-3 py-1.5 rounded-lg text-sm border-2 ${!vsComputer ? 'bg-blue-600 text-white border-blue-600' : 'bg-white border-gray-300'}`}>Take turns with a partner</button>
      </div>
      <p className="text-center text-gray-500">{w ? '' : full ? '' : vsComputer ? `You are ${x}` : `${xTurn ? x : o}'s turn`}</p>
      <div className="grid grid-cols-3 gap-2 w-72 sm:w-80 mx-auto">
        {board.map((v, i) => (
          <button key={i} type="button" onClick={() => tap(i)} className="aspect-square rounded-2xl border-4 border-gray-300 bg-white text-6xl flex items-center justify-center hover:bg-blue-50">
            {v === 'X' ? x : v === 'O' ? o : ''}
          </button>
        ))}
      </div>
      {(w || full) && (
        <div className="text-center space-y-2">
          <p className="text-2xl font-bold text-green-600">{w ? `${w === 'X' ? x : o} wins!` : "It's a tie!"}</p>
          <button type="button" onClick={() => setBoard(Array(9).fill(null))} className="px-4 py-2 rounded-xl bg-blue-600 text-white font-semibold">Play again</button>
        </div>
      )}
    </div>
  )
}

export default function BrainBreakGame({ game }: { game: BrainBreak }) {
  // Inside a level ladder the runner already says which game and level this is.
  const outer = useContext(GameInfoContext)
  return (
    <GameInfoContext.Provider value={outer ?? { game: game.type }}>
      <GameView game={game} />
    </GameInfoContext.Provider>
  )
}

function GameView({ game }: { game: BrainBreak }) {
  useEffect(() => { if (game.type !== 'paint') track('game', game.type) }, [game.type])
  switch (game.type) {
    case 'paint': return <FingerPaint imageUrl={game.imageUrl} title={game.title} />
    case 'hangman': return <WordGuess word={game.word} hint={game.hint} more={game.more} />
    case 'match': return <PictureMatch pairs={game.pairs} />
    case 'wordsearch': return <WordSearch words={game.words} size={game.size} />
    case 'tictactoe': return <TicTacToe x={game.x} o={game.o} />
    case 'calm': return <CalmTool tool={game.tool} />
    case 'dressup': return <DressUp scenario={game.scenario} distractors={game.distractors} />
    case 'levels': return <LevelRunnerLazy game={game.game} style={game.style} start={game.start} />
    default: return <EyeHandGameView game={game} />
  }
}
