'use client'

import { useEffect, useRef, useState } from 'react'
import SaveToRecord from './SaveToRecord'
import { getSupabaseBrowserClient } from '@/lib/supabaseClient'
import { generateQRDataUrlFromUrl } from '@/lib/qrcode'
import TypeToTalkSurface, { type TypeToTalkSurfaceHandle } from '@/app/components/TypeToTalkSurface'
import CopyLinkButton from '@/app/components/CopyLinkButton'
import VideoOverlay from '@/app/components/VideoOverlay'

interface ChatMessage {
  id: string
  from: string // device id of the sender
  name: string
  text: string
  at: number
}

// The name is remembered per conversation (so a reload keeps it), never
// carried into a new one: tablets get passed between spellers.
const NAME_KEY = 'tt-chat-name'
const RECENT_KEY = 'tt-chat-recent-names'
const DEVICE_KEY = 'tt-chat-device'

function speak(text: string) {
  if (!text.trim() || typeof window === 'undefined' || !window.speechSynthesis) return
  const utterance = new SpeechSynthesisUtterance(text.trim())
  utterance.rate = 1.15
  window.speechSynthesis.speak(utterance)
}

// Accepts youtube.com/watch?v=, youtu.be/, /shorts/, /embed/ links or a bare id.
function youtubeIdFrom(input: string): string | null {
  const t = input.trim()
  const m = t.match(/(?:v=|youtu\.be\/|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/) ?? t.match(/^([\w-]{11})$/)
  return m ? m[1] : null
}

function mergeMessages(a: ChatMessage[], b: ChatMessage[]): ChatMessage[] {
  const byId = new Map<string, ChatMessage>()
  for (const m of [...a, ...b]) byId.set(m.id, m)
  return [...byId.values()].sort((x, y) => x.at - y.at)
}

export default function ConversationClient({ code }: { code: string }) {
  const storageKey = `tt-chat-${code}`
  const [deviceId, setDeviceId] = useState<string | null>(null)
  const [name, setName] = useState<string | null>(null)
  const [nameDraft, setNameDraft] = useState('')
  const [recentNames, setRecentNames] = useState<string[]>([])
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [others, setOthers] = useState<string[]>([])
  const [typingName, setTypingName] = useState<string | null>(null)
  const [shareUrl, setShareUrl] = useState('')
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [showShare, setShowShare] = useState(true)
  const [connectionLost, setConnectionLost] = useState(false)
  const [reconnectAttempt, setReconnectAttempt] = useState(0)
  const [composeKey, setComposeKey] = useState(0)
  const [saved, setSaved] = useState(false)
  const [video, setVideo] = useState<{ videoId: string; title?: string } | null>(null)
  const [showVideoShare, setShowVideoShare] = useState(false)
  const [videoLink, setVideoLink] = useState('')
  const [videoShareMsg, setVideoShareMsg] = useState('')
  const channelRef = useRef<ReturnType<ReturnType<typeof getSupabaseBrowserClient>['channel']> | null>(null)
  const surfaceRef = useRef<TypeToTalkSurfaceHandle>(null)
  const messagesRef = useRef<ChatMessage[]>([])
  const lastTypingSentRef = useRef(0)
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const threadEndRef = useRef<HTMLDivElement>(null)

  // Load saved name, a per-tab device id (sessionStorage, so two tabs on one
  // computer count as two people) and any conversation already on this device.
  useEffect(() => {
    try {
      let id = sessionStorage.getItem(DEVICE_KEY)
      if (!id) { id = crypto.randomUUID(); sessionStorage.setItem(DEVICE_KEY, id) }
      setDeviceId(id)
    } catch {
      setDeviceId(crypto.randomUUID())
    }
    try {
      const savedName = localStorage.getItem(`${NAME_KEY}-${code}`)
      if (savedName) setName(savedName)
      const recent = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
      if (Array.isArray(recent)) setRecentNames(recent.filter((n: unknown) => typeof n === 'string').slice(0, 6))
      const savedMessages = localStorage.getItem(storageKey)
      if (savedMessages) setMessages(JSON.parse(savedMessages))
    } catch {
      // localStorage unavailable — conversation just won't survive a reload
    }
    const url = `${window.location.origin}/type-to-talk/conversation/${code}`
    setShareUrl(url)
    generateQRDataUrlFromUrl(url, 200).then(setQrDataUrl).catch(() => {})
  }, [code, storageKey])

  useEffect(() => {
    messagesRef.current = messages
    try { localStorage.setItem(storageKey, JSON.stringify(messages)) } catch { /* ignore */ }
  }, [messages, storageKey])

  // Signed-in practitioner: keep the conversation in Word Up too (a few
  // seconds after each new message), so it can't be lost and shows up in
  // the portal's Tablet to Tablet conversations list.
  const [cloud, setCloud] = useState<{ savedTo: string | null; ok: boolean } | null>(null)
  // Words typed but not sent yet, per device (shared live between tablets), so
  // they're saved with the conversation even if nobody taps Send.
  const [drafts, setDrafts] = useState<Record<string, { name: string; text: string; at: number }>>({})
  const draftsRef = useRef(drafts)
  useEffect(() => { draftsRef.current = drafts }, [drafts])
  const draftList = Object.values(drafts).filter(d => d.text.trim())
  const draftKey = `tt-draft-${code}`
  const [leftover, setLeftover] = useState('') // this device's unsent words from before a reload
  const cloudOffRef = useRef(false)
  useEffect(() => {
    if (cloudOffRef.current || (!messages.length && !draftList.length)) return
    const t = setTimeout(async () => {
      try {
        const res = await fetch('/api/practitioner/conversations', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
          body: JSON.stringify({ code, messages: messages.map(m => ({ id: m.id, name: m.name, text: m.text, at: m.at })), drafts: draftList }),
        })
        if (res.status === 401) { cloudOffRef.current = true; setCloud(null); return } // not signed in on this device
        const d = await res.json().catch(() => ({}))
        setCloud({ savedTo: d.savedTo ?? null, ok: res.ok })
      } catch { setCloud(c => ({ savedTo: c?.savedTo ?? null, ok: false })) }
    }, 3000)
    return () => clearTimeout(t)
  }, [messages, code, drafts]) // eslint-disable-line react-hooks/exhaustive-deps

  // Unsent words left on this device (page reloaded before Send).
  useEffect(() => { try { const d = localStorage.getItem(draftKey); if (d?.trim()) setLeftover(d) } catch {} }, [draftKey])

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length])

  useEffect(() => {
    if (!name || !deviceId) return
    const supabase = getSupabaseBrowserClient()
    const channel = supabase.channel(`chat:${code}`, {
      config: { broadcast: { self: false }, presence: { key: deviceId } },
    })
    channelRef.current = channel
    // Ignore the CLOSED status our own cleanup triggers, or it loops reconnecting forever.
    let active = true
    let retryScheduled = false

    channel
      .on('broadcast', { event: 'message' }, (payload) => {
        const msg = payload.payload as ChatMessage
        setMessages(prev => mergeMessages(prev, [msg]))
        setTypingName(null)
        // Not read aloud automatically — the speller reads it themselves and
        // can tap 🔊 on the message if they want to hear it.
      })
      .on('broadcast', { event: 'history' }, (payload) => {
        const incoming = (payload.payload as { messages: ChatMessage[] }).messages ?? []
        setMessages(prev => mergeMessages(prev, incoming))
      })
      .on('broadcast', { event: 'video' }, (payload) => {
        const data = payload.payload as { videoId: string; title?: string }
        if (data.videoId) setVideo({ videoId: data.videoId, title: data.title })
      })
      .on('broadcast', { event: 'draft' }, (payload) => {
        const d = payload.payload as { from: string; name: string; text: string; at: number }
        setDrafts(prev => { const n = { ...prev }; if (d.text?.trim()) n[d.from] = { name: d.name, text: d.text, at: d.at }; else delete n[d.from]; return n })
      })
      .on('broadcast', { event: 'typing' }, (payload) => {
        setTypingName((payload.payload as { name: string }).name)
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current)
        typingTimeoutRef.current = setTimeout(() => setTypingName(null), 3000)
      })
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState<{ name: string }>()
        const names = Object.entries(state)
          .filter(([key]) => key !== deviceId)
          .map(([, metas]) => metas[0]?.name ?? 'Speller')
        setOthers(names)
        if (names.length > 0) setShowShare(false)
      })
      .on('presence', { event: 'join' }, ({ key }) => {
        // Someone (re)joined — share what this device has so both screens
        // show the full conversation, even if one of them reloaded.
        if (key !== deviceId && messagesRef.current.length > 0) {
          channel.send({ type: 'broadcast', event: 'history', payload: { messages: messagesRef.current } })
        }
      })
      .subscribe((status) => {
        if (!active) return
        if (status === 'SUBSCRIBED') {
          setConnectionLost(false)
          channel.track({ name })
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
  }, [code, name, deviceId, reconnectAttempt])

  function joinAs(raw: string) {
    const trimmed = raw.trim()
    if (!trimmed) return
    const recent = [trimmed, ...recentNames.filter(n => n.toLowerCase() !== trimmed.toLowerCase())].slice(0, 6)
    try {
      localStorage.setItem(`${NAME_KEY}-${code}`, trimmed)
      localStorage.setItem(RECENT_KEY, JSON.stringify(recent))
    } catch { /* ignore */ }
    setRecentNames(recent)
    setName(trimmed)
  }

  function handleJoin(e: React.FormEvent) {
    e.preventDefault()
    joinAs(nameDraft)
  }

  function changeName() {
    try { localStorage.removeItem(`${NAME_KEY}-${code}`) } catch { /* ignore */ }
    setNameDraft('')
    setName('')
  }

  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  function shareDraft(text: string) {
    if (!deviceId || !name) return
    const d = { from: deviceId, name, text, at: Date.now() }
    try { if (text.trim()) localStorage.setItem(draftKey, text); else localStorage.removeItem(draftKey) } catch {}
    setDrafts(prev => { const n = { ...prev }; if (text.trim()) n[deviceId] = { name, text, at: d.at }; else delete n[deviceId]; return n })
    channelRef.current?.send({ type: 'broadcast', event: 'draft', payload: d })
  }
  function handleLiveChange(info: { combinedText: string }) {
    if (draftTimer.current) clearTimeout(draftTimer.current)
    draftTimer.current = setTimeout(() => {
      const text = (surfaceRef.current?.getAllParagraphs() ?? []).map(p => p.text).join('\n\n').trim() || info.combinedText.trim()
      shareDraft(text)
    }, 900)
    const now = Date.now()
    if (!info.combinedText || !channelRef.current || !name || now - lastTypingSentRef.current < 1500) return
    lastTypingSentRef.current = now
    channelRef.current.send({ type: 'broadcast', event: 'typing', payload: { name } })
  }

  function handleSend() {
    if (!name || !deviceId) return
    const text = (surfaceRef.current?.getAllParagraphs() ?? []).map(p => p.text).join('\n\n').trim()
    if (!text) return
    const msg: ChatMessage = { id: crypto.randomUUID(), from: deviceId, name, text, at: Date.now() }
    setMessages(prev => mergeMessages(prev, [msg]))
    channelRef.current?.send({ type: 'broadcast', event: 'message', payload: msg })
    setComposeKey(k => k + 1) // fresh, empty box for the next message
    if (draftTimer.current) clearTimeout(draftTimer.current)
    shareDraft('') // sent — no longer a draft
    setLeftover('')
  }

  function sendLeftover() {
    if (!name || !deviceId || !leftover.trim()) return
    const msg: ChatMessage = { id: crypto.randomUUID(), from: deviceId, name, text: leftover.trim(), at: Date.now() }
    setMessages(prev => mergeMessages(prev, [msg]))
    channelRef.current?.send({ type: 'broadcast', event: 'message', payload: msg })
    shareDraft(''); setLeftover('')
  }

  function handleShareVideo(e: React.FormEvent) {
    e.preventDefault()
    const id = youtubeIdFrom(videoLink)
    if (!id) { setVideoShareMsg("That doesn't look like a YouTube link."); return }
    channelRef.current?.send({ type: 'broadcast', event: 'video', payload: { videoId: id, title: `Video from ${name}` } })
    setVideoLink('')
    setVideoShareMsg(others.length ? '✓ Sent — it opens on their screen.' : "Sent, but nobody else is connected yet.")
    setTimeout(() => setVideoShareMsg(''), 3000)
  }

  function handleSave() {
    if (messages.length === 0) return
    const lines = messages.flatMap(m => [
      `${m.name} (${new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}):`,
      m.text,
      '',
    ])
    const header = `Type to Talk conversation — ${new Date(messages[0].at).toLocaleDateString()}\n\n`
    const blob = new Blob([header + lines.join('\n')], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `conversation-${new Date().toISOString().split('T')[0]}.txt`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  if (!deviceId) {
    return <div className="max-w-md mx-auto px-4 py-16 text-center text-gray-400">Loading…</div>
  }

  if (!name) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <h1 className="text-xl font-bold text-gray-900 mb-1 text-center">Tablet to Tablet</h1>
        <p className="text-lg font-semibold text-gray-800 mb-1 text-center">Who&apos;s spelling on this tablet?</p>
        <p className="text-sm text-gray-500 mb-5 text-center">The name shows next to everything sent from this tablet.</p>
        {recentNames.length > 0 && (
          <div className="mb-4">
            <p className="text-xs font-semibold text-gray-500 mb-2 text-center">Tap a name</p>
            <div className="flex flex-wrap justify-center gap-2">
              {recentNames.map(n => (
                <button key={n} type="button" onClick={() => joinAs(n)} className="px-4 py-2.5 rounded-xl border-2 border-[#e8d79f] text-[#5a4a3a] font-semibold hover:bg-[#f0ede8]">{n}</button>
              ))}
            </div>
            <p className="text-xs text-gray-400 mt-3 text-center">or type a new name</p>
          </div>
        )}
        <form onSubmit={handleJoin} className="space-y-3">
          <input
            type="text"
            value={nameDraft}
            onChange={e => setNameDraft(e.target.value)}
            placeholder="Speller's name"
            className="w-full border border-gray-300 rounded-xl px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-[#C9A435]"
          />
          <button type="submit" disabled={!nameDraft.trim()} className="w-full bg-[#2a1f17] text-white py-3 rounded-xl font-semibold hover:bg-[#5a4a3a] disabled:opacity-50 transition-colors">
            Join the conversation
          </button>
        </form>
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-6">
      {video && <VideoOverlay videoId={video.videoId} title={video.title} onClose={() => setVideo(null)} />}
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <div>
          <h1 className="text-lg font-bold text-gray-900">Tablet to Tablet</h1>
          <p className="text-sm text-gray-500">
            {others.length > 0
              ? <span className="text-green-700">✓ Connected with {others.join(', ')}</span>
              : 'Waiting for the other speller to join…'}
          </p>
          <p className="text-sm text-gray-600">Spelling as <b>{name}</b> · <button type="button" onClick={changeName} className="text-[#5a4a3a] underline">Change</button></p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setShowShare(v => !v)} className="text-sm text-[#5a4a3a] border-2 border-[#a08060] px-3 py-1.5 rounded-lg hover:bg-[#f0ede8]">
            {showShare ? 'Hide invite' : 'Invite'}
          </button>
          <button type="button" onClick={() => setShowVideoShare(v => !v)} className="text-sm text-[#5a4a3a] border-2 border-[#a08060] px-3 py-1.5 rounded-lg hover:bg-[#f0ede8]">
            📺 Share a video
          </button>
          <button type="button" onClick={handleSave} disabled={messages.length === 0} className="text-sm bg-gray-100 text-gray-700 border-2 border-gray-300 px-3 py-1.5 rounded-lg hover:bg-gray-200 disabled:opacity-50">
            {saved ? '✓ Downloaded' : '⬇ Download'}
          </button>
          <SaveToRecord messages={messages} drafts={draftList} code={code} cloud={cloud} />
        </div>
      </div>

      {showVideoShare && (
        <form onSubmit={handleShareVideo} className="bg-white border border-[#e8d79f] rounded-2xl p-4 shadow-sm mb-4 space-y-2">
          <p className="text-sm font-semibold text-gray-700">Share a YouTube video</p>
          <p className="text-xs text-gray-500">Paste a YouTube link. It opens full-screen on the other tablet; when they close it, their conversation is right where they left it.</p>
          <div className="flex gap-2">
            <input
              type="url"
              value={videoLink}
              onChange={e => setVideoLink(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=…"
              className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435]"
            />
            <button type="submit" disabled={!videoLink.trim()} className="bg-[#2a1f17] text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-[#5a4a3a] disabled:opacity-50">Send</button>
          </div>
          {videoShareMsg && <p className="text-xs text-gray-600">{videoShareMsg}</p>}
        </form>
      )}

      {showShare && (
        <div className="bg-white border border-gray-200 rounded-2xl p-4 shadow-sm mb-4 flex items-center gap-4 flex-wrap">
          {qrDataUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qrDataUrl} alt="QR code — scan with the other speller's tablet to join this conversation" width={140} height={140} className="shrink-0 mx-auto" />
          )}
          <div className="flex-1 min-w-[200px] space-y-2">
            <p className="text-sm font-semibold text-gray-700">Invite the other speller</p>
            <p className="text-xs text-gray-500">
              <span className="font-semibold">Same room:</span> scan this code with their tablet&apos;s camera.
            </p>
            <p className="text-xs text-gray-500">
              <span className="font-semibold">On Zoom:</span> copy the link and paste it in the Zoom chat. They open it in a browser window next to Zoom, so you can still see each other while you type.
            </p>
            <p className="text-xs text-gray-400">Code: <span className="font-mono font-semibold tracking-wider">{code}</span></p>
            {shareUrl && <CopyLinkButton url={shareUrl} />}
          </div>
        </div>
      )}

      {connectionLost && (
        <div className="bg-[#fbf5e3] border border-[#e8d79f] text-[#5a4a3a] text-sm rounded-lg px-4 py-2 mb-4 text-center">
          Connection lost — reconnecting… nothing you&apos;ve written is lost.
        </div>
      )}

      <div className="space-y-3 mb-4">
        {messages.length === 0 && (
          <p className="text-center text-sm text-gray-400 py-6">No messages yet — type below and tap Send to start.</p>
        )}
        {messages.map(m => {
          const mine = m.from === deviceId
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 ${mine ? 'bg-[#2a1f17] text-white' : 'bg-gray-100 text-gray-900'}`}>
                <div className={`flex items-center justify-between gap-3 text-xs mb-1 ${mine ? 'text-purple-200' : 'text-gray-500'}`}>
                  <span className="font-semibold">{mine ? 'You' : m.name}</span>
                  <button type="button" onClick={() => speak(m.text)} title="Read this message aloud" className="whitespace-nowrap hover:opacity-70">🔊 Read aloud</button>
                </div>
                <p className="text-base leading-relaxed font-serif whitespace-pre-wrap">{m.text}</p>
              </div>
            </div>
          )
        })}
        {typingName && <p className="text-xs text-gray-400 italic">{typingName} is typing…</p>}
        {Object.entries(drafts).filter(([from, d]) => from !== deviceId && d.text.trim()).map(([from, d]) => (
          <div key={from} className="flex justify-start">
            <div className="max-w-[85%] rounded-2xl px-4 py-2.5 border-2 border-dashed border-gray-300 text-gray-600">
              <p className="text-xs font-semibold mb-1">{d.name} — typed, not sent yet</p>
              <p className="text-base leading-relaxed font-serif whitespace-pre-wrap">{d.text}</p>
            </div>
          </div>
        ))}
        <div ref={threadEndRef} />
      </div>

      <div className="border-t border-gray-100 pt-4">
        {leftover && (
          <div className="mb-3 rounded-xl border-2 border-[#e8d79f] bg-[#fbf5e3] p-3">
            <p className="text-sm font-semibold text-[#5a4a3a]">You typed this but didn’t send it:</p>
            <p className="font-serif whitespace-pre-wrap my-1">{leftover}</p>
            <div className="flex gap-2">
              <button type="button" onClick={sendLeftover} className="bg-[#2a1f17] text-white px-4 py-1.5 rounded-lg text-sm font-semibold">Send it</button>
              <button type="button" onClick={() => { shareDraft(''); setLeftover('') }} className="border-2 border-[#a08060] px-4 py-1.5 rounded-lg text-sm font-semibold text-[#5a4a3a]">Throw it away</button>
            </div>
          </div>
        )}
        <TypeToTalkSurface
          key={composeKey}
          ref={surfaceRef}
          rows={5}
          placeholder="Type your question or answer here — letters, words and sentences are read aloud as you go…"
          onLiveChange={handleLiveChange}
        />
        <button
          type="button"
          onClick={handleSend}
          className="mt-3 w-full bg-[#2a1f17] text-white py-3 rounded-xl font-semibold hover:bg-[#5a4a3a] transition-colors"
        >
          Send
        </button>
      </div>
    </div>
  )
}
