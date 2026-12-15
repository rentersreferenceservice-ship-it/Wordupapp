'use client'

import { useEffect, useRef, useState } from 'react'
import { useBackToClose } from '@/app/components/useBackToClose'
import { getSupabaseBrowserClient } from '@/lib/supabaseClient'
import { generateQRDataUrlFromUrl } from '@/lib/qrcode'
import TypeToTalkSurface from '@/app/components/TypeToTalkSurface'
import VideoOverlay from '@/app/components/VideoOverlay'
import { BrainBreakOverlay } from '@/app/components/BrainBreakCard'
import { ArtworkContext, GameResultContext, postGameResult, type GameResult } from '@/app/components/gameComplete'
import type { BrainBreak } from '@/lib/types'

interface LiveQuestion {
  text: string
  sequence: number
}

interface HistoryEntry {
  question: string
  answer: string
}

export default function LiveClient({ code }: { code: string }) {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [question, setQuestion] = useState<LiveQuestion | null>(null)
  const [sessionEnded, setSessionEnded] = useState(false)
  const [connectionLost, setConnectionLost] = useState(false)
  const [reconnectAttempt, setReconnectAttempt] = useState(0)
  const [connectQrDataUrl, setConnectQrDataUrl] = useState<string | null>(null)
  const [showConnectQr, setShowConnectQr] = useState(false)
  const [deviceConnectedNotice, setDeviceConnectedNotice] = useState(false)
  const [video, setVideo] = useState<{ videoId: string; title?: string } | null>(null)
  const [game, setGame] = useState<BrainBreak | null>(null)
  const [picture, setPicture] = useState<{ url: string; caption?: string } | null>(null)
  const channelRef = useRef<ReturnType<ReturnType<typeof getSupabaseBrowserClient>['channel']> | null>(null)
  const questionRef = useRef<LiveQuestion | null>(null)
  const latestAnswerRef = useRef('')
  const historyRef = useRef<HistoryEntry[]>([])

  useEffect(() => {
    generateQRDataUrlFromUrl(`${window.location.origin}/type-to-talk/connect/${code}`)
      .then(setConnectQrDataUrl)
      .catch(() => {})
  }, [code])

  useEffect(() => {
    let cancelled = false
    fetch(`/api/type-to-talk/pairing/${code}`)
      .then(res => res.json())
      .then(data => {
        if (cancelled) return
        if (data.error) { setError('This code was not found. Ask your practitioner for a new one.'); return }
        setReady(true)
      })
      .catch(() => { if (!cancelled) setError('Something went wrong connecting. Please try again.') })
    return () => { cancelled = true }
  }, [code])

  function finishCurrentQuestion() {
    const current = questionRef.current
    if (current && latestAnswerRef.current.trim()) {
      historyRef.current = [...historyRef.current, { question: current.text, answer: latestAnswerRef.current }]
    }
    latestAnswerRef.current = ''
  }

  useEffect(() => {
    if (!ready) return
    const supabase = getSupabaseBrowserClient()
    const channel = supabase.channel(`tt:${code}`, { config: { broadcast: { self: false } } })
    channelRef.current = channel
    // Removing this channel in cleanup fires its own CLOSED status. Without
    // this flag that counted as "connection lost", scheduled another
    // reconnect, and looped forever — the banner popping in and out every
    // couple of seconds is what made the tablet screen flicker.
    let active = true
    let retryScheduled = false

    channel
      .on('broadcast', { event: 'question' }, (payload) => {
        const data = payload.payload as { sequence: number; questionText: string }
        finishCurrentQuestion()
        const next = { text: data.questionText, sequence: data.sequence }
        questionRef.current = next
        setQuestion(next)
      })
      .on('broadcast', { event: 'session-end' }, () => {
        finishCurrentQuestion()
        setSessionEnded(true)
      })
      .on('broadcast', { event: 'video' }, (payload) => {
        const data = payload.payload as { videoId: string; title?: string }
        if (data.videoId) setVideo({ videoId: data.videoId, title: data.title })
      })
      .on('broadcast', { event: 'image' }, (payload) => {
        const data = payload.payload as { url?: string; caption?: string }
        if (data.url && /^https:\/\//.test(data.url)) setPicture({ url: data.url, caption: data.caption })
      })
      .on('broadcast', { event: 'game' }, (payload) => {
        const data = payload.payload as { game?: BrainBreak }
        if (data.game) setGame(data.game)
      })
      .on('broadcast', { event: 'device-connected' }, () => {
        setDeviceConnectedNotice(true)
        setTimeout(() => setDeviceConnectedNotice(false), 5000)
      })
      .subscribe((status) => {
        // Previously a dropped connection (network blip, tablet going idle,
        // etc.) just left this screen frozen forever with no indication —
        // this is almost certainly what "kicked the speller off" mid-session.
        // Now it shows what's happening and retries automatically.
        if (!active) return
        if (status === 'SUBSCRIBED') {
          setConnectionLost(false)
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          setConnectionLost(true)
          if (retryScheduled) return
          retryScheduled = true
          setTimeout(() => { if (active) setReconnectAttempt(n => n + 1) }, 2000)
        }
      })

    return () => {
      active = false
      supabase.removeChannel(channel)
      channelRef.current = null
    }
  }, [code, ready, reconnectAttempt])

  function handleLiveChange(info: { combinedText: string; totalMisspokeCount: number }) {
    latestAnswerRef.current = info.combinedText
    if (!question || !channelRef.current) return
    channelRef.current.send({
      type: 'broadcast',
      event: 'answer',
      payload: { sequence: question.sequence, combinedText: info.combinedText, totalMisspokeCount: info.totalMisspokeCount },
    })
  }

  function handleDownload() {
    const lines = historyRef.current.flatMap(h => [`Question: ${h.question}`, `Answer: ${h.answer}`, ''])
    const text = lines.length ? lines.join('\n') : 'No answers were recorded this session.'
    const blob = new Blob([text], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `session-${new Date().toISOString().split('T')[0]}.txt`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  if (error) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <p className="text-red-600 font-medium">{error}</p>
      </div>
    )
  }

  if (!ready) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <p className="text-gray-400">Connecting…</p>
      </div>
    )
  }

  if (sessionEnded) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-lg font-semibold text-gray-800">Session complete!</p>
        <p className="text-sm text-gray-500">You can save a copy of what you wrote to this device.</p>
        <button
          onClick={handleDownload}
          className="bg-[#2a1f17] text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-[#5a4a3a] transition-colors"
        >
          Save to my device
        </button>
        <div className="pt-4 mt-4 border-t border-gray-100">
          <p className="text-sm text-gray-500 mb-2">Want to keep using Type to Talk on this tablet between sessions — with a CRP, when the practitioner isn&apos;t here?</p>
          <a
            href="/type-to-talk"
            className="inline-block bg-white text-[#5a4a3a] border-2 border-[#a08060] px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-[#f0ede8] transition-colors"
          >
            Open Type to Talk on your own
          </a>
          <p className="text-xs text-gray-400 mt-2">Tip: bookmark this page or add it to the tablet&apos;s home screen so it&apos;s always one tap away.</p>
        </div>
      </div>
    )
  }

  const videoLayer = (
    <>
      {game && (
        <GameResultContext.Provider value={(r: GameResult) => postGameResult('/api/type-to-talk/game-results', { ...r, code })}>
          <ArtworkContext.Provider value={async picture => {
            const form = new FormData()
            form.append('code', code)
            form.append('file', picture, 'coloring.jpg')
            const res = await fetch('/api/type-to-talk/artwork', { method: 'POST', body: form }).catch(() => null)
            return !!(res && (await res.json().catch(() => ({}))).ok)
          }}>
            <BrainBreakOverlay game={game} onClose={() => setGame(null)} />
          </ArtworkContext.Provider>
        </GameResultContext.Provider>
      )}
      {video && <VideoOverlay videoId={video.videoId} title={video.title} onClose={() => setVideo(null)} />}
      {picture && <PictureOverlay picture={picture} onClose={() => setPicture(null)} />}
    </>
  )

  if (!question) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        {videoLayer}
        {deviceConnectedNotice && (
          <div className="bg-[#fbf5e3] border border-[#e8d79f] text-[#5a4a3a] text-sm rounded-lg px-4 py-2 mb-4 text-center">
            ✓ A new device just connected
          </div>
        )}
        <p className="text-gray-700 font-medium mb-1">Waiting for a question…</p>
        <p className="text-gray-400 text-sm mb-6">Once someone connects and sends a question, it will appear here for you to answer.</p>
        {connectQrDataUrl && (
          <div className="inline-block bg-white border border-gray-200 rounded-2xl p-5 shadow-sm">
            <p className="text-sm font-semibold text-gray-700 mb-3">Not connected to anyone yet?</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={connectQrDataUrl} alt="QR code — scan with a CRP or family member's device to connect" width={160} height={160} className="mx-auto" />
            <p className="text-xs text-gray-400 mt-3 max-w-[220px] mx-auto">
              Hand this screen to a CRP or family member and have them scan this code with their own phone or tablet&apos;s camera. Once they scan it, they can send you questions any time — you&apos;ll see a notice here each time a new device connects. The connection stays until they choose to disconnect.
            </p>
          </div>
        )}
        {connectionLost && (
          <p className="text-[#8a7060] text-sm mt-3">Connection lost — reconnecting…</p>
        )}
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      {videoLayer}
      {deviceConnectedNotice && (
        <div className="bg-[#fbf5e3] border border-[#e8d79f] text-[#5a4a3a] text-sm rounded-lg px-4 py-2 mb-4 text-center">
          ✓ A new device just connected
        </div>
      )}
      {connectionLost && (
        <div className="bg-[#fbf5e3] border border-[#e8d79f] text-[#5a4a3a] text-sm rounded-lg px-4 py-2 mb-4 text-center">
          Connection lost — reconnecting… your answer so far is still safe here.
        </div>
      )}
      <TypeToTalkSurface
        key={question.sequence}
        currentQuestion={question.text}
        onLiveChange={handleLiveChange}
        rows={3}
        large
      />
      {connectQrDataUrl && (
        <div className="mt-4 text-center">
          <button type="button" onClick={() => setShowConnectQr(v => !v)} className="text-xs text-gray-400 hover:text-gray-600 underline">
            {showConnectQr ? 'Hide connect code' : 'Connect another device'}
          </button>
          {showConnectQr && (
            <div className="inline-block bg-white border border-gray-200 rounded-2xl p-4 shadow-sm mt-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={connectQrDataUrl} alt="QR code — scan to connect" width={120} height={120} />
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// A picture sent from the lesson: big, on top of the question. Back or Done
// closes just the picture.
function PictureOverlay({ picture, onClose }: { picture: { url: string; caption?: string }; onClose: () => void }) {
  useBackToClose(onClose)
  return (
    <div className="fixed inset-0 z-50 bg-[#2a1f17] flex flex-col items-center justify-center p-4" onClick={onClose}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={picture.url} alt={picture.caption ?? ''} className="max-w-full max-h-[80dvh] object-contain rounded-xl" />
      {picture.caption && <p className="text-[#fdf9f4] text-xl mt-3 text-center max-w-2xl">{picture.caption}</p>}
      <button type="button" onClick={onClose} className="mt-4 bg-[#C9A435] text-[#2a1f17] px-8 py-3 rounded-full text-lg font-bold">✓ Done</button>
    </div>
  )
}
