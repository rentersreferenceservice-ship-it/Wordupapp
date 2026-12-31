'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { GameSpeed, GameStyle, TargetSize } from '@/lib/types'
import { useSignalComplete } from './gameComplete'
import { playCorrect, playNote, playPop, playWin, playWrong } from './sounds'

// More eye-hand and motor-planning games: Balloon Float, Fireflies, Letter
// Trail, Track the Ball, Big to Small, Copy My Taps, Coloring Pages and
// Find It. Same rules as the other games: big targets, tap to play, gentle
// sounds, no penalties beyond the game itself.

const TARGET_PX: Record<TargetSize, number> = { small: 64, medium: 96, large: 136 }
const area = 'relative w-full h-[62vh] min-h-[360px] rounded-2xl border-2 overflow-hidden select-none'

function Done({ text, score }: { text: string; score?: { score: number; total: number } }) {
  useSignalComplete(score)
  useEffect(() => { playWin() }, [])
  return <p className="text-center text-2xl font-bold text-green-600 mt-4">{text}</p>
}

function Say({ children }: { children: React.ReactNode }) {
  return <p className="text-center text-lg font-semibold text-gray-800 mb-2">{children}</p>
}

const pickRandom = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]
function shuffle<T>(items: readonly T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

// n spots (in %) spread out so they don't sit on top of each other.
function spread(n: number, minDist: number): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = []
  for (let i = 0; i < n; i++) {
    let p = { x: 50, y: 50 }
    for (let t = 0; t < 80; t++) {
      p = { x: 8 + Math.random() * 84, y: 10 + Math.random() * 80 }
      if (pts.every(q => Math.hypot(q.x - p.x, q.y - p.y) >= minDist)) break
    }
    pts.push(p)
  }
  return pts
}

// ── Balloon Float: tap each balloon before it floats away ────────────────
const FLOAT_SECONDS: Record<GameSpeed, number> = { slow: 7, medium: 5, fast: 3.5 }

export function BalloonFloat({ count, speed, size, style }: { count: number; speed: GameSpeed; size: TargetSize; style?: GameStyle }) {
  const px = TARGET_PX[size]
  const [n, setN] = useState(0)
  const [caught, setCaught] = useState(0)
  const [up, setUp] = useState(false)
  const [frozenTop, setFrozenTop] = useState<string | null>(null)
  const ref = useRef<HTMLButtonElement>(null)
  const x = useMemo(() => 10 + Math.random() * 80, [n]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setUp(false); setFrozenTop(null)
    let r2 = 0
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setUp(true)) })
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2) }
  }, [n])

  function tap() {
    if (frozenTop || !ref.current) return
    playPop()
    setFrozenTop(getComputedStyle(ref.current).top)
    setCaught(c => c + 1)
    setTimeout(() => setN(v => v + 1), 380)
  }

  if (n >= count) return <Done text={`🎉 You caught ${caught} of ${count} balloons!`} score={{ score: caught, total: count }} />
  return (
    <div>
      <Say>Tap each {style === 'grownup' ? 'circle' : 'balloon'} before it floats away!</Say>
      <p className="text-center text-gray-500 mb-2">Caught: {caught} · Balloon {n + 1} of {count}</p>
      <div className={`${area} bg-sky-100 border-sky-200`}>
        <button
          key={n}
          ref={ref}
          type="button"
          onClick={tap}
          onTransitionEnd={() => { if (!frozenTop) setN(v => v + 1) }}
          aria-label="balloon"
          className="absolute flex items-center justify-center"
          style={{
            left: `${x}%`, width: px, height: px * 1.2, fontSize: px * 0.85, transform: 'translateX(-50%)',
            top: frozenTop ?? (up ? `-${px * 1.3}px` : '100%'),
            transition: frozenTop ? 'opacity 0.35s, transform 0.35s' : up ? `top ${FLOAT_SECONDS[speed]}s linear` : 'none',
            opacity: frozenTop ? 0 : 1,
          }}
        >
          {frozenTop ? '💥' : style === 'grownup' ? '🔵' : '🎈'}
        </button>
      </div>
    </div>
  )
}

// ── Fireflies: watch where they light up, then tap them in order ─────────
export function Fireflies({ spots, length, glowMs, rounds }: { spots: number; length: number; glowMs: number; rounds: number }) {
  const [round, setRound] = useState(0)
  const [replay, setReplay] = useState(0)
  const board = useMemo(() => {
    const pos = spread(spots, 20)
    return { pos, seq: shuffle(pos.map((_, i) => i)).slice(0, length) }
  }, [round, spots, length]) // eslint-disable-line react-hooks/exhaustive-deps
  const [phase, setPhase] = useState<'show' | 'tap' | 'good'>('show')
  const [lit, setLit] = useState<number | null>(null)
  const [step, setStep] = useState(0)
  const [wrong, setWrong] = useState<number | null>(null)

  useEffect(() => {
    if (round >= rounds) return
    setPhase('show'); setStep(0); setLit(null)
    const timers: ReturnType<typeof setTimeout>[] = []
    const gap = 350
    board.seq.forEach((s, i) => {
      timers.push(setTimeout(() => setLit(s), 900 + i * (glowMs + gap)))
      timers.push(setTimeout(() => setLit(null), 900 + i * (glowMs + gap) + glowMs))
    })
    timers.push(setTimeout(() => setPhase('tap'), 900 + board.seq.length * (glowMs + gap)))
    return () => timers.forEach(clearTimeout)
  }, [board, replay, glowMs, round, rounds])

  function tap(i: number) {
    if (phase !== 'tap') return
    if (i === board.seq[step]) {
      playCorrect()
      if (step + 1 === board.seq.length) { setPhase('good'); setStep(step + 1); setTimeout(() => setRound(r => r + 1), 1000) }
      else setStep(step + 1)
    } else {
      playWrong(); setWrong(i)
      setTimeout(() => { setWrong(null); setReplay(r => r + 1) }, 900)
    }
  }

  if (round >= rounds) return <Done text="🎉 Great watching — you found the fireflies!" />
  const tapped = board.seq.slice(0, step)
  return (
    <div>
      <Say>{phase === 'show' ? `Watch where the firefl${length > 1 ? 'ies light' : 'y lights'} up…` : phase === 'tap' ? (length > 1 ? 'Now tap them in the same order.' : 'Now tap where it lit up.') : '🎉 You got it!'}</Say>
      <p className="text-center text-gray-500 mb-2">{round + 1} of {rounds}</p>
      <div className={`${area} bg-indigo-950 border-indigo-900`}>
        {board.pos.map((p, i) => {
          const on = lit === i, done = tapped.includes(i)
          return (
            <button key={i} type="button" onClick={() => tap(i)} aria-label="firefly"
              className="absolute rounded-full flex items-center justify-center"
              style={{ left: `${p.x}%`, top: `${p.y}%`, width: 96, height: 96, transform: 'translate(-50%, -50%)' }}>
              <span className="block rounded-full transition-all duration-200" style={{
                width: on || done ? 52 : 18, height: on || done ? 52 : 18,
                background: wrong === i ? '#f87171' : done ? '#86efac' : on ? '#fde047' : '#a5b4fc',
                opacity: on || done || wrong === i ? 1 : 0.35,
                boxShadow: on ? '0 0 40px 18px rgba(253,224,71,0.75)' : done ? '0 0 24px 8px rgba(134,239,172,0.6)' : 'none',
              }} />
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ── Letter Trail: the word's letters are scattered — tap them in order ───
const TRAIL_WORDS: Record<number, string[]> = {
  3: ['CAT', 'SUN', 'DOG', 'HAT', 'BUS', 'CUP', 'PIG', 'BED', 'FOX', 'JAM', 'MAP', 'OWL'],
  4: ['FROG', 'LAMP', 'KITE', 'MOON', 'STAR', 'FISH', 'BIRD', 'CAKE', 'DUCK', 'SHIP', 'TREE', 'BOOK'],
  5: ['PLANT', 'TRAIN', 'BEACH', 'CLOUD', 'TIGER', 'APPLE', 'HOUSE', 'MUSIC', 'HORSE', 'BREAD', 'SNAKE', 'CHAIR'],
  6: ['GARDEN', 'ROCKET', 'PLANET', 'BASKET', 'CASTLE', 'FOREST', 'TURTLE', 'WINTER', 'MONKEY', 'BRIDGE', 'CANDLE', 'PUZZLE'],
  7: ['BLANKET', 'RAINBOW', 'DOLPHIN', 'PENGUIN', 'KITCHEN', 'PICTURE', 'MORNING', 'THUNDER', 'LIBRARY', 'VOLCANO', 'BICYCLE', 'PUMPKIN'],
  8: ['ELEPHANT', 'DINOSAUR', 'SANDWICH', 'MOUNTAIN', 'UMBRELLA', 'BIRTHDAY', 'SUNSHINE', 'FOOTBALL', 'KANGAROO', 'NOTEBOOK', 'SNOWBALL', 'TREASURE'],
  9: ['BUTTERFLY', 'CHOCOLATE', 'ASTRONAUT', 'BLUEBERRY', 'CROCODILE', 'TELEPHONE', 'SNOWFLAKE', 'WATERFALL', 'PINEAPPLE', 'NEWSPAPER', 'SUNFLOWER', 'CARPENTER'],
  10: ['WATERMELON', 'TRAMPOLINE', 'STRAWBERRY', 'BASKETBALL', 'HELICOPTER', 'PLAYGROUND', 'SKATEBOARD', 'LIGHTHOUSE', 'MICROPHONE', 'BLACKBOARD', 'FRIENDSHIP', 'TOOTHBRUSH'],
}

export function LetterTrail({ length, decoys, rounds, hide = false }: { length: number; decoys: number; rounds: number; hide?: boolean }) {
  const words = useMemo(() => shuffle(TRAIL_WORDS[length] ?? TRAIL_WORDS[4]), [length])
  const [round, setRound] = useState(0)
  const word = words[round % words.length]
  const tiles = useMemo(() => {
    const extra = shuffle('ABCDEFGHIJKLMNOPRSTUVWY'.split('').filter(l => !word.includes(l))).slice(0, decoys)
    const letters = [...word.split(''), ...extra]
    // More tiles on the board → they sit a little closer together.
    const pos = spread(letters.length, letters.length > 14 ? 12 : letters.length > 10 ? 14 : 17)
    return letters.map((l, i) => ({ id: i, l, ...pos[i] }))
  }, [word, decoys])
  const [step, setStep] = useState(0)
  const [used, setUsed] = useState<number[]>([])
  const [wrong, setWrong] = useState<number | null>(null)
  // Memory levels: the word shows for a few seconds, then only the spelled letters stay.
  const [peek, setPeek] = useState(true)
  useEffect(() => { setPeek(true); if (!hide) return; const t = setTimeout(() => setPeek(false), 2500 + word.length * 300); return () => clearTimeout(t) }, [word, hide])

  function tap(t: { id: number; l: string }) {
    if (used.includes(t.id) || step >= word.length) return
    if (t.l === word[step]) {
      playCorrect()
      setUsed(u => [...u, t.id])
      if (step + 1 === word.length) setTimeout(() => { setRound(r => r + 1); setStep(0); setUsed([]) }, 1000)
      setStep(step + 1)
    } else { playWrong(); setWrong(t.id); setTimeout(() => setWrong(null), 500) }
  }

  if (round >= rounds) return <Done text="🎉 You followed every letter trail!" />
  return (
    <div>
      <Say>{hide ? (peek ? 'Look at the word… remember it!' : 'Now spell it from memory: tap its letters in order.') : 'Spell the word: tap its letters in order.'}</Say>
      <div className="flex justify-center gap-2 mb-3">
        {word.split('').map((l, i) => (
          <span key={i} className={`${word.length > 8 ? 'w-8 h-10 text-2xl' : 'w-11 h-12 text-3xl'} rounded-lg font-bold flex items-center justify-center border-2 ${i < step ? 'bg-green-100 border-green-400 text-green-700' : i === step ? 'border-blue-500 text-gray-900' : 'border-gray-200 text-gray-400'}`}>{hide && !peek && i >= step ? '' : l}</span>
        ))}
      </div>
      <div className={`${area} bg-amber-50 border-amber-100`}>
        {tiles.map(t => (
          <button key={t.id} type="button" onClick={() => tap(t)}
            className={`absolute ${tiles.length > 14 ? 'w-14 h-14 text-2xl' : 'w-16 h-16 text-3xl'} rounded-full font-bold border-4 flex items-center justify-center transition-colors ${used.includes(t.id) ? 'bg-green-500 text-white border-green-500 opacity-40' : wrong === t.id ? 'bg-red-100 border-red-300' : 'bg-white border-gray-300 text-gray-900'}`}
            style={{ left: `${t.x}%`, top: `${t.y}%`, transform: 'translate(-50%, -50%)' }}>
            {t.l}
          </button>
        ))}
      </div>
      <p className="text-center text-gray-500 mt-2">Word {round + 1} of {rounds}</p>
    </div>
  )
}

// ── Track the Ball: tap the bouncing ball before it stops — a point each ─
const BALL_SPEED: Record<GameSpeed, number> = { slow: 170, medium: 270, fast: 400 } // px per second

export function TrackBall({ rounds, speed, size, style }: { rounds: number; speed: GameSpeed; size: TargetSize; style?: GameStyle }) {
  const px = TARGET_PX[size]
  const areaRef = useRef<HTMLDivElement>(null)
  const [round, setRound] = useState(0)
  const [points, setPoints] = useState(0)
  const [phase, setPhase] = useState<'moving' | 'caught' | 'stopped'>('moving')
  const phaseRef = useRef(phase)
  const [pos, setPos] = useState({ x: 100, y: 100 })

  useEffect(() => {
    if (round >= rounds) return
    phaseRef.current = 'moving'; setPhase('moving')
    const box = areaRef.current?.getBoundingClientRect()
    const w = (box?.width ?? 600) - px, h = (box?.height ?? 400) - px
    const angle = Math.random() * Math.PI * 2
    const s = { x: Math.random() * w, y: Math.random() * h, vx: Math.cos(angle) * BALL_SPEED[speed], vy: Math.sin(angle) * BALL_SPEED[speed] }
    const stopAt = performance.now() + 2500 + Math.random() * 2500
    let last = performance.now(), raf = 0
    const step = (now: number) => {
      if (phaseRef.current !== 'moving') return
      const dt = Math.min(0.05, (now - last) / 1000); last = now
      s.x += s.vx * dt; s.y += s.vy * dt
      if (s.x < 0) { s.x = 0; s.vx = Math.abs(s.vx) } else if (s.x > w) { s.x = w; s.vx = -Math.abs(s.vx) }
      if (s.y < 0) { s.y = 0; s.vy = Math.abs(s.vy) } else if (s.y > h) { s.y = h; s.vy = -Math.abs(s.vy) }
      setPos({ x: s.x, y: s.y })
      if (now >= stopAt) {
        phaseRef.current = 'stopped'; setPhase('stopped')
        setTimeout(() => setRound(r => r + 1), 1300)
        return
      }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [round, rounds, speed, px])

  function tap() {
    if (phaseRef.current !== 'moving') return
    playCorrect()
    phaseRef.current = 'caught'; setPhase('caught')
    setPoints(p => p + 1)
    setTimeout(() => setRound(r => r + 1), 900)
  }

  if (round >= rounds) return <Done text={`⭐ You got ${points} of ${rounds} points!`} score={{ score: points, total: rounds }} />
  return (
    <div>
      <Say>{phase === 'moving' ? 'Tap the ball before it stops!' : phase === 'caught' ? '⭐ Got it — 1 point!' : 'It stopped. Get ready for the next one…'}</Say>
      <p className="text-center text-gray-500 mb-2">⭐ Points: {points} · Ball {round + 1} of {rounds}</p>
      <div ref={areaRef} className={`${area} bg-emerald-50 border-emerald-100`}>
        <button type="button" onClick={tap} aria-label="ball"
          className={`absolute flex items-center justify-center rounded-full ${phase === 'caught' ? 'ring-8 ring-yellow-300' : ''}`}
          style={{ left: pos.x, top: pos.y, width: px, height: px, fontSize: px * 0.8, opacity: phase === 'stopped' ? 0.5 : 1 }}>
          {style === 'grownup' ? '🔴' : '⚽'}
        </button>
      </div>
    </div>
  )
}

// ── Big to Small: each target is smaller and farther out than the last ──
export function BigToSmall({ count, minPx, style }: { count: number; minPx: number; style?: GameStyle }) {
  const spots = useMemo(() => Array.from({ length: count }, (_, i) => {
    const f = count > 1 ? i / (count - 1) : 0
    const r = 4 + 40 * f, a = Math.random() * Math.PI * 2
    return {
      size: Math.round(150 - (150 - minPx) * f),
      x: Math.min(92, Math.max(8, 50 + r * Math.cos(a))),
      y: Math.min(90, Math.max(10, 50 + r * 0.95 * Math.sin(a))),
    }
  }), [count, minPx])
  const [n, setN] = useState(0)
  if (n >= count) return <Done text="🎉 Big to small — you reached them all!" />
  const s = spots[n]
  return (
    <div>
      <Say>Tap the target. Each one gets a little smaller and farther away.</Say>
      <p className="text-center text-gray-500 mb-2">{n + 1} of {count}</p>
      <div className={`${area} bg-sky-50 border-sky-100`}>
        <button key={n} type="button" onClick={() => { playCorrect(); setN(v => v + 1) }} aria-label="target"
          className="absolute rounded-full flex items-center justify-center"
          style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.size, height: s.size, transform: 'translate(-50%, -50%)', fontSize: s.size * 0.85, lineHeight: 1 }}>
          {style === 'grownup' ? '🔴' : '🎯'}
        </button>
      </div>
    </div>
  )
}

// ── Copy My Taps: pads light up in order — tap them in the same order ────
const PAD_COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#eab308', '#a855f7', '#f97316', '#ec4899', '#14b8a6', '#64748b']
const PAD_NOTES = [262, 294, 330, 349, 392, 440, 494, 523, 587]

export function CopyTaps({ pads, length, rounds }: { pads: number; length: number; rounds: number }) {
  const cols = pads === 4 ? 2 : 3
  const [round, setRound] = useState(0)
  const [replay, setReplay] = useState(0)
  const seq = useMemo(() => {
    const s: number[] = []
    while (s.length < length) { const p = Math.floor(Math.random() * pads); if (p !== s[s.length - 1]) s.push(p) }
    return s
  }, [round, pads, length]) // eslint-disable-line react-hooks/exhaustive-deps
  const [phase, setPhase] = useState<'show' | 'tap' | 'good'>('show')
  const [lit, setLit] = useState<number | null>(null)
  const [step, setStep] = useState(0)

  useEffect(() => {
    if (round >= rounds) return
    setPhase('show'); setStep(0); setLit(null)
    const timers: ReturnType<typeof setTimeout>[] = []
    seq.forEach((p, i) => {
      timers.push(setTimeout(() => { setLit(p); playNote(PAD_NOTES[p]) }, 900 + i * 850))
      timers.push(setTimeout(() => setLit(null), 900 + i * 850 + 600))
    })
    timers.push(setTimeout(() => setPhase('tap'), 900 + seq.length * 850))
    return () => timers.forEach(clearTimeout)
  }, [seq, replay, round, rounds])

  function tap(p: number) {
    if (phase !== 'tap') return
    setLit(p); setTimeout(() => setLit(l => (l === p ? null : l)), 220)
    if (p === seq[step]) {
      playNote(PAD_NOTES[p])
      if (step + 1 === seq.length) { setPhase('good'); setTimeout(() => { playCorrect(); }, 250); setTimeout(() => setRound(r => r + 1), 1100) }
      setStep(step + 1)
    } else {
      playWrong(); setPhase('show')
      setTimeout(() => setReplay(r => r + 1), 900)
    }
  }

  if (round >= rounds) return <Done text="🎉 You copied every pattern!" />
  return (
    <div>
      <Say>{phase === 'show' ? 'Watch the colors light up…' : phase === 'tap' ? 'Your turn — tap the same colors in the same order.' : '🎉 Just right!'}</Say>
      <div className="flex justify-center gap-1.5 mb-3">
        {seq.map((_, i) => <span key={i} className={`w-3 h-3 rounded-full ${i < step ? 'bg-green-500' : 'bg-gray-300'}`} />)}
      </div>
      <div className="grid gap-3 mx-auto max-w-md" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {Array.from({ length: pads }, (_, p) => (
          <button key={p} type="button" onClick={() => tap(p)} aria-label="pad"
            className="aspect-square rounded-2xl border-4 border-white shadow transition-all duration-150"
            style={{ background: PAD_COLORS[p], opacity: lit === p ? 1 : 0.45, transform: lit === p ? 'scale(1.06)' : 'none', boxShadow: lit === p ? `0 0 30px 6px ${PAD_COLORS[p]}` : undefined }} />
        ))}
      </div>
      <p className="text-center text-gray-500 mt-3">{round + 1} of {rounds}</p>
    </div>
  )
}

// ── Coloring Pages: pick a color, then tap a part of the picture ─────────
type Shape =
  | { k: 'circle'; cx: number; cy: number; r: number }
  | { k: 'ellipse'; cx: number; cy: number; rx: number; ry: number; rot?: number }
  | { k: 'rect'; x: number; y: number; w: number; h: number; r?: number }
  | { k: 'poly'; pts: string }
  | { k: 'line'; x1: number; y1: number; x2: number; y2: number } // drawn, not colored

const petals: Shape[] = Array.from({ length: 6 }, (_, i) => {
  const a = (i * 60 * Math.PI) / 180
  return { k: 'ellipse' as const, cx: 100 + 26 * Math.cos(a), cy: 78 + 26 * Math.sin(a), rx: 19, ry: 12, rot: i * 60 }
})

export const COLORING_PAGES: { key: string; name: string; emoji: string; shapes: Shape[] }[] = [
  { key: 'balloons', name: 'Balloons', emoji: '🎈', shapes: [
    { k: 'line', x1: 60, y1: 104, x2: 98, y2: 175 }, { k: 'line', x1: 100, y1: 89, x2: 100, y2: 175 }, { k: 'line', x1: 140, y1: 104, x2: 102, y2: 175 },
    { k: 'ellipse', cx: 60, cy: 70, rx: 30, ry: 35 }, { k: 'ellipse', cx: 140, cy: 70, rx: 30, ry: 35 }, { k: 'ellipse', cx: 100, cy: 55, rx: 30, ry: 35 } ] },
  { key: 'fish', name: 'Fish', emoji: '🐟', shapes: [
    { k: 'poly', pts: '48,100 10,64 10,136' }, { k: 'poly', pts: '85,66 112,34 124,70' }, { k: 'ellipse', cx: 98, cy: 100, rx: 62, ry: 40 }, { k: 'circle', cx: 132, cy: 92, r: 9 } ] },
  { key: 'icecream', name: 'Ice Cream', emoji: '🍦', shapes: [
    { k: 'poly', pts: '64,112 136,112 100,192' }, { k: 'circle', cx: 78, cy: 100, r: 24 }, { k: 'circle', cx: 122, cy: 100, r: 24 }, { k: 'circle', cx: 100, cy: 68, r: 28 }, { k: 'circle', cx: 100, cy: 32, r: 10 } ] },
  { key: 'house', name: 'House', emoji: '🏠', shapes: [
    { k: 'rect', x: 124, y: 44, w: 18, h: 40 }, { k: 'rect', x: 45, y: 95, w: 110, h: 88 }, { k: 'poly', pts: '32,100 100,38 168,100' },
    { k: 'rect', x: 86, y: 132, w: 28, h: 51 }, { k: 'rect', x: 55, y: 110, w: 24, h: 24 }, { k: 'rect', x: 121, y: 110, w: 24, h: 24 } ] },
  { key: 'rocket', name: 'Rocket', emoji: '🚀', shapes: [
    { k: 'poly', pts: '84,156 100,194 116,156' }, { k: 'poly', pts: '80,118 52,162 80,152' }, { k: 'poly', pts: '120,118 148,162 120,152' },
    { k: 'rect', x: 78, y: 58, w: 44, h: 100, r: 6 }, { k: 'poly', pts: '78,62 100,14 122,62' }, { k: 'circle', cx: 100, cy: 92, r: 13 } ] },
  { key: 'car', name: 'Car', emoji: '🚗', shapes: [
    { k: 'poly', pts: '52,108 74,68 132,68 154,108' }, { k: 'rect', x: 22, y: 104, w: 156, h: 46, r: 10 },
    { k: 'poly', pts: '64,104 80,76 99,76 99,104' }, { k: 'poly', pts: '106,104 106,76 126,76 141,104' },
    { k: 'circle', cx: 60, cy: 152, r: 20 }, { k: 'circle', cx: 140, cy: 152, r: 20 }, { k: 'circle', cx: 60, cy: 152, r: 8 }, { k: 'circle', cx: 140, cy: 152, r: 8 } ] },
  { key: 'butterfly', name: 'Butterfly', emoji: '🦋', shapes: [
    { k: 'line', x1: 97, y1: 60, x2: 84, y2: 34 }, { k: 'line', x1: 103, y1: 60, x2: 116, y2: 34 },
    { k: 'ellipse', cx: 64, cy: 76, rx: 34, ry: 29, rot: -20 }, { k: 'ellipse', cx: 136, cy: 76, rx: 34, ry: 29, rot: 20 },
    { k: 'ellipse', cx: 70, cy: 130, rx: 25, ry: 21, rot: 20 }, { k: 'ellipse', cx: 130, cy: 130, rx: 25, ry: 21, rot: -20 },
    { k: 'circle', cx: 60, cy: 74, r: 10 }, { k: 'circle', cx: 140, cy: 74, r: 10 }, { k: 'ellipse', cx: 100, cy: 102, rx: 8, ry: 46 } ] },
  { key: 'flower', name: 'Flower', emoji: '🌸', shapes: [
    { k: 'rect', x: 96, y: 104, w: 9, h: 88 }, { k: 'ellipse', cx: 78, cy: 150, rx: 20, ry: 9, rot: -30 }, { k: 'ellipse', cx: 123, cy: 166, rx: 20, ry: 9, rot: 30 },
    ...petals, { k: 'circle', cx: 100, cy: 78, r: 15 } ] },
]

const PALETTE = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#7dd3fc', '#a855f7', '#f472b6', '#92400e', '#111827']

function ShapeEl({ s, fill, onTap }: { s: Shape; fill?: string; onTap?: () => void }) {
  const common = { fill: fill ?? '#ffffff', stroke: '#111827', strokeWidth: 2.5, strokeLinejoin: 'round' as const, onClick: onTap, style: { cursor: 'pointer' } }
  switch (s.k) {
    case 'circle': return <circle cx={s.cx} cy={s.cy} r={s.r} {...common} />
    case 'ellipse': return <ellipse cx={s.cx} cy={s.cy} rx={s.rx} ry={s.ry} transform={s.rot ? `rotate(${s.rot} ${s.cx} ${s.cy})` : undefined} {...common} />
    case 'rect': return <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r} {...common} />
    case 'poly': return <polygon points={s.pts} {...common} />
    case 'line': return <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke="#111827" strokeWidth={2.5} strokeLinecap="round" />
  }
}

export function ColoringPage({ page }: { page: string }) {
  const p = COLORING_PAGES.find(c => c.key === page) ?? COLORING_PAGES[0]
  const [color, setColor] = useState(PALETTE[0])
  const [fills, setFills] = useState<Record<number, string>>({})
  const parts = p.shapes.map((s, i) => (s.k === 'line' ? -1 : i)).filter(i => i >= 0)
  const done = parts.every(i => fills[i])
  return (
    <div>
      <Say>Pick a color, then tap a part of the {p.name.toLowerCase()} to color it.</Say>
      <div className="flex justify-center gap-2 flex-wrap mb-3">
        {PALETTE.map(c => (
          <button key={c} type="button" onClick={() => setColor(c)} aria-label="color"
            className={`w-12 h-12 rounded-full border-4 ${color === c ? 'border-gray-900 scale-110' : 'border-white shadow'}`} style={{ background: c }} />
        ))}
      </div>
      <svg viewBox="0 0 200 200" className="w-full max-w-md mx-auto block bg-white rounded-2xl border-2 border-gray-100 touch-manipulation">
        {p.shapes.map((s, i) => <ShapeEl key={i} s={s} fill={fills[i]} onTap={s.k === 'line' ? undefined : () => { playPop(); setFills(f => ({ ...f, [i]: color })) }} />)}
      </svg>
      <p className="text-center text-gray-500 mt-2">{parts.filter(i => fills[i]).length} of {parts.length} parts colored</p>
      {done && <Done text={`🎨 Beautiful ${p.name.toLowerCase()}!`} />}
    </div>
  )
}

// ── Find It: read the word, find that thing in the picture, tap it ───────
type FindItem = { e: string; word: string }
export const FIND_SCENES: { key: string; name: string; bg: string; items: FindItem[]; decor: string[] }[] = [
  { key: 'garden', name: 'Garden', bg: 'linear-gradient(#bae6fd 0 35%, #bbf7d0 35%)', decor: ['🌿', '🌱', '🍃', '🌳'], items: [
    { e: '🐞', word: 'Ladybug' }, { e: '🐝', word: 'Bee' }, { e: '🦋', word: 'Butterfly' }, { e: '🐌', word: 'Snail' }, { e: '🌻', word: 'Sunflower' },
    { e: '🍄', word: 'Mushroom' }, { e: '🐛', word: 'Caterpillar' }, { e: '🐦', word: 'Bird' }, { e: '🌷', word: 'Tulip' }, { e: '🐸', word: 'Frog' } ] },
  { key: 'kitchen', name: 'Kitchen', bg: 'linear-gradient(#fef3c7 0 60%, #e7e5e4 60%)', decor: ['🍽️', '🧂', '🫙', '🥢'], items: [
    { e: '🍎', word: 'Apple' }, { e: '🥄', word: 'Spoon' }, { e: '🍌', word: 'Banana' }, { e: '🧀', word: 'Cheese' }, { e: '🥕', word: 'Carrot' },
    { e: '🍞', word: 'Bread' }, { e: '🥚', word: 'Egg' }, { e: '🍪', word: 'Cookie' }, { e: '☕', word: 'Cup' }, { e: '🍋', word: 'Lemon' } ] },
  { key: 'beach', name: 'Beach', bg: 'linear-gradient(#7dd3fc 0 30%, #38bdf8 30% 50%, #fde68a 50%)', decor: ['🌊', '🏝️', '☁️', '🌾'], items: [
    { e: '🦀', word: 'Crab' }, { e: '🐚', word: 'Shell' }, { e: '⛱️', word: 'Umbrella' }, { e: '🏐', word: 'Ball' }, { e: '🐠', word: 'Fish' },
    { e: '🕶️', word: 'Sunglasses' }, { e: '🌴', word: 'Palm tree' }, { e: '⭐', word: 'Star' }, { e: '🐢', word: 'Turtle' }, { e: '🩴', word: 'Flip-flops' } ] },
  { key: 'farm', name: 'Farm', bg: 'linear-gradient(#bae6fd 0 30%, #a3e635 30%)', decor: ['🌾', '🌳', '🪵', '🌿'], items: [
    { e: '🐄', word: 'Cow' }, { e: '🐖', word: 'Pig' }, { e: '🐑', word: 'Sheep' }, { e: '🐔', word: 'Chicken' }, { e: '🐴', word: 'Horse' },
    { e: '🚜', word: 'Tractor' }, { e: '🌽', word: 'Corn' }, { e: '🐶', word: 'Dog' }, { e: '🐱', word: 'Cat' }, { e: '🦆', word: 'Duck' } ] },
  { key: 'space', name: 'Space', bg: 'radial-gradient(circle at 30% 30%, #312e81, #0f172a)', decor: ['✨', '✨', '💫', '·'], items: [
    { e: '🚀', word: 'Rocket' }, { e: '🌙', word: 'Moon' }, { e: '⭐', word: 'Star' }, { e: '🪐', word: 'Planet' }, { e: '☄️', word: 'Comet' },
    { e: '👽', word: 'Alien' }, { e: '🛸', word: 'Spaceship' }, { e: '🌍', word: 'Earth' }, { e: '☀️', word: 'Sun' }, { e: '🛰️', word: 'Satellite' } ] },
  { key: 'ocean', name: 'Ocean', bg: 'linear-gradient(#38bdf8, #1e3a8a)', decor: ['🫧', '🌿', '🫧', '🪨'], items: [
    { e: '🐙', word: 'Octopus' }, { e: '🐳', word: 'Whale' }, { e: '🦈', word: 'Shark' }, { e: '🐬', word: 'Dolphin' }, { e: '🦑', word: 'Squid' },
    { e: '🐠', word: 'Fish' }, { e: '🦀', word: 'Crab' }, { e: '🐚', word: 'Shell' }, { e: '🐡', word: 'Blowfish' }, { e: '🐢', word: 'Turtle' } ] },
  { key: 'bedroom', name: 'Bedroom', bg: 'linear-gradient(#ede9fe 0 65%, #d6d3d1 65%)', decor: ['🪟', '🖼️', '🪴', '💡'], items: [
    { e: '🧸', word: 'Teddy bear' }, { e: '⚽', word: 'Ball' }, { e: '🪁', word: 'Kite' }, { e: '🎈', word: 'Balloon' }, { e: '📚', word: 'Books' },
    { e: '🎸', word: 'Guitar' }, { e: '🛏️', word: 'Bed' }, { e: '👟', word: 'Shoe' }, { e: '🧦', word: 'Socks' }, { e: '⏰', word: 'Clock' } ] },
  { key: 'park', name: 'Park', bg: 'linear-gradient(#bfdbfe 0 40%, #86efac 40%)', decor: ['🌳', '🌲', '🌼', '☁️'], items: [
    { e: '🛝', word: 'Slide' }, { e: '🚲', word: 'Bike' }, { e: '🐿️', word: 'Squirrel' }, { e: '🦆', word: 'Duck' }, { e: '🪁', word: 'Kite' },
    { e: '🐕', word: 'Dog' }, { e: '🌸', word: 'Flower' }, { e: '🍦', word: 'Ice cream' }, { e: '🛹', word: 'Skateboard' }, { e: '🎈', word: 'Balloon' } ] },
]

export function FindIt({ scene, targets, clutter, size }: { scene: string; targets: number; clutter: number; size: number }) {
  const sc = FIND_SCENES.find(s => s.key === scene) ?? FIND_SCENES[0]
  const board = useMemo(() => {
    const mixed = shuffle(sc.items)
    const goal = mixed.slice(0, targets)
    const others = mixed.slice(targets).map(i => i.e)
    const fill = Array.from({ length: Math.max(0, clutter - others.length) }, (_, i) => sc.decor[i % sc.decor.length])
    const extras = [...others, ...fill].slice(0, clutter)
    const pos = spread(goal.length + extras.length, 12)
    return {
      goal,
      things: shuffle([
        ...goal.map((g, i) => ({ id: i, e: g.e, goal: i })),
        ...extras.map((e, i) => ({ id: 100 + i, e, goal: -1 })),
      ]).map((t, i) => ({ ...t, ...pos[i] })),
    }
  }, [sc, targets, clutter])
  const [found, setFound] = useState<number[]>([])
  const [wrong, setWrong] = useState<number | null>(null)
  const done = found.length === board.goal.length

  function tap(t: { id: number; goal: number }) {
    if (t.goal >= 0 && !found.includes(t.goal)) { playCorrect(); setFound(f => [...f, t.goal]); return }
    if (t.goal < 0) { playWrong(); setWrong(t.id); setTimeout(() => setWrong(null), 450) }
  }

  return (
    <div>
      <Say>Read a word, then find that thing in the picture and tap it.</Say>
      <div className="flex justify-center gap-2 flex-wrap mb-3">
        {board.goal.map((g, i) => (
          <span key={i} className={`px-3 py-1.5 rounded-xl text-xl font-bold tracking-wide border-2 ${found.includes(i) ? 'line-through decoration-4 text-green-700 bg-green-50 border-green-300' : 'text-gray-900 bg-white border-gray-300'}`}>
            {g.word.toUpperCase()}
          </span>
        ))}
      </div>
      <div className={`${area} border-gray-200`} style={{ background: sc.bg }}>
        {board.things.map(t => {
          const got = t.goal >= 0 && found.includes(t.goal)
          return (
            <button key={t.id} type="button" onClick={() => tap(t)} aria-label="thing"
              className={`absolute flex items-center justify-center rounded-full transition-transform ${got ? 'ring-4 ring-green-400 bg-white/60' : ''} ${wrong === t.id ? 'animate-bounce' : ''}`}
              style={{ left: `${t.x}%`, top: `${t.y}%`, width: size * 1.25, height: size * 1.25, fontSize: size, lineHeight: 1, transform: 'translate(-50%, -50%)' }}>
              {t.e}
            </button>
          )
        })}
      </div>
      {done && <Done text={`🎉 You found everything in the ${sc.name.toLowerCase()}!`} />}
    </div>
  )
}
