'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { Book, BookPage } from '@/lib/bookStore'

// Draws a flip book's pictures: page 1 first (it sets the style), then the
// rest a few at a time, each matched to page 1. Any page can be redrawn,
// and its sentence edited first. This page is the only thing that saves
// the pages while it runs, so parallel drawings never overwrite each other.
type Status = 'idle' | 'drawing' | 'error'

export default function PicturesClient({ book, auto }: { book: Book; auto: boolean }) {
  const [pages, setPages] = useState<BookPage[]>(book.pages)
  const pagesRef = useRef(pages)
  const [status, setStatus] = useState<Status[]>(book.pages.map(() => 'idle'))
  const [errors, setErrors] = useState<Record<number, string>>({})
  const [running, setRunning] = useState(false)
  const [shared, setShared] = useState(book.visibility !== 'private')
  const [sharing, setSharing] = useState(false)
  const [redoing, setRedoing] = useState(false)
  const saveChain = useRef(Promise.resolve())
  const started = useRef(false)

  const setStat = (i: number, s: Status) => setStatus(prev => prev.map((v, k) => (k === i ? s : v)))

  // Save the whole page list, one save at a time.
  function save(next: BookPage[], cover?: string) {
    saveChain.current = saveChain.current.then(async () => {
      await fetch(`/api/practitioner/books/${book.id}/pages`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pages: next }),
      }).catch(() => {})
      if (cover) {
        await fetch(`/api/practitioner/books/${book.id}`, {
          method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ coverImageUrl: cover }),
        }).catch(() => {})
      }
    })
  }

  function updatePage(i: number, patch: Partial<BookPage>, cover?: string) {
    const next = pagesRef.current.map((p, k) => (k === i ? { ...p, ...patch } : p))
    pagesRef.current = next
    setPages(next)
    save(next, cover)
  }

  async function draw(i: number): Promise<boolean> {
    setStat(i, 'drawing')
    setErrors(e => { const n = { ...e }; delete n[i]; return n })
    try {
      const res = await fetch(`/api/practitioner/books/${book.id}/draw`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ index: i, caption: pagesRef.current[i].caption, referenceUrl: i > 0 ? pagesRef.current[0].imageUrl || null : null }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.url) throw new Error(data.error || 'Could not draw this page — tap Redraw.')
      updatePage(i, { imageUrl: data.url }, i === 0 ? data.url : undefined)
      setStat(i, 'idle')
      return true
    } catch (e) {
      setErrors(prev => ({ ...prev, [i]: (e as Error).message }))
      setStat(i, 'error')
      return false
    }
  }

  async function drawMissing() {
    if (running) return
    setRunning(true)
    try {
      if (!pagesRef.current[0].imageUrl && !(await draw(0))) return
      const todo = pagesRef.current.map((p, i) => (i > 0 && !p.imageUrl ? i : -1)).filter(i => i > 0)
      // Three at a time.
      let next = 0
      const worker = async () => { while (next < todo.length) await draw(todo[next++]) }
      await Promise.all([worker(), worker(), worker()])
    } finally {
      setRunning(false)
    }
  }

  useEffect(() => {
    if (auto && !started.current && pagesRef.current.some(p => !p.imageUrl)) { started.current = true; drawMissing() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto])

  // Keep the sentences, write realistic picture descriptions, redraw every page.
  async function redoRealistic() {
    if (running || redoing) return
    if (!confirm('Redraw every page of this book as realistic, photo-style pictures? The sentences stay the same. (About 40¢.)')) return
    setRedoing(true)
    try {
      const res = await fetch(`/api/practitioner/books/${book.id}/realistic`, { method: 'POST' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !Array.isArray(data.pages)) throw new Error(data.error || 'Could not redo the book — please try again.')
      pagesRef.current = data.pages
      setPages(data.pages)
      setStatus(data.pages.map(() => 'idle'))
      setErrors({})
    } catch (e) {
      alert((e as Error).message)
      setRedoing(false)
      return
    }
    setRedoing(false)
    await drawMissing()
  }

  async function share() {
    setSharing(true)
    await saveChain.current
    const res = await fetch(`/api/practitioner/books/${book.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ visibility: 'public' }),
    }).catch(() => null)
    if (res?.ok) setShared(true)
    setSharing(false)
  }

  const drawn = pages.filter(p => p.imageUrl).length
  const allDrawn = drawn === pages.length

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900">📖 {book.title}</h1>
      <p className="text-sm text-gray-500 mt-1">
        {running ? `Drawing pictures… ${drawn} of ${pages.length} done. This takes a few minutes — keep this page open.` : `${drawn} of ${pages.length} pictures drawn.`}
      </p>

      <div className="flex gap-2 flex-wrap mt-4 mb-6">
        {!allDrawn && !running && (
          <button type="button" onClick={drawMissing} className="bg-[#2a1f17] text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-[#5a4a3a]">🎨 Draw {drawn ? 'the missing pictures' : 'all the pictures'}</button>
        )}
        {allDrawn && !shared && (
          <button type="button" onClick={share} disabled={sharing} className="bg-[#2a1f17] text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-[#5a4a3a] disabled:opacity-60">
            {sharing ? 'Sharing…' : '✓ Looks good — share with families'}
          </button>
        )}
        {shared && <span className="text-sm font-semibold text-[#5a4a3a] self-center">✓ Shared — it's in the Book Library, on its lesson and in its transcripts.</span>}
        <a href={`/books/${book.id}`} target="_blank" rel="noopener noreferrer" className="border-2 border-[#a08060] bg-[#fdf9f4] text-[#2a1f17] px-4 py-2 rounded-lg text-sm font-semibold hover:bg-[#f0ede8]">👀 Preview the book</a>
        {!running && (
          <button type="button" onClick={redoRealistic} disabled={redoing}
            className="border-2 border-[#ab8b2d] bg-[#C9A435] text-[#2a1f17] px-4 py-2 rounded-lg text-sm font-semibold hover:bg-[#d4b14a] disabled:opacity-60">
            {redoing ? '📸 Writing new picture descriptions…' : '📸 Redo in realistic style'}
          </button>
        )}
        <Link href={`/practitioner/books/${book.id}/edit`} className="text-sm text-[#8a7060] underline self-center">More settings</Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {pages.map((p, i) => (
          <div key={i} className="border border-gray-200 rounded-2xl p-3 bg-white">
            <div className="aspect-square rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center overflow-hidden mb-2">
              {status[i] === 'drawing' ? (
                <p className="text-sm text-[#5a4a3a] animate-pulse">🎨 Drawing page {i + 1}…</p>
              ) : p.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.imageUrl} alt={p.caption} className="w-full h-full object-cover" />
              ) : (
                <p className="text-sm text-gray-400">{i > 0 && !pages[0].imageUrl ? 'Waiting for page 1…' : 'Not drawn yet'}</p>
              )}
            </div>
            <p className="text-xs font-semibold text-gray-400 mb-1">Page {i + 1}{i === 0 && ' · sets the style for the whole book'}</p>
            <textarea value={p.caption} rows={2}
              onChange={e => { const v = e.target.value; setPages(prev => prev.map((x, k) => (k === i ? { ...x, caption: v } : x))); pagesRef.current = pagesRef.current.map((x, k) => (k === i ? { ...x, caption: v } : x)) }}
              onBlur={() => save(pagesRef.current)}
              className="w-full text-sm border border-gray-200 rounded-lg px-2 py-1.5 resize-none focus:outline-none focus:ring-2 focus:ring-[#C9A435]" />
            <div className="flex items-center gap-2 mt-1">
              <button type="button" disabled={status[i] === 'drawing' || (running && !p.imageUrl)} onClick={() => draw(i)}
                className="text-xs font-semibold text-[#5a4a3a] border border-[#e8d79f] px-2.5 py-1 rounded-lg hover:bg-[#f0ede8] disabled:opacity-40">↻ {p.imageUrl ? 'Redraw' : 'Draw'}</button>
              {i === 0 && p.imageUrl && <span className="text-[11px] text-gray-400">Redrawing page 1 changes the style — then redraw the others to match.</span>}
            </div>
            {errors[i] && <p className="text-xs text-red-600 mt-1">{errors[i]}</p>}
          </div>
        ))}
      </div>
    </div>
  )
}
