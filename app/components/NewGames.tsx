'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { GameSpeed, GameStyle, TargetSize } from '@/lib/types'
import { useSignalComplete } from './gameComplete'
import { playCorrect, playPop, playWin, playWrong } from './sounds'

// Newer eye (ocular motor) and motor-planning games: Up–Down & Diagonal Jump,
// Around the Clock, Shadow Match, Catch the Fish, Shoot the Hoop, Gopher
// Bonk, Trace the Path, Drag and Sort and Cross the Middle. Same rules as the
// others: big targets, gentle sounds, no penalties beyond the game itself,
// and anything that can be dragged can also be done by tapping.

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
const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]
function shuffle<T>(items: readonly T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

// ── Up–Down & Diagonal Jump: eyes jump top↔bottom and corner↔corner ──────
export function UpDownJump({ count, size, mode, style }: { count: number; size: TargetSize; mode: 'vertical' | 'diagonal' | 'mixed'; style?: GameStyle }) {
  const px = TARGET_PX[size]
  const [n, setN] = useState(0)
  const spots = useMemo(() => {
    const out: { x: number; y: number }[] = []
    const corners = [[12, 14], [88, 86], [88, 14], [12, 86]] // TL→BR, TR→BL
    for (let i = 0; i < count; i++) {
      const kind = mode === 'mixed' ? (Math.floor(i / 2) % 2 ? 'diagonal' : 'vertical') : mode
      if (kind === 'vertical') out.push({ x: 30 + Math.random() * 40, y: i % 2 ? 86 : 14 })
      else { const [x, y] = corners[i % 4]; out.push({ x: x + (Math.random() * 6 - 3), y }) }
    }
    return out
  }, [count, mode])
  if (n >= count) return <Done text={`🎉 All ${count} caught!`} score={{ score: count, total: count }} />
  const p = spots[n]
  const emoji = style === 'grownup' ? '🟣' : pick(['⭐', '🐸', '🐥', '🍓', '🦋'])
  return (
    <div>
      <Say>Tap each one as it jumps {mode === 'vertical' ? 'up and down' : mode === 'diagonal' ? 'from corner to corner' : 'around'}!</Say>
      <p className="text-center text-gray-500 mb-2">{n + 1} of {count}</p>
      <div className={`${area} bg-indigo-50 border-indigo-200`}>
        <button key={n} type="button" aria-label="target" onClick={() => { playPop(); setN(v => v + 1) }}
          className="absolute flex items-center justify-center rounded-full bg-white/70 shadow"
          style={{ left: `${p.x}%`, top: `${p.y}%`, width: px, height: px, fontSize: px * 0.7, transform: 'translate(-50%, -50%)' }}>
          {emoji}
        </button>
      </div>
    </div>
  )
}

// ── Around the Clock: follow it round the circle; tap when it stops and glows
const LAP_SECONDS: Record<GameSpeed, number> = { slow: 9, medium: 6, fast: 4 }
export function AroundTheClock({ stops, speed, size, shape, style }: { stops: number; speed: GameSpeed; size: TargetSize; shape: 'circle' | 'oval'; style?: GameStyle }) {
  const px = TARGET_PX[size]
  const [found, setFound] = useState(0)
  const [lit, setLit] = useState(false)
  const angle = useRef(-90)
  const dir = useRef(1)
  const [, force] = useState(0)
  const stopAt = useRef(0)

  useEffect(() => {
    if (lit || found >= stops) return
    // Travel a random 90°–270° (so the eyes follow a good stretch), then stop and glow.
    stopAt.current = angle.current + dir.current * (90 + Math.random() * 180)
    let last = performance.now(), raf = 0
    const step = (t: number) => {
      const dt = (t - last) / 1000; last = t
      angle.current += dir.current * (360 / LAP_SECONDS[speed]) * dt
      if ((dir.current > 0 && angle.current >= stopAt.current) || (dir.current < 0 && angle.current <= stopAt.current)) {
        angle.current = stopAt.current; setLit(true); force(v => v + 1); return
      }
      force(v => v + 1)
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [lit, found, stops, speed])

  function tap() {
    if (!lit) return
    playCorrect()
    setFound(f => f + 1)
    if ((found + 1) % 3 === 0) dir.current *= -1 // change direction now and then
    setLit(false)
  }
  if (found >= stops) return <Done text={`🎉 You caught it ${stops} times!`} score={{ score: stops, total: stops }} />
  const rad = angle.current * Math.PI / 180
  const rx = shape === 'oval' ? 40 : 30, ry = shape === 'oval' ? 30 : 38
  const x = 50 + rx * Math.cos(rad), y = 50 + ry * Math.sin(rad)
  return (
    <div>
      <Say>Follow it around. When it stops and glows, tap it!</Say>
      <p className="text-center text-gray-500 mb-2">{found} of {stops}</p>
      <div className={`${area} bg-emerald-50 border-emerald-200`}>
        <div className="absolute border-4 border-dashed border-emerald-200 rounded-[50%]" style={{ left: `${50 - rx}%`, top: `${50 - ry}%`, width: `${rx * 2}%`, height: `${ry * 2}%` }} />
        <button type="button" aria-label="target" onClick={tap}
          className={`absolute flex items-center justify-center rounded-full ${lit ? 'bg-yellow-200 ring-8 ring-yellow-300 animate-pulse' : 'bg-white/60'}`}
          style={{ left: `${x}%`, top: `${y}%`, width: px, height: px, fontSize: px * 0.65, transform: 'translate(-50%, -50%)' }}>
          {style === 'grownup' ? '🔴' : '🐞'}
        </button>
      </div>
    </div>
  )
}

// ── Shadow Match: tap the shadow that matches the picture ────────────────
const SHADOW_SETS: Record<GameStyle, string[][]> = {
  playful: [['🐶', '🐱', '🐰', '🦊', '🐻', '🐷'], ['🍎', '🍌', '🍇', '🍓', '🥕', '🍐'], ['🚗', '🚌', '🚲', '✈️', '🚀', '🚂'], ['🐘', '🦒', '🦓', '🦁', '🐢', '🐊'], ['⚽', '🏀', '🎈', '🪁', '🧸', '🎸']],
  grownup: [['🔑', '✂️', '🔨', '🔧', '📎', '🖊️'], ['☂️', '👓', '⌚', '📱', '💡', '🎧'], ['🍎', '🍐', '🍋', '🍌', '🍇', '🥑'], ['🚗', '🚲', '✈️', '🚂', '⛵', '🚁'], ['🎸', '🎺', '🥁', '🎻', '🎹', '🪗']],
}
export function ShadowMatch({ choices, rounds, style = 'playful' }: { choices: number; rounds: number; style?: GameStyle }) {
  const [round, setRound] = useState(0)
  const [wrong, setWrong] = useState<string | null>(null)
  const q = useMemo(() => {
    const set = pick(SHADOW_SETS[style])
    const opts = shuffle(set).slice(0, Math.min(choices, set.length))
    return { answer: pick(opts), opts }
  }, [round, choices, style]) // eslint-disable-line react-hooks/exhaustive-deps
  if (round >= rounds) return <Done text="🎉 You matched every shadow!" score={{ score: rounds, total: rounds }} />
  function tap(e: string) {
    if (e === q.answer) { playCorrect(); setWrong(null); setRound(r => r + 1) }
    else { playWrong(); setWrong(e); setTimeout(() => setWrong(null), 500) }
  }
  return (
    <div>
      <Say>Which shadow matches?</Say>
      <p className="text-center text-gray-500 mb-2">{round + 1} of {rounds}</p>
      <div className="flex justify-center mb-6"><span className="text-[110px] leading-none bg-white rounded-3xl px-6 py-3 shadow">{q.answer}</span></div>
      <div className="flex flex-wrap justify-center gap-4">
        {q.opts.map(e => (
          <button key={e} type="button" onClick={() => tap(e)}
            className={`w-28 h-28 sm:w-32 sm:h-32 rounded-2xl bg-sky-50 border-4 flex items-center justify-center ${wrong === e ? 'border-red-400 animate-pulse' : 'border-sky-200'}`}>
            <span className="text-[72px] leading-none" style={{ filter: 'brightness(0)', opacity: 0.85 }}>{e}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

// ── Catch the Fish: tap each fish as it swims across ─────────────────────
const SWIM_SECONDS: Record<GameSpeed, number> = { slow: 8, medium: 6, fast: 4 }
export function CatchFish({ count, speed, size, style }: { count: number; speed: GameSpeed; size: TargetSize; style?: GameStyle }) {
  const px = TARGET_PX[size]
  const [n, setN] = useState(0)
  const [caught, setCaught] = useState(0)
  const [go, setGo] = useState(false)
  const [frozen, setFrozen] = useState<string | null>(null)
  const ref = useRef<HTMLButtonElement>(null)
  const trip = useMemo(() => ({ y: 15 + Math.random() * 65, ltr: Math.random() < 0.5, fish: style === 'grownup' ? '🔷' : pick(['🐟', '🐠', '🐡', '🐬']) }), [n, style]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setGo(false); setFrozen(null)
    let r2 = 0
    const r1 = requestAnimationFrame(() => { r2 = requestAnimationFrame(() => setGo(true)) })
    return () => { cancelAnimationFrame(r1); cancelAnimationFrame(r2) }
  }, [n])
  function tap() {
    if (frozen || !ref.current) return
    playPop(); setFrozen(getComputedStyle(ref.current).left); setCaught(c => c + 1)
    setTimeout(() => setN(v => v + 1), 400)
  }
  if (n >= count) return <Done text={`🎉 You caught ${caught} of ${count} fish!`} score={{ score: caught, total: count }} />
  const start = trip.ltr ? `-${px}px` : '100%', end = trip.ltr ? '100%' : `-${px}px`
  return (
    <div>
      <Say>Tap each {style === 'grownup' ? 'shape' : 'fish'} to catch it!</Say>
      <p className="text-center text-gray-500 mb-2">Caught: {caught} · {n + 1} of {count}</p>
      <div className={`${area} bg-gradient-to-b from-sky-200 to-blue-400 border-blue-300`}>
        <button key={n} ref={ref} type="button" aria-label="fish" onClick={tap}
          onTransitionEnd={() => { if (!frozen) setN(v => v + 1) }}
          className="absolute flex items-center justify-center"
          style={{
            top: `${trip.y}%`, width: px, height: px, fontSize: px * 0.8,
            left: frozen ?? (go ? end : start),
            transform: `translateY(-50%) ${trip.ltr ? 'scaleX(-1)' : ''}`,
            transition: frozen ? 'opacity 0.35s' : go ? `left ${SWIM_SECONDS[speed]}s linear` : 'none',
            opacity: frozen ? 0 : 1,
          }}>
          {frozen ? '🥅' : trip.fish}
        </button>
      </div>
    </div>
  )
}

// ── Shoot the Hoop: tap the moving hoop to shoot the ball into it ────────
const HOOP_SECONDS: Record<GameSpeed, number> = { slow: 6, medium: 4, fast: 2.6 }
export function ShootHoop({ shots, speed, size, path }: { shots: number; speed: GameSpeed; size: TargetSize; path: 'side' | 'updown' | 'around' }) {
  const px = TARGET_PX[size]
  const [made, setMade] = useState(0)
  const [flying, setFlying] = useState<{ x: number; y: number } | null>(null)
  const t0 = useRef(performance.now())
  const [, force] = useState(0)
  useEffect(() => {
    let raf = 0
    const step = () => { if (!flying) force(v => v + 1); raf = requestAnimationFrame(step) }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [flying])
  const ph = ((performance.now() - t0.current) / 1000 / HOOP_SECONDS[speed]) * Math.PI * 2
  const pos = path === 'side' ? { x: 50 + 38 * Math.sin(ph), y: 22 }
    : path === 'updown' ? { x: 50 + 30 * Math.sin(ph), y: 35 + 18 * Math.sin(ph * 2) }
    : { x: 50 + 36 * Math.cos(ph), y: 35 + 20 * Math.sin(ph) }
  const hoop = flying ?? pos
  function tap() {
    if (flying) return
    playPop(); setFlying(pos)
    setTimeout(() => { playCorrect(); setMade(m => m + 1); setFlying(null); t0.current = performance.now() - Math.random() * 3000 }, 650)
  }
  if (made >= shots) return <Done text={`🏀 Swish! ${shots} baskets!`} score={{ score: shots, total: shots }} />
  return (
    <div>
      <Say>Tap the hoop to shoot!</Say>
      <p className="text-center text-gray-500 mb-2">Baskets: {made} of {shots}</p>
      <div className={`${area} bg-gradient-to-b from-orange-50 to-amber-100 border-amber-200`}>
        <button type="button" aria-label="hoop" onClick={tap}
          className="absolute flex items-center justify-center rounded-full border-[6px] border-orange-500 bg-white/40"
          style={{ left: `${hoop.x}%`, top: `${hoop.y}%`, width: px * 1.1, height: px * 0.75, transform: 'translate(-50%, -50%)' }} />
        <span className="absolute pointer-events-none"
          style={{
            fontSize: px * 0.6, transform: 'translate(-50%, -50%)',
            left: flying ? `${flying.x}%` : '50%', top: flying ? `${flying.y}%` : '88%',
            transition: flying ? 'left 0.6s ease-out, top 0.6s ease-out' : 'none',
          }}>🏀</span>
      </div>
    </div>
  )
}

// ── Gopher Bonk: tap the gopher when it pops up (later: not the flowers) ──
export function GopherBonk({ holes, count, upMs, decoys }: { holes: number; count: number; upMs: number; decoys: boolean }) {
  const [n, setN] = useState(0)
  const [hits, setHits] = useState(0)
  const [at, setAt] = useState<{ hole: number; decoy: boolean } | null>(null)
  const [bonk, setBonk] = useState<number | null>(null)
  const cols = holes <= 3 ? holes : holes <= 4 ? 2 : 3
  // Pop up a new one a moment after the last one is gone.
  useEffect(() => {
    if (at || bonk !== null || n >= count) return
    const t = setTimeout(() => setAt({ hole: Math.floor(Math.random() * holes), decoy: decoys && Math.random() < 0.3 }), 600)
    return () => clearTimeout(t)
  }, [at, bonk, n, count, holes, decoys])
  // A flower just goes away on its own; a gopher hides again after upMs
  // (0 = it waits until it's tapped).
  useEffect(() => {
    if (!at) return
    if (at.decoy) { const t = setTimeout(() => setAt(null), upMs || 1800); return () => clearTimeout(t) }
    if (!upMs) return
    const t = setTimeout(() => { setAt(null); setN(v => v + 1) }, upMs)
    return () => clearTimeout(t)
  }, [at, upMs])
  function tap(i: number) {
    if (!at || at.hole !== i) return
    if (at.decoy) { playWrong(); setAt(null); return }
    playPop(); setBonk(i); setHits(h => h + 1); setAt(null)
    setTimeout(() => { setBonk(null); setN(v => v + 1) }, 350)
  }
  if (n >= count) return <Done text={`🔨 You bonked ${hits} of ${count} gophers!`} score={{ score: hits, total: count }} />
  return (
    <div>
      <Say>Bonk the gopher when it pops up!{decoys ? ' Leave the flowers alone.' : ''}</Say>
      <p className="text-center text-gray-500 mb-2">Bonked: {hits} · {n + 1} of {count}</p>
      <div className="grid gap-4 max-w-xl mx-auto" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {Array.from({ length: holes }, (_, i) => {
          const up = at?.hole === i
          return (
            <button key={i} type="button" onClick={() => tap(i)} aria-label={`hole ${i + 1}`}
              className="aspect-square rounded-full bg-gradient-to-b from-lime-200 to-lime-400 border-4 border-lime-500 flex items-end justify-center overflow-hidden">
              <span className="w-4/5 h-1/3 rounded-[50%] bg-amber-900/80 flex items-center justify-center relative">
                <span className="absolute bottom-1/2 text-6xl sm:text-7xl transition-transform" style={{ transform: `translateY(${up || bonk === i ? '0' : '120%'})` }}>
                  {bonk === i ? '💫' : up ? (at!.decoy ? '🌼' : '🐹') : ''}
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ── Trace the Path: keep a finger on the path from start to finish ───────
const TRACE_PATHS: Record<string, string> = {
  across: 'M 10 50 L 90 50',
  down: 'M 50 10 L 50 90',
  diagonal: 'M 12 12 L 88 88',
  hill: 'M 8 75 Q 50 -5 92 75',
  wave: 'M 6 50 C 20 15, 30 15, 40 50 S 60 85, 70 50 S 88 15, 94 50',
  zigzag: 'M 8 75 L 25 25 L 42 75 L 58 25 L 75 75 L 92 25',
  circle: 'M 50 12 A 38 38 0 1 1 49.9 12',
  spiral: 'M 50 50 m 0 -6 a 6 6 0 1 1 -0.1 0 m 0 -10 a 16 16 0 1 1 -0.1 0 m 0 -10 a 26 26 0 1 1 -0.1 0',
  C: 'M 72 22 C 40 5, 15 30, 18 50 C 20 72, 45 95, 74 78',
  L: 'M 30 12 L 30 88 L 74 88',
  O: 'M 50 12 C 20 12, 18 88, 50 88 C 82 88, 80 12, 50.1 12',
  S: 'M 72 22 C 50 6, 20 18, 30 40 C 38 55, 72 50, 70 70 C 68 92, 35 92, 26 78',
  U: 'M 26 12 L 26 62 C 26 92, 74 92, 74 62 L 74 12',
  V: 'M 20 12 L 50 88 L 80 12',
  W: 'M 10 14 L 28 86 L 50 34 L 72 86 L 90 14',
  Z: 'M 22 16 L 78 16 L 22 84 L 78 84',
  M: 'M 14 86 L 14 14 L 50 60 L 86 14 L 86 86',
  N: 'M 22 86 L 22 14 L 78 86 L 78 14',
}
export function TracePath({ shape, width }: { shape: string; width: number }) {
  const svgRef = useRef<SVGSVGElement>(null)
  const pathRef = useRef<SVGPathElement>(null)
  const [pts, setPts] = useState<{ x: number; y: number }[]>([])
  const [k, setK] = useState(0)
  const drawing = useRef(false)
  const d = TRACE_PATHS[shape] ?? TRACE_PATHS.across
  useEffect(() => {
    const p = pathRef.current; if (!p) return
    const len = p.getTotalLength(), N = 120
    setPts(Array.from({ length: N + 1 }, (_, i) => { const q = p.getPointAtLength((len * i) / N); return { x: q.x, y: q.y } }))
    setK(0)
  }, [d])
  const doneTrace = pts.length > 0 && k >= pts.length - 1
  function move(e: React.PointerEvent) {
    if (!drawing.current || !svgRef.current || doneTrace) return
    const r = svgRef.current.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * 100, y = ((e.clientY - r.top) / r.height) * 100
    // Move the star forward along the path while the finger stays close to it.
    let best = k
    for (let j = k; j < Math.min(pts.length, k + 12); j++) if (Math.hypot(pts[j].x - x, pts[j].y - y) < width * 0.9) best = j
    if (best !== k) setK(best)
  }
  if (doneTrace) return <Done text="🌟 You traced the whole path!" />
  const head = pts[k] ?? { x: 0, y: 0 }
  const doneD = pts.slice(0, k + 1).map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' ')
  return (
    <div>
      <Say>Put your finger on the star and slide it along the path{shape.length === 1 ? ` to make the letter ${shape}` : ''}.</Say>
      <div className="max-w-xl mx-auto">
        <svg ref={svgRef} viewBox="0 0 100 100" className="w-full aspect-square bg-amber-50 rounded-2xl border-2 border-amber-200 touch-none"
          onPointerDown={e => { drawing.current = true; (e.target as Element).setPointerCapture?.(e.pointerId); move(e) }}
          onPointerMove={move} onPointerUp={() => { drawing.current = false }} onPointerCancel={() => { drawing.current = false }}>
          <path ref={pathRef} d={d} fill="none" stroke="#e7d7b5" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
          <path d={d} fill="none" stroke="#c9a435" strokeWidth={1} strokeDasharray="2 3" />
          {k > 0 && <path d={doneD} fill="none" stroke="#22c55e" strokeWidth={width * 0.6} strokeLinecap="round" strokeLinejoin="round" />}
          {pts.length > 0 && <text x={pts[pts.length - 1].x} y={pts[pts.length - 1].y} fontSize={9} textAnchor="middle" dominantBaseline="central">🏁</text>}
          <text x={head.x} y={head.y} fontSize={11} textAnchor="middle" dominantBaseline="central">⭐</text>
        </svg>
      </div>
    </div>
  )
}

// ── Drag and Sort / Cross the Middle: move each thing into the right basket
type SortSet = { bins: { e: string; label: string }[]; items: { e: string; bin: number }[] }
export const SORT_SETS: Record<GameStyle, SortSet[]> = {
  playful: [
    { bins: [{ e: '🧺', label: 'Fruit' }, { e: '🧸', label: 'Toys' }], items: [{ e: '🍎', bin: 0 }, { e: '🍌', bin: 0 }, { e: '🍇', bin: 0 }, { e: '🍓', bin: 0 }, { e: '⚽', bin: 1 }, { e: '🪀', bin: 1 }, { e: '🪁', bin: 1 }, { e: '🎲', bin: 1 }] },
    { bins: [{ e: '🌳', label: 'Land' }, { e: '🌊', label: 'Water' }], items: [{ e: '🐶', bin: 0 }, { e: '🐴', bin: 0 }, { e: '🐰', bin: 0 }, { e: '🐘', bin: 0 }, { e: '🐟', bin: 1 }, { e: '🐙', bin: 1 }, { e: '🐳', bin: 1 }, { e: '🦀', bin: 1 }] },
    { bins: [{ e: '☀️', label: 'Hot' }, { e: '❄️', label: 'Cold' }], items: [{ e: '🔥', bin: 0 }, { e: '🌶️', bin: 0 }, { e: '☕', bin: 0 }, { e: '🏖️', bin: 0 }, { e: '🍦', bin: 1 }, { e: '⛄', bin: 1 }, { e: '🧊', bin: 1 }, { e: '🧤', bin: 1 }] },
    { bins: [{ e: '🍽️', label: 'Eat' }, { e: '👕', label: 'Wear' }, { e: '🚗', label: 'Ride' }], items: [{ e: '🍕', bin: 0 }, { e: '🥕', bin: 0 }, { e: '🍪', bin: 0 }, { e: '🧢', bin: 1 }, { e: '👟', bin: 1 }, { e: '🧦', bin: 1 }, { e: '🚲', bin: 2 }, { e: '🚌', bin: 2 }, { e: '🛴', bin: 2 }] },
  ],
  grownup: [
    { bins: [{ e: '🔤', label: 'Letters' }, { e: '🔢', label: 'Numbers' }], items: [{ e: 'A', bin: 0 }, { e: 'K', bin: 0 }, { e: 'R', bin: 0 }, { e: 'W', bin: 0 }, { e: '3', bin: 1 }, { e: '7', bin: 1 }, { e: '5', bin: 1 }, { e: '9', bin: 1 }] },
    { bins: [{ e: '🍳', label: 'Kitchen' }, { e: '🧰', label: 'Toolbox' }], items: [{ e: '🥄', bin: 0 }, { e: '🍴', bin: 0 }, { e: '🫖', bin: 0 }, { e: '🥣', bin: 0 }, { e: '🔨', bin: 1 }, { e: '🪛', bin: 1 }, { e: '🔧', bin: 1 }, { e: '📏', bin: 1 }] },
    { bins: [{ e: '🟥', label: 'Red' }, { e: '🟦', label: 'Blue' }, { e: '🟨', label: 'Yellow' }], items: [{ e: '🍎', bin: 0 }, { e: '🚒', bin: 0 }, { e: '❤️', bin: 0 }, { e: '🐳', bin: 1 }, { e: '💧', bin: 1 }, { e: '🫐', bin: 1 }, { e: '🍋', bin: 2 }, { e: '🌻', bin: 2 }, { e: '🌙', bin: 2 }] },
    { bins: [{ e: '🎵', label: 'Music' }, { e: '⚽', label: 'Sports' }], items: [{ e: '🎸', bin: 0 }, { e: '🥁', bin: 0 }, { e: '🎺', bin: 0 }, { e: '🎹', bin: 0 }, { e: '🏀', bin: 1 }, { e: '🎾', bin: 1 }, { e: '🏈', bin: 1 }, { e: '🏓', bin: 1 }] },
  ],
}

function DragItem({ e, onDrop, startX, startY, px }: { e: string; onDrop: (clientX: number, clientY: number) => void; startX: string; startY: string; px: number }) {
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null)
  const origin = useRef({ x: 0, y: 0 })
  return (
    <button type="button" aria-label={e}
      className="absolute flex items-center justify-center rounded-2xl bg-white shadow-lg border-4 border-[#e8d79f] touch-none z-10"
      style={{ left: startX, top: startY, width: px, height: px, fontSize: px * 0.6, transform: `translate(calc(-50% + ${drag?.dx ?? 0}px), calc(-50% + ${drag?.dy ?? 0}px))`, cursor: 'grab' }}
      onPointerDown={ev => { origin.current = { x: ev.clientX, y: ev.clientY }; (ev.target as Element).setPointerCapture?.(ev.pointerId); setDrag({ dx: 0, dy: 0 }) }}
      onPointerMove={ev => { if (drag) setDrag({ dx: ev.clientX - origin.current.x, dy: ev.clientY - origin.current.y }) }}
      onPointerUp={ev => { const moved = drag && Math.hypot(drag.dx, drag.dy) > 20; setDrag(null); if (moved) onDrop(ev.clientX, ev.clientY) }}
      onPointerCancel={() => setDrag(null)}>
      <span className="font-bold">{e}</span>
    </button>
  )
}

export function DragSort({ set, rounds, style = 'playful', crossMiddle = false, size = 'large' }: { set: number; rounds: number; style?: GameStyle; crossMiddle?: boolean; size?: TargetSize }) {
  const s = SORT_SETS[style][set % SORT_SETS[style].length]
  const order = useMemo(() => shuffle(s.items).slice(0, rounds), [s, rounds])
  const [n, setN] = useState(0)
  const [wrong, setWrong] = useState<number | null>(null)
  const binRefs = useRef<(HTMLButtonElement | null)[]>([])
  const px = TARGET_PX[size]
  if (n >= order.length) return <Done text="🎉 Everything is sorted!" score={{ score: order.length, total: order.length }} />
  const item = order[n]
  // Cross the Middle: the thing starts on one side, its basket is on the far side.
  const side = n % 2 === 0 ? 'left' : 'right'
  function place(bin: number) {
    if (bin === item.bin) { playCorrect(); setWrong(null); setN(v => v + 1) }
    else { playWrong(); setWrong(bin); setTimeout(() => setWrong(null), 500) }
  }
  function drop(x: number, y: number) {
    const hit = binRefs.current.findIndex(b => { if (!b) return false; const r = b.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom })
    if (hit >= 0) place(hit)
  }
  if (crossMiddle) {
    // One basket, always on the opposite side; the arm reaches across the body.
    const y = 20 + ((n * 37) % 60)
    return (
      <div>
        <Say>Move it across to the basket on the other side — drag it, or tap the basket.</Say>
        <p className="text-center text-gray-500 mb-2">{n + 1} of {order.length}</p>
        <div className={`${area} bg-[#fdf9f4] border-[#e8d79f]`}>
          <div className="absolute top-0 bottom-0 left-1/2 border-l-4 border-dashed border-[#e8d79f]" />
          <DragItem key={n} e={item.e} px={px} startX={side === 'left' ? '14%' : '86%'} startY={`${y}%`} onDrop={(cx, cy) => { const b = binRefs.current[0]?.getBoundingClientRect(); if (b && cx >= b.left && cx <= b.right && cy >= b.top && cy <= b.bottom) { playCorrect(); setN(v => v + 1) } }} />
          <button ref={el => { binRefs.current[0] = el }} type="button" onClick={() => { playCorrect(); setN(v => v + 1) }}
            className="absolute flex flex-col items-center justify-center rounded-3xl bg-green-50 border-4 border-green-300"
            style={{ left: side === 'left' ? '86%' : '14%', top: `${100 - y}%`, width: px * 1.3, height: px * 1.3, transform: 'translate(-50%, -50%)', fontSize: px * 0.6 }}>
            🧺
          </button>
        </div>
      </div>
    )
  }
  return (
    <div>
      <Say>Where does it go? Drag it to the right basket — or tap the basket.</Say>
      <p className="text-center text-gray-500 mb-2">{n + 1} of {order.length}</p>
      <div className={`${area} bg-[#fdf9f4] border-[#e8d79f]`}>
        <DragItem key={n} e={item.e} px={px} startX="50%" startY="28%" onDrop={drop} />
        <div className="absolute bottom-4 left-0 right-0 flex justify-around px-3">
          {s.bins.map((b, i) => (
            <button key={i} ref={el => { binRefs.current[i] = el }} type="button" onClick={() => place(i)}
              className={`flex flex-col items-center justify-center rounded-3xl border-4 bg-white ${wrong === i ? 'border-red-400 animate-pulse' : 'border-[#a08060]'}`}
              style={{ width: `${Math.min(30, 90 / s.bins.length)}%`, height: '38%' }}>
              <span className="text-5xl sm:text-6xl">{b.e}</span>
              <span className="text-lg font-bold text-[#2a1f17] mt-1">{b.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
