'use client'

import { track } from '@/lib/track'
import { useContext, useEffect, useRef, useState } from 'react'
import { ArtworkContext, useSignalComplete } from './gameComplete'

// Finger-painting coloring page: tap a color, then color with a finger.
// The paint goes on a canvas UNDER the black outlines (the line art sits on
// top, blended so its white is see-through), so the lines always stay crisp
// even when coloring outside them. Big brush by default for gross motor.

const COLORS = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#16a34a', '#3b82f6', '#7dd3fc', '#a855f7', '#f472b6', '#92400e', '#9ca3af', '#111827']
const BRUSHES = [{ label: 'Big', px: 56 }, { label: 'Medium', px: 32 }, { label: 'Small', px: 16 }]

function Finished() {
  useSignalComplete()
  return <p className="text-center text-xl font-bold text-[#2a1f17]">🎨 Beautiful work!</p>
}

export default function FingerPaint({ imageUrl, title }: { imageUrl: string; title?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => { track('coloring', title) }, [imageUrl, title])
  const [color, setColor] = useState(COLORS[0])
  const [brush, setBrush] = useState(BRUSHES[0].px)
  const [erasing, setErasing] = useState(false)
  const [done, setDone] = useState(false)
  const saveArtwork = useContext(ArtworkContext)
  const [saved, setSaved] = useState<'saving' | 'saved' | 'failed' | null>(null)
  const drawing = useRef<{ x: number; y: number } | null>(null)
  const history = useRef<ImageData[]>([])
  const SIZE = 1024

  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, SIZE, SIZE)
  }, [])

  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * SIZE, y: ((e.clientY - r.top) / r.height) * SIZE }
  }
  function stroke(from: { x: number; y: number }, to: { x: number; y: number }) {
    const ctx = canvasRef.current!.getContext('2d')!
    ctx.strokeStyle = erasing ? '#ffffff' : color
    ctx.lineWidth = brush * (SIZE / (canvasRef.current!.getBoundingClientRect().width || SIZE))
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.lineTo(to.x, to.y)
    ctx.stroke()
  }
  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    const ctx = canvasRef.current!.getContext('2d')!
    history.current = [...history.current.slice(-14), ctx.getImageData(0, 0, SIZE, SIZE)]
    const p = point(e)
    drawing.current = p
    stroke(p, { x: p.x + 0.1, y: p.y + 0.1 }) // a tap leaves a dot
  }
  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return
    const p = point(e)
    stroke(drawing.current, p)
    drawing.current = p
  }
  function up() { drawing.current = null }
  function undo() {
    const last = history.current.pop()
    if (last) canvasRef.current!.getContext('2d')!.putImageData(last, 0, 0)
  }
  function clearAll() {
    if (!confirm('Start over with a clean page?')) return
    const ctx = canvasRef.current!.getContext('2d')!
    history.current = [...history.current.slice(-14), ctx.getImageData(0, 0, SIZE, SIZE)]
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, SIZE, SIZE)
  }

  // The finished page (colors + outlines) as a picture, to attach to the session.
  async function finish() {
    setDone(true)
    if (!saveArtwork) return
    setSaved('saving')
    try {
      const out = document.createElement('canvas')
      out.width = SIZE; out.height = SIZE
      const ctx = out.getContext('2d')!
      ctx.drawImage(canvasRef.current!, 0, 0)
      const lines = new Image()
      lines.crossOrigin = 'anonymous'
      await new Promise<void>((resolve, reject) => { lines.onload = () => resolve(); lines.onerror = () => reject(new Error('lines')); lines.src = imageUrl })
      ctx.globalCompositeOperation = 'multiply'
      ctx.drawImage(lines, 0, 0, SIZE, SIZE)
      const blob = await new Promise<Blob | null>(r => out.toBlob(r, 'image/jpeg', 0.85))
      setSaved(blob && (await saveArtwork(blob)) ? 'saved' : 'failed')
    } catch {
      setSaved('failed')
    }
  }

  return (
    <div className="space-y-3">
      {title && <p className="text-center text-lg font-semibold text-[#2a1f17]">🎨 {title}</p>}
      <div className="flex flex-wrap justify-center gap-2">
        {COLORS.map(c => (
          <button key={c} type="button" aria-label="color" onClick={() => { setColor(c); setErasing(false) }}
            className={`w-12 h-12 rounded-full border-4 ${!erasing && color === c ? 'border-[#2a1f17] scale-110' : 'border-white shadow'}`} style={{ background: c }} />
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-2 text-sm">
        {BRUSHES.map(b => (
          <button key={b.label} type="button" onClick={() => { setBrush(b.px); setErasing(false) }}
            className={`px-3 py-1.5 rounded-lg border-2 font-semibold ${!erasing && brush === b.px ? 'bg-[#2a1f17] text-[#fdf9f4] border-[#2a1f17]' : 'bg-[#fdf9f4] text-[#2a1f17] border-[#a08060]'}`}>{b.label} brush</button>
        ))}
        <button type="button" onClick={() => setErasing(v => !v)}
          className={`px-3 py-1.5 rounded-lg border-2 font-semibold ${erasing ? 'bg-[#2a1f17] text-[#fdf9f4] border-[#2a1f17]' : 'bg-[#fdf9f4] text-[#2a1f17] border-[#a08060]'}`}>🧽 Eraser</button>
        <button type="button" onClick={undo} className="px-3 py-1.5 rounded-lg border-2 font-semibold bg-[#fdf9f4] text-[#2a1f17] border-[#a08060]">↶ Undo</button>
        <button type="button" onClick={clearAll} className="px-3 py-1.5 rounded-lg border-2 font-semibold bg-[#fdf9f4] text-[#2a1f17] border-[#a08060]">Start over</button>
      </div>
      <div className="relative mx-auto w-full max-w-[min(90vw,70dvh)] aspect-square rounded-2xl overflow-hidden border-2 border-[#e8d79f] bg-white select-none">
        <canvas ref={canvasRef} width={SIZE} height={SIZE} className="absolute inset-0 w-full h-full"
          style={{ touchAction: 'none' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={imageUrl} alt="" draggable={false} className="absolute inset-0 w-full h-full object-contain pointer-events-none" style={{ mixBlendMode: 'multiply' }} />
      </div>
      {saved && <p className="text-center text-sm text-[#5a4a3a]">{saved === 'saving' ? 'Saving to the session…' : saved === 'saved' ? '✓ Saved to the session transcript' : 'Couldn’t save it to the session.'}</p>}
      {done ? <Finished /> : (
        <div className="text-center">
          <button type="button" onClick={finish} className="bg-[#C9A435] text-[#2a1f17] border-2 border-[#ab8b2d] px-6 py-2.5 rounded-full font-bold">✓ I&apos;m done</button>
        </div>
      )}
    </div>
  )
}
