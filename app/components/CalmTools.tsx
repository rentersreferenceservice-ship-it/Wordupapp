'use client'

import { useEffect, useRef, useState } from 'react'
import { audio } from './sounds'

// Calm Corner: tools to help a speller settle when their sensory system is
// overloaded. Everything is gentle and open-ended (no scores, no timers), and
// every sound is made by the browser (Web Audio) — no sound files.

export type CalmToolKey = 'ineed' | 'breathe' | 'sounds' | 'lava' | 'snow' | 'heavy' | 'lazy8'

export const CALM_TOOLS: { key: CalmToolKey; emoji: string; name: string; desc: string }[] = [
  { key: 'ineed', emoji: '🙋', name: 'I need…', desc: 'Six big picture buttons to say what’s wrong — too loud, too bright, a break, to move, a squeeze, the bathroom. Tapping one says it out loud.' },
  { key: 'breathe', emoji: '🌸', name: 'Breathing Buddy', desc: 'Smell the flower, blow out the candle. A soft circle grows and shrinks with each breath, with gentle breath sounds and singing bowls.' },
  { key: 'sounds', emoji: '🌧️', name: 'Calming Sounds', desc: 'Gentle rain, ocean waves, soft white noise or brown noise — each with a slow, matching picture.' },
  { key: 'lava', emoji: '🫧', name: 'Lava Lamp', desc: 'Warm blobs slowly rise and fall, with soft little bloops.' },
  { key: 'snow', emoji: '❄️', name: 'Snow Globe', desc: 'Tap to swirl the snow, then watch it slowly settle.' },
  { key: 'heavy', emoji: '💪', name: 'Heavy Work', desc: 'Deep-pressure body breaks: wall push, chair push-up, big hug squeeze, palm press, finger pull — with a slow count.' },
  { key: 'lazy8', emoji: '♾️', name: 'Lazy 8', desc: 'Follow the slow sideways figure 8 with a finger — or wave scarves along with it. A soft tone follows it side to side.' },
]

// ── Sound helpers ────────────────────────────────────────────────────────
type Stop = () => void
function noiseBuffer(ac: AudioContext, kind: 'white' | 'brown'): AudioBuffer {
  const len = ac.sampleRate * 4, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0)
  let last = 0
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1
    if (kind === 'white') d[i] = w
    else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5 }
  }
  return buf
}
function loopNoise(ac: AudioContext, kind: 'white' | 'brown', out: AudioNode): AudioBufferSourceNode {
  const src = ac.createBufferSource(); src.buffer = noiseBuffer(ac, kind); src.loop = true; src.connect(out); src.start(); return src
}
/** A struck singing bowl: a few slowly fading partials. */
function bowl(ac: AudioContext, out: AudioNode, base = 196, volume = 0.18) {
  const t = ac.currentTime
  for (const [mult, v] of [[1, 1], [2.71, 0.45], [5.15, 0.18]] as const) {
    const o = ac.createOscillator(), g = ac.createGain()
    o.frequency.value = base * mult
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(volume * v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 7)
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 7.2)
  }
}
/** A soft breath: filtered noise that rises (in) or falls (out). */
function breath(ac: AudioContext, out: AudioNode, seconds: number, inhale: boolean) {
  const t = ac.currentTime
  const src = ac.createBufferSource(); src.buffer = noiseBuffer(ac, 'white')
  const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.8
  f.frequency.setValueAtTime(inhale ? 350 : 1100, t); f.frequency.linearRampToValueAtTime(inhale ? 1100 : 300, t + seconds)
  const g = ac.createGain()
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + seconds * 0.35); g.gain.linearRampToValueAtTime(0, t + seconds)
  src.connect(f); f.connect(g); g.connect(out); src.start(t); src.stop(t + seconds + 0.1)
}
function bloop(ac: AudioContext, out: AudioNode, delay = 0) {
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain()
  // A rising "bloop", like a bubble breaking the surface.
  o.type = 'sine'; o.frequency.setValueAtTime(140 + Math.random() * 60, t); o.frequency.exponentialRampToValueAtTime(380 + Math.random() * 160, t + 0.16)
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.4, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3)
  o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.35)
}
function chime(ac: AudioContext, out: AudioNode) {
  const notes = [1046, 1318, 1568, 1760, 2093]
  for (let i = 0; i < 5; i++) {
    const t = ac.currentTime + i * 0.12 + Math.random() * 0.05, o = ac.createOscillator(), g = ac.createGain()
    o.frequency.value = notes[Math.floor(Math.random() * notes.length)]
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4)
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 1.5)
  }
}
/** A master volume node for one tool; fades out and disconnects on stop. */
function master(ac: AudioContext, volume: number): { node: GainNode; stop: Stop } {
  const g = ac.createGain(); g.gain.value = 0; g.connect(ac.destination)
  g.gain.linearRampToValueAtTime(volume, ac.currentTime + 1.2)
  return { node: g, stop: () => { const t = ac.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.6); setTimeout(() => g.disconnect(), 800) } }
}
function speak(text: string) {
  try { if (!window.speechSynthesis) return; window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 0.9; window.speechSynthesis.speak(u) } catch {}
}

const btn = 'px-4 py-2 rounded-xl text-sm font-semibold border-2'

/** Settings tucked into a small "⚙ Options" button so the picture fills the screen. */
function Options({ children, startOpen = false }: { children: React.ReactNode; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen)
  return (
    <div className="absolute left-3 bottom-3 right-3 z-20 flex justify-start pointer-events-none">
      {open
        ? <div className="pointer-events-auto bg-white/95 rounded-2xl p-3 shadow-xl space-y-2 max-w-full">
            {children}
            <div className="text-right"><button type="button" onClick={() => setOpen(false)} className="text-sm font-semibold text-[#5a4a3a] underline">Hide options</button></div>
          </div>
        : <button type="button" onClick={() => setOpen(true)} className="pointer-events-auto bg-white/70 backdrop-blur rounded-full px-4 py-2 text-sm font-semibold text-[#2a1f17] shadow">⚙ Options</button>}
    </div>
  )
}
const chip = (on: boolean) => `px-3 py-1.5 rounded-lg text-sm border-2 ${on ? 'bg-[#2a1f17] text-white border-[#a08060]' : 'bg-white border-gray-200 text-gray-700'}`

// ── I need… ──────────────────────────────────────────────────────────────
const NEEDS = [
  { e: '🔊', label: 'Too loud', say: 'It is too loud.' },
  { e: '💡', label: 'Too bright', say: 'It is too bright.' },
  { e: '✋', label: 'A break', say: 'I need a break.' },
  { e: '🏃', label: 'To move', say: 'I need to move.' },
  { e: '🤗', label: 'A squeeze', say: 'I need a squeeze.' },
  { e: '🚻', label: 'Bathroom', say: 'I need the bathroom.' },
]
function INeed() {
  const [chosen, setChosen] = useState<typeof NEEDS[number] | null>(null)
  if (chosen) return (
    <div className="text-center py-8 space-y-5">
      <p className="text-[140px] leading-none">{chosen.e}</p>
      <p className="text-4xl font-bold text-[#2a1f17]">{chosen.say}</p>
      <div className="flex justify-center gap-3">
        <button type="button" onClick={() => speak(chosen.say)} className={`${btn} border-[#a08060] text-[#5a4a3a]`}>🔈 Say it again</button>
        <button type="button" onClick={() => setChosen(null)} className={`${btn} bg-[#2a1f17] text-white border-[#2a1f17]`}>← Back</button>
      </div>
    </div>
  )
  return (
    <div>
      <p className="text-center text-xl font-semibold text-gray-800 mb-4">I need…</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 max-w-2xl mx-auto">
        {NEEDS.map(n => (
          <button key={n.label} type="button" onClick={() => { speak(n.say); setChosen(n) }}
            className="aspect-square rounded-3xl bg-[#fbf5e3] border-4 border-[#e8d79f] flex flex-col items-center justify-center gap-2 hover:bg-[#f5ecd2]">
            <span className="text-7xl sm:text-8xl leading-none">{n.e}</span>
            <span className="text-xl sm:text-2xl font-bold text-[#2a1f17]">{n.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

// ── Breathing Buddy ──────────────────────────────────────────────────────
const PACES = { slow: { inS: 4, outS: 6 }, gentle: { inS: 3, outS: 4 } }
function BreathingBuddy() {
  const [mode, setMode] = useState<'flower' | 'balloon' | 'circle'>('flower')
  const [pace, setPace] = useState<keyof typeof PACES>('slow')
  const [soundOn, setSoundOn] = useState(true)
  const [bowlsOn, setBowlsOn] = useState(true)
  const [running, setRunning] = useState(false)
  const [phase, setPhase] = useState<'in' | 'out'>('in')
  const [count, setCount] = useState(0)
  const out = useRef<{ node: GainNode; stop: Stop } | null>(null)

  useEffect(() => {
    if (!running) return
    const ac = audio(); if (ac) out.current = master(ac, 1)
    const { inS, outS } = PACES[pace]
    let alive = true, timer = 0, bowlTimer = 0
    const step = (p: 'in' | 'out') => {
      if (!alive) return
      setPhase(p)
      if (p === 'in') setCount(c => c + 1)
      if (ac && out.current && soundOn) breath(ac, out.current.node, p === 'in' ? inS : outS, p === 'in')
      timer = window.setTimeout(() => step(p === 'in' ? 'out' : 'in'), (p === 'in' ? inS : outS) * 1000)
    }
    step('in')
    if (ac && out.current && bowlsOn) {
      const ring = () => { if (alive && out.current) bowl(ac, out.current.node, [196, 174.6, 220][Math.floor(Math.random() * 3)]); bowlTimer = window.setTimeout(ring, 11000) }
      ring()
    }
    return () => { alive = false; clearTimeout(timer); clearTimeout(bowlTimer); out.current?.stop(); out.current = null }
  }, [running, pace, soundOn, bowlsOn])

  const { inS, outS } = PACES[pace]
  const big = running && phase === 'in'
  const words = mode === 'flower' ? (phase === 'in' ? 'Smell the flower…' : 'Blow out the candle…') : mode === 'balloon' ? (phase === 'in' ? 'Breathe in… fill the balloon' : 'Breathe out… let it go') : (phase === 'in' ? 'Breathe in…' : 'Breathe out…')
  const icon = mode === 'flower' ? (phase === 'in' ? '🌸' : '🕯️') : mode === 'balloon' ? '🎈' : ''
  return (
    <div className="relative w-full h-full bg-gradient-to-b from-indigo-50 to-sky-100 flex items-center justify-center overflow-hidden"
      onClick={() => { if (!running) { setCount(0); setRunning(true) } }}>
      <div className="absolute rounded-full bg-gradient-to-br from-sky-200 to-indigo-200 shadow-inner"
        style={{ width: 'min(80vw, 70vh)', aspectRatio: '1', transform: `scale(${big ? 1 : 0.45})`, transition: `transform ${phase === 'in' ? inS : outS}s ease-in-out` }} />
      <div className="relative text-center px-4">
        {icon && <p className="text-[120px] leading-none mb-3" style={{ transform: `scale(${mode === 'balloon' && big ? 1.4 : 1})`, transition: `transform ${phase === 'in' ? inS : outS}s ease-in-out` }}>
          {mode === 'flower' && phase === 'out' && running ? <span className="inline-block animate-pulse">🕯️</span> : icon}</p>}
        <p className="text-4xl font-semibold text-indigo-900">{running ? words : 'Tap anywhere to start'}</p>
        {running && <p className="text-indigo-700 mt-2 text-lg">Breaths: {count}</p>}
      </div>
      <div onClick={e => e.stopPropagation()}>
        <Options>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={chip(mode === 'flower')} onClick={() => setMode('flower')}>🌸 Flower &amp; candle</button>
            <button type="button" className={chip(mode === 'balloon')} onClick={() => setMode('balloon')}>🎈 Balloon</button>
            <button type="button" className={chip(mode === 'circle')} onClick={() => setMode('circle')}>⚪ Just a circle</button>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={chip(pace === 'slow')} onClick={() => setPace('slow')}>Slow</button>
            <button type="button" className={chip(pace === 'gentle')} onClick={() => setPace('gentle')}>A little quicker</button>
            <button type="button" className={chip(soundOn)} onClick={() => setSoundOn(v => !v)}>{soundOn ? '🔈 Breath sounds on' : '🔇 Breath sounds off'}</button>
            <button type="button" className={chip(bowlsOn)} onClick={() => setBowlsOn(v => !v)}>{bowlsOn ? '🔔 Singing bowls on' : '🔕 Singing bowls off'}</button>
          </div>
          {running && <button type="button" onClick={() => setRunning(false)} className={`${btn} bg-[#2a1f17] text-white border-[#2a1f17]`}>⏸ Pause</button>}
        </Options>
      </div>
    </div>
  )
}

// ── Calming Sounds (each with its own picture) ───────────────────────────
type SoundKey = 'rain' | 'ocean' | 'white' | 'brown'
const SOUNDS: { key: SoundKey; e: string; label: string }[] = [
  { key: 'rain', e: '🌧️', label: 'Gentle rain' }, { key: 'ocean', e: '🌊', label: 'Ocean waves' },
  { key: 'white', e: '☁️', label: 'Soft white noise' }, { key: 'brown', e: '🟤', label: 'Brown noise' },
]
function startSound(ac: AudioContext, key: SoundKey, out: AudioNode): Stop {
  const stops: Stop[] = []
  if (key === 'rain') {
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 500
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5000
    const g = ac.createGain(); g.gain.value = 0.35
    hp.connect(lp); lp.connect(g); g.connect(out)
    const src = loopNoise(ac, 'white', hp); stops.push(() => src.stop())
    // Occasional soft drips.
    let alive = true
    const drip = () => {
      if (!alive) return
      const t = ac.currentTime, o = ac.createOscillator(), dg = ac.createGain()
      o.frequency.setValueAtTime(1400 + Math.random() * 900, t); o.frequency.exponentialRampToValueAtTime(500, t + 0.08)
      dg.gain.setValueAtTime(0.025, t); dg.gain.exponentialRampToValueAtTime(0.0001, t + 0.1)
      o.connect(dg); dg.connect(out); o.start(t); o.stop(t + 0.12)
      setTimeout(drip, 120 + Math.random() * 600)
    }
    drip(); stops.push(() => { alive = false })
  } else if (key === 'ocean') {
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900
    const g = ac.createGain(); g.gain.value = 0.4
    const lfo = ac.createOscillator(), lfoGain = ac.createGain(); lfo.frequency.value = 0.09; lfoGain.gain.value = 0.32
    lfo.connect(lfoGain); lfoGain.connect(g.gain); lfo.start()
    lp.connect(g); g.connect(out)
    const src = loopNoise(ac, 'brown', lp); stops.push(() => { src.stop(); lfo.stop() })
  } else {
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = key === 'white' ? 7000 : 1200
    const g = ac.createGain(); g.gain.value = key === 'white' ? 0.12 : 0.5
    lp.connect(g); g.connect(out)
    const src = loopNoise(ac, key === 'white' ? 'white' : 'brown', lp); stops.push(() => src.stop())
  }
  return () => stops.forEach(s => { try { s() } catch {} })
}
function RainCanvas() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!, x = c.getContext('2d')!
    let raf = 0
    const drops = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), v: 0.004 + Math.random() * 0.004, l: 8 + Math.random() * 14 }))
    const draw = () => {
      c.width = c.clientWidth; c.height = c.clientHeight
      x.fillStyle = '#334155'; x.fillRect(0, 0, c.width, c.height)
      x.strokeStyle = 'rgba(186, 230, 253, 0.55)'; x.lineWidth = 1.5
      for (const d of drops) { d.y += d.v; if (d.y > 1) { d.y = -0.05; d.x = Math.random() } x.beginPath(); x.moveTo(d.x * c.width, d.y * c.height); x.lineTo(d.x * c.width - 2, d.y * c.height + d.l); x.stroke() }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])
  return <canvas ref={ref} className="absolute inset-0 w-full h-full" />
}
function CalmingSounds() {
  const [on, setOn] = useState<SoundKey | null>(null)
  const [vol, setVol] = useState(0.7)
  const out = useRef<{ node: GainNode; stop: Stop } | null>(null)
  useEffect(() => {
    if (!on) return
    const ac = audio(); if (!ac) return
    out.current = master(ac, vol)
    const stop = startSound(ac, on, out.current.node)
    const m = out.current
    return () => { m.stop(); setTimeout(stop, 700); out.current = null }
  }, [on]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const ac = audio(); if (ac && out.current) out.current.node.gain.setTargetAtTime(vol, ac.currentTime, 0.2) }, [vol])
  return (
    <div className="relative w-full h-full overflow-hidden">
      {on === 'rain' ? <RainCanvas />
        : on === 'ocean' ? <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg,#bae6fd 0%,#7dd3fc 40%,#0ea5e9 41%,#0369a1 100%)' }}><div className="absolute left-0 right-0 top-[38%] h-12 rounded-[50%] bg-white/40 calm-swell" /></div>
        : on === 'white' ? <div className="absolute inset-0 calm-drift" style={{ background: 'radial-gradient(circle at 30% 40%,#f8fafc,#e2e8f0 40%,#cbd5e1)' }} />
        : on === 'brown' ? <div className="absolute inset-0 calm-drift" style={{ background: 'radial-gradient(circle at 60% 50%,#d6b48c,#a47148 45%,#6b4423)' }} />
        : <div className="absolute inset-0 bg-[#fbf5e3]" />}
      {/* Pick a sound first; once one is playing, the choices tuck away. */}
      <Options key={on ?? 'none'} startOpen={!on}>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {SOUNDS.map(s => (
            <button key={s.key} type="button" onClick={() => setOn(o => (o === s.key ? null : s.key))}
              className={`rounded-2xl border-4 py-3 px-2 flex flex-col items-center gap-1 ${on === s.key ? 'bg-[#2a1f17] text-white border-[#2a1f17]' : 'bg-white border-[#e8d79f] text-[#2a1f17]'}`}>
              <span className="text-4xl">{s.e}</span><span className="font-bold text-sm">{s.label}</span>
              <span className="text-xs opacity-80">{on === s.key ? 'Playing — tap to stop' : 'Tap to play'}</span>
            </button>
          ))}
        </div>
        <label className="flex items-center gap-3 justify-center text-sm text-gray-600">🔈 <input type="range" min={0.1} max={1} step={0.05} value={vol} onChange={e => setVol(Number(e.target.value))} className="w-48" /> 🔊</label>
      </Options>
    </div>
  )
}

// ── Lava Lamp ────────────────────────────────────────────────────────────
const LAVA_COLORS = [{ a: '#fb923c', b: '#7c2d12' }, { a: '#f472b6', b: '#4c1d95' }, { a: '#60a5fa', b: '#0f172a' }, { a: '#4ade80', b: '#14532d' }]
function LavaLamp() {
  const [color, setColor] = useState(0)
  const [soundOn, setSoundOn] = useState(true)
  const [vol, setVol] = useState(0.8)
  const [t, setT] = useState(0)
  const mRef = useRef<{ node: GainNode; stop: Stop } | null>(null)
  useEffect(() => { let raf = 0; const s = performance.now(); const f = (n: number) => { setT((n - s) / 1000); raf = requestAnimationFrame(f) }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf) }, [])
  useEffect(() => {
    if (!soundOn) return
    const ac = audio(); if (!ac) return
    const m = master(ac, vol); mRef.current = m
    // A soft, low bubbling underneath, so there's always a gentle sound.
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320
    const bed = ac.createGain(); bed.gain.value = 0.18
    lp.connect(bed); bed.connect(m.node)
    const src = loopNoise(ac, 'brown', lp)
    // Bloops every second or two — sometimes a quick double.
    let alive = true, timer = 0
    const go = () => {
      if (!alive) return
      bloop(ac, m.node)
      if (Math.random() < 0.35) bloop(ac, m.node, 0.18 + Math.random() * 0.12)
      timer = window.setTimeout(go, 900 + Math.random() * 1600)
    }
    timer = window.setTimeout(go, 600)
    return () => { alive = false; clearTimeout(timer); m.stop(); setTimeout(() => { try { src.stop() } catch {} }, 800); mRef.current = null }
  }, [soundOn]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const ac = audio(); if (ac && mRef.current) mRef.current.node.gain.setTargetAtTime(vol, ac.currentTime, 0.2) }, [vol])
  const c = LAVA_COLORS[color]
  const blobs = [0, 1, 2, 3, 4].map(i => ({ x: 50 + 18 * Math.sin(t * 0.13 + i * 1.7), y: 50 + 40 * Math.sin(t * (0.07 + i * 0.012) + i * 2.1), r: 9 + 4 * Math.sin(t * 0.2 + i) }))
  return (
    <div className="relative w-full h-full bg-black flex items-center justify-center">
      <div className="h-[92%] aspect-[1/2] max-w-[92%] rounded-[40%_40%_30%_30%/20%_20%_10%_10%] overflow-hidden border-8 border-gray-600" style={{ background: c.b }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full h-full">
          <defs><filter id="goo"><feGaussianBlur stdDeviation="3" /><feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9" /></filter></defs>
          <g filter="url(#goo)" fill={c.a}>{blobs.map((b, i) => <ellipse key={i} cx={b.x} cy={b.y} rx={b.r} ry={b.r * 1.3} />)}<ellipse cx="50" cy="104" rx="60" ry="10" /></g>
        </svg>
      </div>
      <Options>
        <div className="flex gap-2 flex-wrap items-center">
          {LAVA_COLORS.map((l, i) => <button key={i} type="button" onClick={() => setColor(i)} aria-label={`color ${i + 1}`} className={`w-10 h-10 rounded-full border-4 ${color === i ? 'border-[#2a1f17]' : 'border-white'}`} style={{ background: l.a }} />)}
          <button type="button" className={chip(soundOn)} onClick={() => setSoundOn(v => !v)}>{soundOn ? '🔈 Bloops on' : '🔇 Bloops off'}</button>
        </div>
        <label className="flex items-center gap-3 text-sm text-gray-600">🔈 <input type="range" min={0.1} max={1} step={0.05} value={vol} onChange={e => setVol(Number(e.target.value))} className="w-48" /> 🔊</label>
      </Options>
    </div>
  )
}

// ── Snow Globe ───────────────────────────────────────────────────────────
function SnowGlobe() {
  const ref = useRef<HTMLCanvasElement>(null)
  const flakes = useRef(Array.from({ length: 180 }, () => ({ x: Math.random(), y: 0.75 + Math.random() * 0.2, vx: 0, vy: 0, r: 1.5 + Math.random() * 2.5 })))
  useEffect(() => {
    const c = ref.current!, x = c.getContext('2d')!
    let raf = 0
    const draw = () => {
      c.width = c.clientWidth; c.height = c.clientHeight
      const g = x.createLinearGradient(0, 0, 0, c.height); g.addColorStop(0, '#1e3a8a'); g.addColorStop(1, '#60a5fa')
      x.fillStyle = g; x.fillRect(0, 0, c.width, c.height)
      x.font = `${c.height * 0.22}px serif`; x.textAlign = 'center'; x.fillText('🏡', c.width * 0.5, c.height * 0.93); x.fillText('🌲', c.width * 0.22, c.height * 0.93); x.fillText('🌲', c.width * 0.8, c.height * 0.93)
      x.fillStyle = 'rgba(255,255,255,0.92)'
      for (const f of flakes.current) {
        f.vx *= 0.985; f.vy = f.vy * 0.985 + 0.00004
        f.vx += (Math.random() - 0.5) * 0.00008
        f.x += f.vx; f.y += f.vy
        if (f.x < 0) { f.x = 0; f.vx = Math.abs(f.vx) } if (f.x > 1) { f.x = 1; f.vx = -Math.abs(f.vx) }
        if (f.y < 0) { f.y = 0; f.vy = Math.abs(f.vy) }
        if (f.y > 0.97) { f.y = 0.97; f.vy = 0; f.vx *= 0.5 }
        x.beginPath(); x.arc(f.x * c.width, f.y * c.height, f.r, 0, Math.PI * 2); x.fill()
      }
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [])
  function shake() {
    for (const f of flakes.current) { f.vx = (Math.random() - 0.5) * 0.02; f.vy = -0.008 - Math.random() * 0.014 }
    const ac = audio(); if (ac) { const m = master(ac, 1); chime(ac, m.node); setTimeout(m.stop, 2000) }
  }
  return (
    <div className="relative w-full h-full bg-[#0b1530] flex items-center justify-center" onClick={shake}>
      <button type="button" aria-label="shake the snow globe" onClick={e => { e.stopPropagation(); shake() }} className="block w-[min(92vw,86vh)] aspect-square rounded-full overflow-hidden border-8 border-sky-200/70 shadow-2xl">
        <canvas ref={ref} className="w-full h-full" />
      </button>
      <p className="absolute bottom-4 left-0 right-0 text-center text-sky-100/80 text-lg pointer-events-none">Tap to swirl the snow ❄️</p>
    </div>
  )
}

// ── Heavy Work ───────────────────────────────────────────────────────────
const HEAVY = [
  { e: '🧱', name: 'Wall push', steps: ['Stand facing a wall, arms straight out.', 'Put both hands flat on the wall.', 'Push the wall hard, like you’re trying to move it.'], count: 10 },
  { e: '🪑', name: 'Chair push-up', steps: ['Sit in a sturdy chair. Hands on the seat beside you.', 'Push down and lift your bottom a little off the seat.', 'Lower slowly. Do it again.'], count: 5 },
  { e: '🤗', name: 'Big hug squeeze', steps: ['Wrap your arms around yourself.', 'Squeeze tight, like a big bear hug.', 'Breathe slowly while you squeeze.'], count: 10 },
  { e: '🙏', name: 'Palm press', steps: ['Put your palms together in front of your chest.', 'Press them together hard.', 'Keep breathing slowly.'], count: 10 },
  { e: '🫱', name: 'Finger pull', steps: ['Curl your fingers and hook your hands together.', 'Pull your hands apart — but don’t let go!', 'Keep pulling, nice and strong.'], count: 10 },
]
function HeavyWork() {
  const [i, setI] = useState(0)
  const [n, setN] = useState<number | null>(null)
  const [sayIt, setSayIt] = useState(true)
  const ex = HEAVY[i]
  useEffect(() => {
    if (n === null || n >= ex.count) return
    const t = setTimeout(() => { setN(v => (v ?? 0) + 1); if (sayIt) speak(String((n ?? 0) + 1)) }, 1300)
    return () => clearTimeout(t)
  }, [n, ex.count, sayIt])
  return (
    <div className="space-y-5 text-center">
      <div className="flex justify-center gap-2 flex-wrap">
        {HEAVY.map((h, k) => <button key={h.name} type="button" className={chip(k === i)} onClick={() => { setI(k); setN(null) }}>{h.e} {h.name}</button>)}
      </div>
      <p className="text-8xl leading-none">{ex.e}</p>
      <h3 className="text-3xl font-bold text-gray-900">{ex.name}</h3>
      <ol className="space-y-2 max-w-xl mx-auto text-left">
        {ex.steps.map((s, k) => <li key={k} className="flex gap-3 text-xl text-gray-800"><span className="font-bold text-[#8a7060]">{k + 1}.</span><span>{s}</span></li>)}
      </ol>
      {n === null
        ? <button type="button" onClick={() => { setN(0); if (sayIt) speak('Ready. Go.') }} className={`${btn} bg-[#2a1f17] text-white border-[#2a1f17] text-lg px-8 py-3`}>▶ Count with me ({ex.count})</button>
        : <div className="space-y-2">
            <p className="text-7xl font-bold text-[#5a4a3a]">{n >= ex.count ? '✓' : n}</p>
            {n >= ex.count && <div className="flex justify-center gap-2">
              <button type="button" onClick={() => setN(0)} className={`${btn} border-[#a08060] text-[#5a4a3a]`}>↻ Again</button>
              {i < HEAVY.length - 1 && <button type="button" onClick={() => { setI(i + 1); setN(null) }} className={`${btn} bg-[#2a1f17] text-white border-[#2a1f17]`}>Next: {HEAVY[i + 1].name} →</button>}
            </div>}
          </div>}
      <button type="button" className={chip(sayIt)} onClick={() => setSayIt(v => !v)}>{sayIt ? '🔈 Counting out loud' : '🔇 Counting quietly'}</button>
    </div>
  )
}

// ── Lazy 8 ───────────────────────────────────────────────────────────────
const LAP: Record<string, number> = { slow: 10, slower: 15, slowest: 22 }
function Lazy8() {
  const [speed, setSpeed] = useState<keyof typeof LAP>('slower')
  const [soundOn, setSoundOn] = useState(true)
  const [scarf, setScarf] = useState(false)
  const [t, setT] = useState(0)
  const tone = useRef<{ o: OscillatorNode; pan: StereoPannerNode; m: { node: GainNode; stop: Stop } } | null>(null)
  useEffect(() => { let raf = 0; const s = performance.now(); const f = (n: number) => { setT((n - s) / 1000); raf = requestAnimationFrame(f) }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf) }, [])
  useEffect(() => {
    if (!soundOn) return
    const ac = audio(); if (!ac || !ac.createStereoPanner) return
    const m = master(ac, 0.08), o = ac.createOscillator(), pan = ac.createStereoPanner()
    o.type = 'sine'; o.frequency.value = 262; o.connect(pan); pan.connect(m.node); o.start()
    tone.current = { o, pan, m }
    return () => { m.stop(); setTimeout(() => { try { o.stop() } catch {} }, 800); tone.current = null }
  }, [soundOn])
  // Figure 8 lying on its side (a lemniscate): x swings side to side, y makes the loops.
  const a = (t / LAP[speed]) * Math.PI * 2
  const x = 50 + 40 * Math.sin(a), y = 50 + 22 * Math.sin(2 * a)
  useEffect(() => {
    const ac = audio(); if (!ac || !tone.current) return
    tone.current.pan.pan.setTargetAtTime((x - 50) / 42, ac.currentTime, 0.05)
    tone.current.o.frequency.setTargetAtTime(220 + (100 - y) * 2.2, ac.currentTime, 0.1)
  }, [x, y])
  const path = Array.from({ length: 121 }, (_, i) => { const b = (i / 120) * Math.PI * 2; return `${i ? 'L' : 'M'} ${50 + 40 * Math.sin(b)} ${50 + 22 * Math.sin(2 * b)}` }).join(' ')
  return (
    <div className="relative w-full h-full bg-gradient-to-b from-violet-50 to-pink-50 overflow-hidden">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
        <path d={path} fill="none" stroke="#ddd6fe" vectorEffect="non-scaling-stroke" style={{ strokeWidth: scarf ? 40 : 30 }} strokeLinecap="round" />
      </svg>
      <span className="absolute pointer-events-none leading-none" style={{ left: `${x}%`, top: `${y}%`, transform: 'translate(-50%, -50%)', fontSize: scarf ? 110 : 64 }}>⭐</span>
      <p className="absolute top-3 left-0 right-0 text-center text-lg font-semibold text-violet-900/80 pointer-events-none">{scarf ? 'Wave your scarves along with the star.' : 'Follow the star with your finger, round and round.'}</p>
      <Options>
        <div className="flex gap-2 flex-wrap">
          {(['slow', 'slower', 'slowest'] as const).map(sp => <button key={sp} type="button" className={chip(speed === sp)} onClick={() => setSpeed(sp)}>{sp[0].toUpperCase() + sp.slice(1)}</button>)}
          <button type="button" className={chip(soundOn)} onClick={() => setSoundOn(v => !v)}>{soundOn ? '🔈 Tone on' : '🔇 Tone off'}</button>
          <button type="button" className={chip(scarf)} onClick={() => setScarf(v => !v)}>🧣 Scarf mode (extra big)</button>
        </div>
      </Options>
    </div>
  )
}

/** Tools that are a picture to look at — shown full screen with just a Done button. */
export const FULL_SCREEN_CALM: CalmToolKey[] = ['breathe', 'sounds', 'lava', 'snow', 'lazy8']

export default function CalmTool({ tool, full = false }: { tool: CalmToolKey; full?: boolean }) {
  if (FULL_SCREEN_CALM.includes(tool)) return <div className={full ? 'w-full h-full' : 'w-full h-[78vh] rounded-3xl overflow-hidden'}><CalmInner tool={tool} /></div>
  return <CalmInner tool={tool} />
}

function CalmInner({ tool }: { tool: CalmToolKey }) {
  // Stop any speech when leaving a tool.
  useEffect(() => () => { try { window.speechSynthesis?.cancel() } catch {} }, [])
  switch (tool) {
    case 'ineed': return <INeed />
    case 'breathe': return <BreathingBuddy />
    case 'sounds': return <CalmingSounds />
    case 'lava': return <LavaLamp />
    case 'snow': return <SnowGlobe />
    case 'heavy': return <HeavyWork />
    case 'lazy8': return <Lazy8 />
  }
}
