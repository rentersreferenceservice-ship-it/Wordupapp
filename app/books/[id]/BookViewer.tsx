'use client'

import { track } from '@/lib/track'
import { useState, useRef, useEffect } from 'react'
import type { Book } from '@/lib/bookStore'

const FLIP_MS = 480
// A little slower than everyday speech, so eyes can follow each word.
const READ_RATE = 0.85
// Milliseconds per 'unit' (a letter, or the gap after a word) at that rate,
// until this tablet's real speed has been measured.
const DEFAULT_MS_PER_UNIT = 55
const SPEED_KEY = `book-read-ms-per-unit-v2-${READ_RATE}`
const LEAD_MS = 120
// Word-by-word reading (tablets that don't report words) is a touch quicker,
// since each word is spoken on its own.
const WORD_RATE = 0.95
const BOUNDARY_KEY = 'book-tts-reports-words'

// The words of a page, with where each one starts — so the word being
// spoken can be lit up.
function splitWords(text: string): { word: string; start: number }[] {
  const out: { word: string; start: number }[] = []
  const re = /\S+/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) out.push({ word: m[0], start: m.index })
  return out
}

// Slides: the cover, each page, then a "The End" page.
const END_TEXT = 'The End'
function pageText(book: Book, index: number): string {
  if (index === 0) return book.title
  if (index === book.pages.length + 1) return END_TEXT
  return book.pages[index - 1]?.caption ?? ''
}

// Each word as its own piece, with the one being read lit up in gold.
function ReadAlong({ text, lit }: { text: string; lit: number | null }) {
  const words = splitWords(text)
  return (
    <>
      {words.map((w, i) => (
        <span key={i}>
          <span className={`rounded px-0.5 transition-colors duration-100 ${lit === i ? 'bg-[#C9A435] text-[#2a1f17]' : ''}`}>{w.word}</span>
          {i < words.length - 1 ? ' ' : ''}
        </span>
      ))}
    </>
  )
}

function PageCard({ book, index, lit = null, onRestart }: { book: Book; index: number; lit?: number | null; onRestart?: () => void }) {
  // The last slide: a clear ending, so the book doesn't just stop.
  if (index === book.pages.length + 1) {
    return (
      <div className="bg-white rounded-2xl shadow-2xl w-full h-full flex flex-col items-center justify-center p-6 overflow-hidden text-center">
        <p className="text-6xl mb-4">⭐</p>
        <h2 className="text-4xl sm:text-5xl font-bold text-[#2a1f17]"><ReadAlong text={END_TEXT} lit={lit} /></h2>
        <p className="text-[#8a7060] text-lg mt-3">{book.title}</p>
        {onRestart && (
          <button type="button" onClick={onRestart}
            className="relative z-30 mt-8 bg-[#C9A435] text-[#2a1f17] border-2 border-[#ab8b2d] px-6 py-3 rounded-full text-lg font-bold">↺ Read it again</button>
        )}
      </div>
    )
  }
  const isCover = index === 0
  const page = isCover ? null : book.pages[index - 1]
  const imageUrl = isCover ? book.coverImageUrl : page?.imageUrl

  return (
    // The words always get the room they need; the picture fills what's left.
    <div className="bg-white rounded-2xl shadow-2xl w-full h-full flex flex-col items-center p-4 overflow-hidden">
      {imageUrl ? (
        <div className="flex-1 min-h-0 w-full flex items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageUrl} alt={isCover ? book.title : `Page ${index}`} className="max-w-full max-h-full object-contain rounded-lg" draggable={false} />
        </div>
      ) : !isCover ? (
        <div className="flex-1 flex items-center text-gray-300 text-sm">No image</div>
      ) : <div className="flex-1" />}

      {/* The cover always shows the title (with the cover picture above it, if there is one). */}
      {isCover && (
        <div className="shrink-0 text-center mt-4 px-4 sm:px-6">
          <h1 className={`text-gray-900 font-bold ${imageUrl ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'}`}><ReadAlong text={book.title} lit={lit} /></h1>
          {book.subtitle && <p className="text-gray-500 text-sm mt-1">{book.subtitle}</p>}
          {book.author && <p className="text-gray-400 text-xs mt-2">by {book.author}</p>}
        </div>
      )}

      {!isCover && page?.caption && (
        <div className="shrink-0 mt-3 px-2 sm:px-4 max-w-lg text-center">
          <p className={`text-gray-900 leading-snug ${page.caption.length > 110 ? 'text-base sm:text-lg' : page.caption.length > 70 ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'}`}><ReadAlong text={page.caption} lit={lit} /></p>
        </div>
      )}
    </div>
  )
}

export default function BookViewer({ book }: { book: Book }) {
  const totalSlides = book.pages.length + 2 // cover + pages + The End
  const [index, setIndex] = useState(0)
  useEffect(() => { track('book_open', book.title) }, [book.id, book.title])
  useEffect(() => {
    const n = parseInt(new URLSearchParams(window.location.search).get('page') ?? '', 10)
    if (n > 0 && n <= book.pages.length + 2) setIndex(n - 1)
  }, [book.pages.length])
  const [flip, setFlip] = useState<{ fromIndex: number; dir: 'next' | 'prev'; animate: boolean } | null>(null)
  const [showHomeScreenTip, setShowHomeScreenTip] = useState(false)
  const [isIOS, setIsIOS] = useState(false)
  const touchStartX = useRef<number | null>(null)
  // Read to me: the tablet's own voice (the same one used for spelling).
  const [reading, setReading] = useState(false)
  const [lit, setLit] = useState<number | null>(null)
  const [canRead, setCanRead] = useState(false)
  const readToken = useRef(0)
  const fallbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => { setCanRead(typeof window !== 'undefined' && !!window.speechSynthesis) }, [])

  function stopReading() {
    readToken.current++
    if (fallbackTimer.current) { clearTimeout(fallbackTimer.current); fallbackTimer.current = null }
    try { window.speechSynthesis?.cancel() } catch {}
    setReading(false)
    setLit(null)
  }

  function readPage() {
    if (reading) { stopReading(); return }
    const text = pageText(book, index).trim()
    if (!text || !window.speechSynthesis) return
    stopReading()
    const token = ++readToken.current
    const words = splitWords(text)

    // Tablets that don't report which word they're saying (most Android
    // tablets): speak one word at a time, lighting each word exactly as it's
    // said — it can never drift. Tablets that do report words (most iPads)
    // read smoothly with the highlight following the voice.
    let reports: string | null = null
    try { reports = localStorage.getItem(BOUNDARY_KEY) } catch {}
    const wordByWord = reports === '0' || (reports === null && /Android/i.test(navigator.userAgent))
    if (wordByWord) {
      setReading(true)
      words.forEach((w, i) => {
        const wu = new SpeechSynthesisUtterance(w.word)
        wu.rate = WORD_RATE
        wu.onstart = () => { if (token === readToken.current) setLit(i) }
        if (i === words.length - 1) {
          wu.onend = wu.onerror = () => {
            if (token !== readToken.current) return
            setReading(false)
            setLit(null)
          }
        }
        window.speechSynthesis.speak(wu)
      })
      return
    }

    const u = new SpeechSynthesisUtterance(text)
    u.rate = READ_RATE
    let gotBoundary = false
    u.onboundary = (e: SpeechSynthesisEvent) => {
      if (token !== readToken.current || (e.name && e.name !== 'word')) return
      gotBoundary = true
      if (fallbackTimer.current) { clearTimeout(fallbackTimer.current); fallbackTimer.current = null }
      let k = 0
      for (let i = 0; i < words.length; i++) if (words[i].start <= e.charIndex) k = i
      setLit(k)
    }
    // Most tablets say which word they're on (onboundary above). If this one
    // doesn't, step through the words ourselves from the moment the voice
    // starts: each word gets time by its length, plus a pause after commas
    // and periods, at this tablet's measured speaking speed.
    const weight = (w: string) => w.replace(/[^\p{L}\p{N}]/gu, '').length + 1.5 + (/[.!?]["')]*$/.test(w) ? 5 : /[,;:]["')]*$/.test(w) ? 2.5 : 0)
    // The last word has no pause after it — the voice just stops.
    const weights = words.map((w, i) => (i === words.length - 1 ? w.word.replace(/[^\p{L}\p{N}]/gu, '').length + 1.5 : weight(w.word)))
    const total = weights.reduce((a, b) => a + b, 0)
    let unit = DEFAULT_MS_PER_UNIT
    try { const saved = parseFloat(localStorage.getItem(SPEED_KEY) ?? ''); if (saved >= 25 && saved <= 140) unit = saved } catch {}
    let startedAt = 0
    u.onstart = () => {
      if (token !== readToken.current) return
      startedAt = performance.now()
      setLit(0)
      let k = 0
      const step = () => {
        if (gotBoundary || token !== readToken.current) return
        k++
        if (k >= words.length) return
        setLit(k)
        fallbackTimer.current = setTimeout(step, weights[k] * unit)
      }
      // Light each word a moment early: the voice starts slightly before the
      // tablet reports it, so the highlight should lead, never lag.
      fallbackTimer.current = setTimeout(step, Math.max(0, weights[0] * unit - LEAD_MS))
    }
    u.onend = u.onerror = (e: SpeechSynthesisEvent) => {
      if (token !== readToken.current) return
      if (fallbackTimer.current) { clearTimeout(fallbackTimer.current); fallbackTimer.current = null }
      // Learn this tablet's real speed for next time (only from a full reading).
      // Remember whether this tablet reports words, so the next page uses the right way.
      if (e.type === 'end' && words.length >= 3) { try { localStorage.setItem(BOUNDARY_KEY, gotBoundary ? '1' : '0') } catch {} }
      if (e.type === 'end' && startedAt && words.length >= 3) {
        const measured = (performance.now() - startedAt) / total
        if (measured >= 25 && measured <= 140) {
          try { localStorage.setItem(SPEED_KEY, String(Math.round((unit + measured * 2) / 3))) } catch {}
        }
      }
      setReading(false)
      setLit(null)
    }
    setReading(true)
    window.speechSynthesis.speak(u)
  }

  // Load the pictures just ahead (and behind) while this page is being read,
  // so turning the page is instant.
  useEffect(() => {
    const urls = [index + 1, index + 2, index - 1]
      .map(i => (i === 0 ? book.coverImageUrl : book.pages[i - 1]?.imageUrl))
      .filter((u): u is string => !!u)
    urls.forEach(u => { const img = new Image(); img.src = u })
  }, [index, book])

  // Stop reading when the page turns or the book closes.
  useEffect(() => stopReading, [index]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setIsIOS(/iphone|ipad|ipod/i.test(navigator.userAgent))
  }, [])

  function goTo(newIndex: number, dir: 'next' | 'prev') {
    if (flip || newIndex < 0 || newIndex > totalSlides - 1) return
    stopReading()
    setFlip({ fromIndex: index, dir, animate: false })
    setIndex(newIndex)
    // Start the flip on the next frame so the initial (unrotated) state paints first.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      setFlip(f => f ? { ...f, animate: true } : f)
    }))
  }

  function next() { goTo(index + 1, 'next') }
  function prev() { goTo(index - 1, 'prev') }

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'ArrowRight') next()
      if (e.key === 'ArrowLeft') prev()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index, flip])

  function handleTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0].clientX
  }

  function handleTouchEnd(e: React.TouchEvent) {
    if (touchStartX.current == null) return
    const delta = e.changedTouches[0].clientX - touchStartX.current
    if (delta < -50) next()
    if (delta > 50) prev()
    touchStartX.current = null
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {})
    } else {
      document.documentElement.requestFullscreen().catch(() => {})
    }
  }

  return (
    <div
      className="h-[100dvh] bg-stone-800 flex flex-col items-center justify-center relative select-none overflow-hidden"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      <div className="w-full h-[100dvh] flex items-center justify-center px-4 pt-14 pb-24 sm:px-10" style={{ perspective: '1800px' }}>
        <div className="relative" style={{ aspectRatio: '3 / 4', height: 'min(100%, calc((100vw - 2rem) * 4 / 3), 52rem)' }}>
          {/* Current page — always flat underneath */}
          <div className="absolute inset-0">
            <PageCard book={book} index={index} lit={lit} onRestart={() => goTo(0, 'prev')} />
          </div>

          {/* The outgoing page, flipping away to reveal the current one */}
          {flip && (
            <div
              className="absolute inset-0"
              style={{
                transformOrigin: flip.dir === 'next' ? 'left center' : 'right center',
                transform: flip.animate
                  ? `rotateY(${flip.dir === 'next' ? -90 : 90}deg)`
                  : 'rotateY(0deg)',
                transition: flip.animate ? `transform ${FLIP_MS}ms ease-in` : 'none',
                backfaceVisibility: 'hidden',
                boxShadow: flip.animate ? 'none' : '0 25px 50px -12px rgba(0,0,0,0.5)',
              }}
              onTransitionEnd={() => setFlip(null)}
            >
              <PageCard book={book} index={flip.fromIndex} />
            </div>
          )}
        </div>
      </div>

      {/* Tap zones for navigation */}
      <button aria-label="Previous page" onClick={prev} className="absolute left-0 top-0 h-full w-1/3 z-0" />
      <button aria-label="Next page" onClick={next} className="absolute right-0 top-0 h-full w-1/3 z-0" />

      {/* Visible controls */}
      {/* Bottom bar, below the page — never over the picture or the words:
          Back, Read to me (the speller chooses; nothing plays on its own), Next. */}
      <div className="fixed left-0 right-0 bottom-0 flex items-center justify-center gap-2 sm:gap-3 z-20 px-2 pt-2" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <button onClick={prev} disabled={index === 0} aria-label="Previous page"
          className="bg-[#fdf9f4] text-[#2a1f17] border-2 border-[#a08060] px-4 sm:px-5 py-2.5 rounded-full text-base sm:text-lg font-bold disabled:opacity-30">‹ Back</button>
        {canRead && pageText(book, index).trim() ? (
          <button type="button" onClick={() => { if (!reading) track('book_read', book.title); readPage() }}
            className={`px-4 sm:px-6 py-2.5 rounded-full text-base sm:text-lg font-bold shadow-lg border-2 ${reading ? 'bg-[#fdf9f4] text-[#2a1f17] border-[#C9A435]' : 'bg-[#C9A435] text-[#2a1f17] border-[#ab8b2d]'}`}>
            {reading ? '⏹ Stop' : '🔊 Read to me'}
          </button>
        ) : null}
        <button onClick={next} disabled={index === totalSlides - 1} aria-label="Next page"
          className="bg-[#2a1f17] text-[#fdf9f4] border-2 border-[#2a1f17] px-4 sm:px-5 py-2.5 rounded-full text-base sm:text-lg font-bold disabled:opacity-30">Next ›</button>
      </div>
      <span className="fixed top-4 left-4 text-white/60 text-xs z-20">Page {index + 1} of {totalSlides}</span>

      <div className="fixed top-4 right-4 flex items-center gap-2 z-20">
        <button onClick={() => setShowHomeScreenTip(true)} className="bg-white/10 text-white px-3 py-1.5 rounded-full text-xs">📲 Home Screen</button>
        <button onClick={toggleFullscreen} className="bg-white/10 text-white px-3 py-1.5 rounded-full text-xs">⛶ Fullscreen</button>
      </div>

      {showHomeScreenTip && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4" onClick={() => setShowHomeScreenTip(false)}>
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-xl" onClick={e => e.stopPropagation()}>
            <h2 className="font-bold text-gray-900 text-lg mb-4">Add This Book to the Home Screen</h2>
            {isIOS ? (
              <ol className="space-y-3 text-sm text-gray-700">
                <li><span className="font-semibold">1.</span> Open this page in <span className="font-semibold">Safari</span></li>
                <li><span className="font-semibold">2.</span> Tap the <span className="font-semibold">Share</span> button</li>
                <li><span className="font-semibold">3.</span> Tap <span className="font-semibold">Add to Home Screen</span></li>
                <li><span className="font-semibold">4.</span> Tap <span className="font-semibold">Add</span></li>
              </ol>
            ) : (
              <ol className="space-y-3 text-sm text-gray-700">
                <li><span className="font-semibold">1.</span> Tap the <span className="font-semibold">⋮</span> menu in the browser</li>
                <li><span className="font-semibold">2.</span> Tap <span className="font-semibold">Add to Home Screen</span></li>
              </ol>
            )}
            <button onClick={() => setShowHomeScreenTip(false)} className="mt-5 w-full bg-[#2a1f17] text-white py-2.5 rounded-xl text-sm font-semibold">
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
