'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { GameSpeed, GameStyle, TargetSize } from '@/lib/types'
import { useSignalComplete } from './gameComplete'
import { playCorrect, playWin } from './sounds'

// Chase It (motor planning): a ladybug crawls along a path — keep your
// finger on it and it keeps crawling to the leaf. Lift off or slip away and
// it simply waits for you (no penalty). Builds a steady, planned finger
// movement across the screen.

export type ChasePath = 'straight' | 'wave' | 'zigzag' | 'loop'

const SIZE_PX: Record<TargetSize, number> = { small: 60, medium: 84, large: 116 }
// Fraction of the path covered per second while the finger is on the bug.
const SPEED: Record<GameSpeed, number> = { slow: 0.1, medium: 0.15, fast: 0.22 }
const CRITTERS = ['🐞', '🐛', '🐌', '🐢', '🐜']

// Point on the path at t (0–1), in % of the play area.
function pointAt(path: ChasePath, t: number): { x: number; y: number } {
  switch (path) {
    case 'straight': return { x: 10 + 80 * t, y: 50 }
    case 'wave': return { x: 10 + 80 * t, y: 50 + 28 * Math.sin(t * Math.PI * 3) }
    case 'zigzag': {
      const seg = t * 4, k = Math.floor(Math.min(seg, 3.999)), f = seg - k
      const ys = [50, 18, 82, 18, 50]
      return { x: 10 + 80 * t, y: ys[k] + (ys[k + 1] - ys[k]) * f }
    }
    case 'loop': {
      // Starts on the left, goes around a big oval, ends back on the left.
      const a = Math.PI + t * Math.PI * 2 * 0.92
      return { x: 50 + 38 * Math.cos(a), y: 50 + 34 * Math.sin(a) }
    }
  }
}

function Done({ text }: { text: string }) {
  useSignalComplete()
  useEffect(() => { playWin() }, [])
  return <p className="text-center text-2xl font-bold text-green-600 mt-4">{text}</p>
}

export default function ChaseIt({ path, speed, size, trips, style }: { path: ChasePath; speed: GameSpeed; size: TargetSize; trips: number; style?: GameStyle }) {
  const px = SIZE_PX[size]
  const grown = style === 'grownup'
  const areaRef = useRef<HTMLDivElement>(null)
  const finger = useRef<{ x: number; y: number } | null>(null) // in px, relative to the area
  const tRef = useRef(0)
  const [t, setT] = useState(0)
  const [trip, setTrip] = useState(0)
  const [touching, setTouching] = useState(false)
  // Every other trip goes back the other way.
  const reverse = trip % 2 === 1
  const at = (v: number) => pointAt(path, reverse ? 1 - v : v)
  const bug = at(t)
  const goal = at(1)
  const critter = grown ? '🔴' : CRITTERS[trip % CRITTERS.length]

  const line = useMemo(() => Array.from({ length: 81 }, (_, i) => {
    const p = pointAt(path, i / 80)
    return `${p.x},${p.y}`
  }).join(' '), [path])

  useEffect(() => {
    if (trip >= trips) return
    let raf = 0
    let last = performance.now()
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const box = areaRef.current?.getBoundingClientRect()
      const f = finger.current
      let on = false
      if (box && f) {
        const p = pointAt(path, reverse ? 1 - tRef.current : tRef.current)
        const bx = (p.x / 100) * box.width, by = (p.y / 100) * box.height
        // Generous: anywhere on or just around the bug counts.
        on = Math.hypot(f.x - bx, f.y - by) <= px * 0.85
      }
      setTouching(on)
      if (on) {
        tRef.current = Math.min(1, tRef.current + dt * SPEED[speed])
        setT(tRef.current)
        if (tRef.current >= 1) {
          playCorrect()
          finger.current = null
          tRef.current = 0
          setT(0)
          setTouching(false)
          setTrip(v => v + 1)
          return
        }
      }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [trip, trips, path, reverse, speed, px])

  function track(e: React.PointerEvent<HTMLDivElement>) {
    const box = areaRef.current?.getBoundingClientRect()
    if (box) finger.current = { x: e.clientX - box.left, y: e.clientY - box.top }
  }

  if (trip >= trips) return <Done text={grown ? '🎉 Nice, steady tracking!' : '🎉 You chased it all the way!'} />

  return (
    <div>
      <p className="text-center text-gray-500 mb-1">{trip + 1} of {trips}</p>
      <p className="text-center text-lg font-semibold text-gray-800 mb-2">
        {touching ? 'Keep going — stay with it!' : t > 0 ? 'It’s waiting for you — put your finger back on it.' : `Put your finger on the ${grown ? 'dot' : 'bug'} and chase it to the ${grown ? 'circle' : 'leaf'}.`}
      </p>
      <div
        ref={areaRef}
        className="relative w-full h-[62vh] min-h-[360px] rounded-2xl bg-green-50 border-2 border-green-100 overflow-hidden select-none"
        style={{ touchAction: 'none' }}
        onPointerDown={e => { (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId); track(e) }}
        onPointerMove={e => { if (e.buttons || e.pointerType === 'touch') track(e) }}
        onPointerUp={() => { finger.current = null }}
        onPointerCancel={() => { finger.current = null }}
        onPointerLeave={() => { finger.current = null }}
      >
        <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
          <polyline points={line} fill="none" stroke="#86efac" strokeWidth={3} strokeDasharray="2 6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="absolute pointer-events-none" style={{ left: `${goal.x}%`, top: `${goal.y}%`, transform: 'translate(-50%, -50%)', fontSize: px * 0.6 }}>
          {grown ? '⭕' : '🍃'}
        </span>
        <span
          className={`absolute pointer-events-none flex items-center justify-center rounded-full ${touching ? 'ring-8 ring-yellow-300/70' : t > 0 ? 'animate-pulse' : ''}`}
          style={{ left: `${bug.x}%`, top: `${bug.y}%`, width: px, height: px, transform: 'translate(-50%, -50%)', fontSize: px * 0.72 }}
        >
          {critter}
        </span>
      </div>
    </div>
  )
}
