'use client'

import { useEffect, useState } from 'react'

// Shown when a family opens a book's "Add to tablet" link (?add=1): simple
// steps to put the book on the home screen as its own icon. Never shown once
// the book is opened from that icon.
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

export default function AddToTablet({ title, coverUrl }: { title: string; coverUrl: string | null }) {
  const [show, setShow] = useState(false)
  const [platform, setPlatform] = useState<'apple' | 'android' | 'other'>('other')
  const [installEvent, setInstallEvent] = useState<InstallPrompt | null>(null)
  const [added, setAdded] = useState(false)

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone
    if (standalone) return
    setShow(true)
    const ua = navigator.userAgent
    // iPads report themselves as Macs; a touch screen gives them away.
    const apple = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
    setPlatform(apple ? 'apple' : /Android/i.test(ua) ? 'android' : 'other')
    const onPrompt = (e: Event) => { e.preventDefault(); setInstallEvent(e as InstallPrompt) }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', () => setAdded(true))
    return () => window.removeEventListener('beforeinstallprompt', onPrompt)
  }, [])

  if (!show) return null

  async function install() {
    if (!installEvent) return
    await installEvent.prompt()
    const { outcome } = await installEvent.userChoice
    if (outcome === 'accepted') setAdded(true)
    setInstallEvent(null)
  }

  const step = (n: number, text: React.ReactNode) => (
    <li className="flex gap-3 items-start"><span className="shrink-0 w-7 h-7 rounded-full bg-purple-600 text-white font-bold flex items-center justify-center">{n}</span><span className="pt-0.5">{text}</span></li>
  )

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 max-h-[92dvh] overflow-y-auto">
        <div className="flex items-center gap-4 mb-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {coverUrl ? <img src={coverUrl} alt="" className="w-20 h-20 rounded-xl object-cover border border-gray-200" /> : <span className="text-5xl">📖</span>}
          <div>
            <p className="text-xs font-semibold text-purple-700 uppercase tracking-wide">Add to this tablet</p>
            <h1 className="text-xl font-bold text-gray-900">{title}</h1>
          </div>
        </div>
        <p className="text-sm text-gray-600 mb-4">Put this book on the tablet&apos;s home screen as its own icon. Tapping the icon opens just this book, full screen.</p>

        {added ? (
          <p className="text-lg font-semibold text-green-600 mb-4">✓ Added! Look for the book&apos;s icon on the home screen.</p>
        ) : platform === 'apple' ? (
          <ol className="space-y-3 text-gray-800 mb-4">
            {step(1, <>Make sure this page is open in <b>Safari</b>.</>)}
            {step(2, <>Tap the <b>Share</b> button <span className="inline-block border border-gray-300 rounded px-1">⬆️</span> (top right on iPad, bottom on iPhone).</>)}
            {step(3, <>Scroll down and tap <b>Add to Home Screen</b>.</>)}
            {step(4, <>You can shorten the name so your speller recognizes it, then tap <b>Add</b>.</>)}
          </ol>
        ) : platform === 'android' && installEvent ? (
          <button type="button" onClick={install} className="w-full bg-purple-600 text-white py-3 rounded-xl text-lg font-semibold mb-4">📲 Add to tablet</button>
        ) : platform === 'android' ? (
          <ol className="space-y-3 text-gray-800 mb-4">
            {step(1, <>Make sure this page is open in <b>Chrome</b>.</>)}
            {step(2, <>Tap the <b>⋮</b> menu (top right).</>)}
            {step(3, <>Tap <b>Add to Home screen</b> (or <b>Install app</b>), then <b>Add</b>.</>)}
          </ol>
        ) : (
          <div className="text-sm text-gray-700 space-y-2 mb-4">
            <p><b>iPad / iPhone:</b> in Safari, tap Share ⬆️ → Add to Home Screen.</p>
            <p><b>Android:</b> in Chrome, tap ⋮ → Add to Home screen.</p>
            <p className="text-gray-500">Open this link on your speller&apos;s tablet to add it there.</p>
          </div>
        )}

        <button type="button" onClick={() => setShow(false)} className="w-full border-2 border-gray-300 text-gray-700 py-2.5 rounded-xl font-semibold">Just read the book now</button>
      </div>
    </div>
  )
}
