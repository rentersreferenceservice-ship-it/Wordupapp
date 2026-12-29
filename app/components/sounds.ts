'use client'

// Short game sounds — auditory feedback (the A in VAKT). Made with the Web
// Audio API so there are no sound files to load.
//
// Tablets are picky about sound:
// - one shared AudioContext, resumed on every tap (a new context per tap
//   often starts "suspended" and plays nothing)
// - iPad/iPhone mute web sounds when the silent switch is on, unless the
//   page asks for "playback" audio, which we do where it's supported.

let ctx: AudioContext | null = null

export function audio(): AudioContext | null {
  try {
    if (!ctx) {
      const nav = navigator as unknown as { audioSession?: { type: string } }
      if (nav.audioSession) nav.audioSession.type = 'playback'
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      ctx = new AC()
    }
    if (ctx.state !== 'running') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

function tone(freq: number, start: number, length: number, opts: { type?: OscillatorType; endFreq?: number; volume?: number } = {}) {
  const c = audio()
  if (!c) return
  try {
    const t = c.currentTime + start
    const osc = c.createOscillator()
    const gain = c.createGain()
    osc.type = opts.type ?? 'sine'
    osc.frequency.setValueAtTime(freq, t)
    if (opts.endFreq) osc.frequency.exponentialRampToValueAtTime(opts.endFreq, t + length)
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(opts.volume ?? 0.3, t + 0.01)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
    osc.connect(gain).connect(c.destination)
    osc.start(t)
    osc.stop(t + length + 0.02)
  } catch {}
}

/** Bubble pop. */
export function playPop() {
  tone(750, 0, 0.13, { endFreq: 140, volume: 0.35 })
}

/** Right answer: two quick rising notes ("ding-ding"). */
export function playCorrect() {
  tone(660, 0, 0.12, { type: 'triangle', volume: 0.3 })
  tone(990, 0.1, 0.2, { type: 'triangle', volume: 0.3 })
}

/** Wrong answer: a soft low "uh-oh" — gentle, not harsh. */
export function playWrong() {
  tone(330, 0, 0.16, { type: 'triangle', volume: 0.25 })
  tone(247, 0.15, 0.24, { type: 'triangle', volume: 0.25 })
}

/** One musical note (Copy My Taps pads). */
export function playNote(freq: number) {
  tone(freq, 0, 0.35, { type: 'triangle', volume: 0.3 })
}

/** Finished the game or level: a short happy run of notes. */
export function playWin() {
  ;[523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.22, { type: 'triangle', volume: 0.28 }))
}
