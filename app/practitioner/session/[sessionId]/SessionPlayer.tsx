'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { keywordsIn } from '@/lib/keywords'
import ColoringPageCard from '@/app/components/ColoringPageCard'
import { ReadinessPanel, AfterChips, useSessionContext } from '@/app/practitioner/components/SessionContextPanel'
import { STATE_OPTIONS, type SessionContext } from '@/lib/sessionContext'
import { ArtworkContext, GameResultContext, postGameResult, type GameResult } from '@/app/components/gameComplete'
import { useRouter } from 'next/navigation'
import type { Lesson, QuestionType } from '@/lib/types'
import type { SessionResponse, CRP } from '@/lib/practitionerStore'
import SmartNotesField from '@/app/practitioner/components/SmartNotesField'
import { getSupabaseBrowserClient } from '@/lib/supabaseClient'
import { generateQRDataUrlFromUrl } from '@/lib/qrcode'
import VaktVideoQR from '@/app/components/VaktVideoQR'
import BrainBreakCard from '@/app/components/BrainBreakCard'
import WatchVideoCard from '@/app/components/WatchVideoCard'
import type { BrainBreak } from '@/lib/types'
import type { RealtimeChannel } from '@supabase/supabase-js'

const QUESTION_COLORS: Record<QuestionType, string> = {
  KNOWN: '#15803d',
  'SEMI-OPEN': '#f97316',
  'PRIOR KNOWLEDGE': '#2563eb',
  MATH: '#7e22ce',
  VAKT: '#dc2626',
  OPEN: '#db2777',
}

// Spelling words: single whole ALL-CAPS words, ignoring pronunciation
// guides in parentheses (so "(bar-THOL-uh-myoo)" never adds "THOL").
function extractKeywords(text: string): string[] {
  return keywordsIn(text)
}

interface QuestionCapture {
  questionText: string
  questionType: QuestionType
  expectedAnswer: string
  capturedAnswer: string
  misspokeCount: number
  completedAnswers: string[]
  asked: boolean
  spellerSentence: string
}

interface KeywordCapture {
  keyword: string
  misspokeCount: number
  asked: boolean
}

interface ExtraKeywordCapture {
  word: string
  misspokeCount: number
  skipped: boolean
}

interface HunkCapture {
  keywords: KeywordCapture[]
  extraKeywords: ExtraKeywordCapture[]
  questions: QuestionCapture[]
  writingResponse: string
  writingMisspokes: number
  writingSkipped: boolean
  skipped: boolean
}

// A page marked skipped: nothing on it counts toward accuracy.
function skippedCapture(c: HunkCapture): HunkCapture {
  return {
    ...c,
    skipped: true,
    keywords: c.keywords.map(k => ({ ...k, asked: false, misspokeCount: 0 })),
    extraKeywords: c.extraKeywords.map(e => ({ ...e, skipped: true, misspokeCount: 0 })),
    questions: c.questions.map(q => ({ ...q, asked: false, misspokeCount: 0, capturedAnswer: '', completedAnswers: [] })),
    writingSkipped: true,
    writingResponse: '',
    writingMisspokes: 0,
  }
}

function playBell() {
  try {
    const ctx = new AudioContext()
    // Three-note ascending chime: C5 E5 G5
    ;[523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.type = 'sine'
      osc.frequency.value = freq
      const t = ctx.currentTime + i * 0.18
      gain.gain.setValueAtTime(0.28 - i * 0.04, t)
      gain.gain.exponentialRampToValueAtTime(0.001, t + 2.8)
      osc.start(t)
      osc.stop(t + 2.8)
    })
  } catch {}
}

function playWarningBell() {
  try {
    const ctx = new AudioContext()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.type = 'sine'
    osc.frequency.value = 440
    gain.gain.setValueAtTime(0.12, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.4)
    osc.start(ctx.currentTime)
    osc.stop(ctx.currentTime + 1.4)
  } catch {}
}

function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

export default function SessionPlayer({ sessionId, studentName, sessionDate, lesson, lessonId, studentId, initialResponses = [], initialRegulationArrival = null, initialRegulationDeparture = null, crps = [], initialCrpId = null, initialContext = null }: {
  sessionId: string
  studentName: string
  sessionDate: string
  lesson: Lesson
  lessonId: string
  studentId: string
  initialResponses?: SessionResponse[]
  initialRegulationArrival?: string | null
  initialRegulationDeparture?: string | null
  initialContext?: SessionContext | null
  crps?: CRP[]
  initialCrpId?: string | null
}) {
  const router = useRouter()

  const resumeHunk = (() => {
    const hunkNums = initialResponses.filter(r => r.hunkNumber != null && r.hunkNumber > 0 && r.questionType !== 'SESSION_COMPLETE').map(r => r.hunkNumber as number)
    if (!hunkNums.length) return 0
    return Math.min(Math.max(...hunkNums) - 1, lesson.hunks.length - 1)
  })()

  const [currentHunk, setCurrentHunk] = useState(resumeHunk)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [captures, setCaptures] = useState<HunkCapture[]>(() =>
    lesson.hunks.map((hunk, hunkIdx) => {
      const hunkNum = hunkIdx + 1
      const existing = initialResponses.filter(r => r.hunkNumber != null && r.hunkNumber === hunkNum)
      const savedExtras = initialResponses
        .filter(r => r.hunkNumber === hunkNum && r.questionType === 'EXTRA_SPELLING')
        .map(r => ({ word: r.keyword ?? '', misspokeCount: r.misspokeCount ?? 0, skipped: r.capturedAnswer === 'SKIPPED' }))
      while (savedExtras.length < 2) savedExtras.push({ word: '', misspokeCount: 0, skipped: false })

      const writingRecord = initialResponses.find(r => r.hunkNumber === hunkNum && r.questionType === 'WRITING_PROMPT')
      const writingSkipped = writingRecord?.capturedAnswer === 'SKIPPED'
      const hunkSkipped = initialResponses.some(r => r.hunkNumber === hunkNum && r.questionType === 'HUNK_SKIPPED')
      return {
        keywords: extractKeywords(hunk.text).map(k => {
          if (hunkSkipped) return { keyword: k, misspokeCount: 0, asked: false }
          const saved = existing.find(r => r.questionType === 'KEYWORD' && r.keyword === k)
          return { keyword: k, misspokeCount: saved?.misspokeCount ?? 0, asked: saved?.capturedAnswer !== 'SKIPPED' }
        }),
        extraKeywords: savedExtras,
        writingResponse: writingSkipped ? '' : (writingRecord?.capturedAnswer ?? ''),
        writingMisspokes: writingSkipped ? 0 : (writingRecord?.misspokeCount ?? 0),
        writingSkipped,
        skipped: hunkSkipped,
        questions: hunk.questions.map(q => {
          if (hunkSkipped) return {
            questionText: q.question, questionType: q.type, expectedAnswer: q.answer ?? '',
            capturedAnswer: '', misspokeCount: 0, completedAnswers: [], asked: false, spellerSentence: '',
          }
          const saved = existing.find(r => r.questionType !== 'KEYWORD' && r.questionText === q.question)
          return {
            questionText: q.question,
            questionType: q.type,
            expectedAnswer: q.answer ?? '',
            capturedAnswer: saved?.capturedAnswer === 'NOT_ASKED' ? '' : (saved?.capturedAnswer ?? ''),
            misspokeCount: saved?.misspokeCount ?? 0,
            completedAnswers: saved && q.type === 'SEMI-OPEN'
              ? (saved.capturedAnswer ?? '').split(', ').filter(Boolean)
              : [],
            asked: saved?.capturedAnswer !== 'NOT_ASKED',
            spellerSentence: saved?.spellerSentence ?? '',
          }
        }),
      }
    })
  )

  const savedState = initialResponses.find(r => r.questionType === 'SESSION_STATE')
  const savedNotes = initialResponses.find(r => r.questionType === 'SESSION_NOTES')
  const savedVideo = initialResponses.find(r => r.questionType === 'SESSION_VIDEO')
  const savedInvoice = initialResponses.find(r => r.questionType === 'SESSION_INVOICE')
  const [studentStates, setStudentStates] = useState<string[]>(
    savedState?.capturedAnswer ? savedState.capturedAnswer.split(', ').filter(Boolean) : []
  )
  const [sessionNotes, setSessionNotes] = useState(savedNotes?.capturedAnswer ?? '')
  const [sessionVideo, setSessionVideo] = useState(savedVideo?.capturedAnswer ?? '')
  const [sessionInvoice, setSessionInvoice] = useState(savedInvoice?.capturedAnswer ?? '')
  const [regArrival, setRegArrival] = useState<string | null>(initialRegulationArrival)
  const [regDeparture, setRegDeparture] = useState<string | null>(initialRegulationDeparture)
  const [ctx, setCtx] = useSessionContext(sessionId, initialContext)
  // Games finished during the session are saved to this speller's progress.
  const reportGame = useCallback((r: GameResult) => postGameResult('/api/practitioner/game-results', { ...r, studentId }), [studentId])
  const [crpId, setCrpId] = useState<string | null>(initialCrpId)
  const [addingCrp, setAddingCrp] = useState(false)
  const [newCrpName, setNewCrpName] = useState('')
  const [savingCrp, setSavingCrp] = useState(false)
  const [localCrps, setLocalCrps] = useState<CRP[]>(crps)
  const [invoiceMode, setInvoiceMode] = useState<'link' | 'generate'>(
    (savedInvoice?.capturedAnswer ?? '').startsWith('/practitioner/invoice/') ? 'generate' : 'link'
  )
  const [generatingInvoice, setGeneratingInvoice] = useState(false)
  const [invoiceError, setInvoiceError] = useState('')

  // Type to Talk live sync — a paired tablet the student types answers into
  const [ttPanelOpen, setTtPanelOpen] = useState(false)
  const [ttCode, setTtCode] = useState<string | null>(null)
  const [pictureSent, setPictureSent] = useState(false)
  const [ttQrDataUrl, setTtQrDataUrl] = useState<string | null>(null)
  const [ttConnecting, setTtConnecting] = useState(false)
  const [ttError, setTtError] = useState('')
  type TtTargetField = 'capturedAnswer' | 'spellerSentence' | 'writingResponse'
  const [activeTtQuestion, setActiveTtQuestionState] = useState<{ hunkIdx: number; questionIdx: number; sequence: number; targetField: TtTargetField } | null>(null)
  const ttChannelRef = useRef<RealtimeChannel | null>(null)
  const ttConnectingRef = useRef(false)
  const activeTtQuestionRef = useRef<{ hunkIdx: number; questionIdx: number; sequence: number; targetField: TtTargetField } | null>(null)
  const ttSequenceRef = useRef(0)

  function setActiveTtQuestion(value: { hunkIdx: number; questionIdx: number; sequence: number; targetField: TtTargetField } | null) {
    activeTtQuestionRef.current = value
    setActiveTtQuestionState(value)
  }

  // A question is only ever "sent" for the hunk on screen when it's sent, so
  // navigating away must end the live link — otherwise a late-arriving answer
  // could land in the wrong hunk's data (setCaptures below always writes by
  // explicit hunk index, not the closed-over currentHunk, precisely so this
  // stays correct even if it arrives after navigation).
  useEffect(() => {
    setActiveTtQuestion(null)
  }, [currentHunk])

  useEffect(() => {
    return () => {
      if (ttChannelRef.current) getSupabaseBrowserClient().removeChannel(ttChannelRef.current)
    }
  }, [])

  function setCapturedAnswerForHunk(hunkIdx: number, questionIdx: number, answer: string) {
    setCaptures(prev => {
      const next = [...prev]
      const qs = [...next[hunkIdx].questions]
      qs[questionIdx] = { ...qs[questionIdx], capturedAnswer: answer, asked: true }
      next[hunkIdx] = { ...next[hunkIdx], questions: qs }
      return next
    })
  }

  function setSpellerSentenceForHunk(hunkIdx: number, questionIdx: number, sentence: string) {
    setCaptures(prev => {
      const next = [...prev]
      const qs = [...next[hunkIdx].questions]
      qs[questionIdx] = { ...qs[questionIdx], spellerSentence: sentence, asked: true }
      next[hunkIdx] = { ...next[hunkIdx], questions: qs }
      return next
    })
  }

  function setMisspokeCountForHunk(hunkIdx: number, questionIdx: number, count: number) {
    setCaptures(prev => {
      const next = [...prev]
      const qs = [...next[hunkIdx].questions]
      qs[questionIdx] = { ...qs[questionIdx], misspokeCount: count }
      next[hunkIdx] = { ...next[hunkIdx], questions: qs }
      return next
    })
  }

  async function ensureTtChannel() {
    if (ttChannelRef.current || ttConnectingRef.current) return
    ttConnectingRef.current = true
    setTtConnecting(true)
    setTtError('')
    try {
      const res = await fetch(`/api/practitioner/sessions/${sessionId}/tt-pairing`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.code) {
        setTtError(data.error ?? 'Could not connect a tablet — please try again.')
        return
      }
      setTtCode(data.code)
      const shareUrl = `${window.location.origin}/type-to-talk/live/${data.code}`
      generateQRDataUrlFromUrl(shareUrl).then(setTtQrDataUrl).catch(() => {})

      const supabase = getSupabaseBrowserClient()
      // Must match the channel the tablet listens on (LiveClient uses the code).
      const channel = supabase.channel(`tt:${data.code}`, { config: { broadcast: { self: false } } })
      channel
        .on('broadcast', { event: 'answer' }, (payload) => {
          const answer = payload.payload as { sequence: number; combinedText: string; totalMisspokeCount: number }
          const active = activeTtQuestionRef.current
          if (!active || active.sequence !== answer.sequence) return
          if (active.targetField === 'writingResponse') {
            setCaptures(prev => {
              const next = [...prev]
              next[active.hunkIdx] = { ...next[active.hunkIdx], writingResponse: answer.combinedText, writingMisspokes: answer.totalMisspokeCount }
              return next
            })
            return
          }
          if (active.targetField === 'spellerSentence') {
            setSpellerSentenceForHunk(active.hunkIdx, active.questionIdx, answer.combinedText)
          } else {
            setCapturedAnswerForHunk(active.hunkIdx, active.questionIdx, answer.combinedText)
          }
          setMisspokeCountForHunk(active.hunkIdx, active.questionIdx, answer.totalMisspokeCount)
        })
        .subscribe((status) => {
          // If the connection drops for any reason (network blip, tablet
          // going idle, etc.) there was previously no way to notice — Send
          // would silently do nothing forever after that. Clearing the ref
          // lets the next Send (or Retry) rebuild the connection.
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            ttChannelRef.current = null
            setTtError('Connection to the tablet was lost — tap Retry, or just press Send again.')
          }
        })
      ttChannelRef.current = channel
    } catch {
      setTtError('Could not connect a tablet — check your connection and try again.')
    } finally {
      ttConnectingRef.current = false
      setTtConnecting(false)
    }
  }

  async function handleSendVideoToTt(videoId: string, title?: string) {
    await ensureTtChannel()
    ttChannelRef.current?.send({ type: 'broadcast', event: 'video', payload: { videoId, title } })
  }

  async function handleSendImageToTt(url: string, caption?: string) {
    await ensureTtChannel()
    ttChannelRef.current?.send({ type: 'broadcast', event: 'image', payload: { url, caption } })
    setPictureSent(true)
    setTimeout(() => setPictureSent(false), 1500)
  }

  async function handleSendGameToTt(game: BrainBreak) {
    await ensureTtChannel()
    ttChannelRef.current?.send({ type: 'broadcast', event: 'game', payload: { game } })
  }

  async function handleSendToTt(hunkIdx: number, questionIdx: number, questionText: string, targetField: TtTargetField) {
    await ensureTtChannel()
    if (!ttChannelRef.current) return
    const sequence = ++ttSequenceRef.current
    setActiveTtQuestion({ hunkIdx, questionIdx, sequence, targetField })
    ttChannelRef.current.send({
      type: 'broadcast',
      event: 'question',
      payload: { sequence, questionText, hunkNumber: hunkIdx + 1 },
    })
  }

  // Keep your place if the window closes or reloads mid-session. Answers
  // used to be saved only when pressing Next, so anything on the current
  // hunk was lost — and on reopening, the session jumped to the last hunk
  // (every hunk has saved rows), not the one you were on.
  const hunkStorageKey = `wordup-session-hunk-${sessionId}`
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(hunkStorageKey))
      if (Number.isInteger(saved) && saved >= 0 && saved < lesson.hunks.length) setCurrentHunk(saved)
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hunkStorageKey])

  useEffect(() => {
    try { localStorage.setItem(hunkStorageKey, String(currentHunk)) } catch {}
  }, [currentHunk, hunkStorageKey])

  const autoSaveSkipFirstRef = useRef(true)
  useEffect(() => {
    if (autoSaveSkipFirstRef.current) { autoSaveSkipFirstRef.current = false; return }
    const t = setTimeout(() => autoSave(), 4000)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [captures, sessionNotes, studentStates, sessionVideo, sessionInvoice])

  // Last-chance save when the window is closed or the tablet switches away.
  const autoSaveRef = useRef<() => void>(() => {})
  autoSaveRef.current = () => autoSave(true)
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') autoSaveRef.current() }
    const onPageHide = () => autoSaveRef.current()
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [])

  // Timer — persisted to localStorage against a wall-clock end time, so
  // an accidental screen-off/lock (or the tab getting reloaded) restores
  // the true remaining time instead of losing it or resetting to zero.
  const timerStorageKey = `wordup-session-timer-${sessionId}`
  const [timeLeft, setTimeLeft] = useState<number | null>(null)
  const [timerActive, setTimerActive] = useState(false)
  const [timerMinutesInput, setTimerMinutesInput] = useState('')
  const timerEndAtRef = useRef<number | null>(null)
  const warningPlayedRef = useRef(false)
  const endPlayedRef = useRef(false)

  function persistTimer(data: { endAt: number } | { remaining: number } | null) {
    try {
      if (data === null) localStorage.removeItem(timerStorageKey)
      else localStorage.setItem(timerStorageKey, JSON.stringify(data))
    } catch {}
  }

  // Restore any in-progress timer on mount (screen-off, tab reload, etc.)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(timerStorageKey)
      if (!raw) return
      const saved = JSON.parse(raw) as { endAt?: number; remaining?: number }
      if (typeof saved.endAt === 'number') {
        const remaining = Math.max(0, Math.round((saved.endAt - Date.now()) / 1000))
        if (remaining <= 300) warningPlayedRef.current = true
        if (remaining === 0) {
          endPlayedRef.current = true
          persistTimer(null)
        } else {
          timerEndAtRef.current = saved.endAt
        }
        setTimeLeft(remaining)
        setTimerActive(remaining > 0)
      } else if (typeof saved.remaining === 'number') {
        if (saved.remaining <= 300) warningPlayedRef.current = true
        setTimeLeft(saved.remaining)
        setTimerActive(false)
      }
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function startTimer(minutes: number) {
    if (!minutes || minutes <= 0) return
    warningPlayedRef.current = false
    endPlayedRef.current = false
    const endAt = Date.now() + minutes * 60000
    timerEndAtRef.current = endAt
    persistTimer({ endAt })
    setTimeLeft(minutes * 60)
    setTimerActive(true)
  }

  function stopTimer() {
    timerEndAtRef.current = null
    setTimerActive(false)
    setTimeLeft(null)
    setTimerMinutesInput('')
    persistTimer(null)
  }

  function toggleTimer() {
    if (timerActive) {
      // Pausing — freeze the remaining seconds; wall clock no longer applies.
      if (timeLeft !== null) persistTimer({ remaining: timeLeft })
      timerEndAtRef.current = null
      setTimerActive(false)
    } else if (timeLeft !== null && timeLeft > 0) {
      // Resuming — re-anchor to a fresh end time from here.
      const endAt = Date.now() + timeLeft * 1000
      timerEndAtRef.current = endAt
      persistTimer({ endAt })
      setTimerActive(true)
    }
  }

  useEffect(() => {
    if (!timerActive) return
    const tick = () => {
      const endAt = timerEndAtRef.current
      if (endAt === null) return
      const remaining = Math.max(0, Math.round((endAt - Date.now()) / 1000))
      setTimeLeft(remaining)
      if (remaining <= 300 && !warningPlayedRef.current) {
        warningPlayedRef.current = true
        playWarningBell()
      }
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [timerActive])

  useEffect(() => {
    if (timeLeft === 0 && timerActive) {
      setTimerActive(false)
      timerEndAtRef.current = null
      persistTimer(null)
      if (!endPlayedRef.current) {
        endPlayedRef.current = true
        playBell()
      }
    }
  }, [timeLeft, timerActive])

  // Inline question/writing-prompt editing (saved to session.custom_hunks)
  const [questionEdits, setQuestionEdits] = useState<Record<string, string>>({})
  const [writingPromptEdits, setWritingPromptEdits] = useState<Record<number, string>>({})
  const [editingQKey, setEditingQKey] = useState<string | null>(null)
  const [editingWP, setEditingWP] = useState<number | null>(null)
  const [editDraft, setEditDraft] = useState('')
  const [writingLevel, setWritingLevel] = useState<'beginner' | 'intermediate' | 'pro'>('intermediate')

  const hunk = lesson.hunks[currentHunk]
  const capture = captures[currentHunk]
  const isLast = currentHunk === lesson.hunks.length - 1

  // Shared with the transcript edit page (lib/sessionContext.ts).

  function toggleState(s: string) {
    setStudentStates(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s])
  }

  async function patchRegulation(field: 'regulation_arrival' | 'regulation_departure', value: string | null) {
    await fetch(`/api/practitioner/sessions/${sessionId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [field]: value }),
    })
  }

  function toggleRegArrival(reg: string) {
    const next = regArrival === reg ? null : reg
    setRegArrival(next)
    patchRegulation('regulation_arrival', next)
  }

  function toggleRegDeparture(reg: string) {
    const next = regDeparture === reg ? null : reg
    setRegDeparture(next)
    patchRegulation('regulation_departure', next)
  }

  function selectCrp(id: string | null) {
    setCrpId(id)
    fetch(`/api/practitioner/sessions/${sessionId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ crp_id: id }),
    })
  }

  async function handleAddCrp() {
    if (!newCrpName.trim()) return
    setSavingCrp(true)
    const res = await fetch('/api/practitioner/crps', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId, name: newCrpName.trim() }),
    })
    const data = await res.json()
    if (res.ok) {
      setLocalCrps(prev => [...prev, data.crp])
      selectCrp(data.crp.id)
      setNewCrpName('')
      setAddingCrp(false)
    }
    setSavingCrp(false)
  }

  function updateKeywordMisspoke(idx: number, delta: number) {
    setCaptures(prev => {
      const next = [...prev]
      const kws = [...next[currentHunk].keywords]
      const newCount = Math.max(0, kws[idx].misspokeCount + delta)
      // Tapping + means the word was asked — auto-mark it
      const asked = delta > 0 ? true : kws[idx].asked
      kws[idx] = { ...kws[idx], misspokeCount: newCount, asked }
      next[currentHunk] = { ...next[currentHunk], keywords: kws }
      return next
    })
  }

  function updateQuestionMisspoke(idx: number, delta: number) {
    setCaptures(prev => {
      const next = [...prev]
      const qs = [...next[currentHunk].questions]
      const newCount = Math.max(0, qs[idx].misspokeCount + delta)
      const asked = delta > 0 ? true : qs[idx].asked
      qs[idx] = { ...qs[idx], misspokeCount: newCount, asked }
      next[currentHunk] = { ...next[currentHunk], questions: qs }
      return next
    })
  }

  function toggleCompletedAnswer(questionIdx: number, answer: string) {
    setCaptures(prev => {
      const next = [...prev]
      const qs = [...next[currentHunk].questions]
      const current = qs[questionIdx].completedAnswers
      const updated = current.includes(answer)
        ? current.filter(a => a !== answer)
        : [...current, answer]
      qs[questionIdx] = { ...qs[questionIdx], completedAnswers: updated }
      next[currentHunk] = { ...next[currentHunk], questions: qs }
      return next
    })
  }

  function toggleKeywordAsked(idx: number) {
    setCaptures(prev => {
      const next = [...prev]
      const kws = [...next[currentHunk].keywords]
      kws[idx] = { ...kws[idx], asked: !kws[idx].asked, misspokeCount: kws[idx].asked ? 0 : kws[idx].misspokeCount }
      next[currentHunk] = { ...next[currentHunk], keywords: kws }
      return next
    })
  }

  function updateExtraKeyword(idx: number, changes: Partial<ExtraKeywordCapture>) {
    setCaptures(prev => {
      const next = [...prev]
      const extras = [...next[currentHunk].extraKeywords]
      extras[idx] = { ...extras[idx], ...changes }
      next[currentHunk] = { ...next[currentHunk], extraKeywords: extras }
      return next
    })
  }

  function toggleQuestionAsked(idx: number) {
    setCaptures(prev => {
      const next = [...prev]
      const qs = [...next[currentHunk].questions]
      qs[idx] = { ...qs[idx], asked: !qs[idx].asked }
      next[currentHunk] = { ...next[currentHunk], questions: qs }
      return next
    })
  }

  function setCapturedAnswer(questionIdx: number, answer: string) {
    setCaptures(prev => {
      const next = [...prev]
      const qs = [...next[currentHunk].questions]
      qs[questionIdx] = { ...qs[questionIdx], capturedAnswer: answer }
      next[currentHunk] = { ...next[currentHunk], questions: qs }
      return next
    })
  }

  function updateWritingResponse(text: string) {
    setCaptures(prev => {
      const next = [...prev]
      next[currentHunk] = { ...next[currentHunk], writingResponse: text }
      return next
    })
  }

  async function patchCustomHunks(qEdits: typeof questionEdits, wpEdits: typeof writingPromptEdits) {
    const customHunks = lesson.hunks.map((h, hi) => {
      const override = hi in wpEdits ? wpEdits[hi] : undefined
      return {
        ...h,
        writingPrompt: override ?? h.writingPrompt,
        // Overwrite the specific tier being edited so it sticks on reload —
        // otherwise the tier default would silently win over the edit next time.
        writingPrompts: override !== undefined
          ? { beginner: '', intermediate: '', pro: '', ...h.writingPrompts, [writingLevel]: override }
          : h.writingPrompts,
        questions: h.questions.map((q, qi) => ({
          ...q,
          question: qEdits[`${hi}-${qi}`] ?? q.question,
        })),
      }
    })
    await fetch(`/api/practitioner/sessions/${sessionId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ custom_hunks: customHunks }),
    })
  }

  function commitQuestionEdit(hunkIdx: number, qIdx: number) {
    const key = `${hunkIdx}-${qIdx}`
    const newEdits = { ...questionEdits, [key]: editDraft }
    setQuestionEdits(newEdits)
    setCaptures(prev => prev.map((cap, capIdx) =>
      capIdx !== hunkIdx ? cap : {
        ...cap,
        questions: cap.questions.map((q, qi) =>
          qi === qIdx ? { ...q, questionText: editDraft } : q
        ),
      }
    ))
    setEditingQKey(null)
    patchCustomHunks(newEdits, writingPromptEdits)
  }

  function commitWritingPromptEdit(hunkIdx: number) {
    const newEdits = { ...writingPromptEdits, [hunkIdx]: editDraft }
    setWritingPromptEdits(newEdits)
    setEditingWP(null)
    patchCustomHunks(questionEdits, newEdits)
  }

  function getEffectiveWritingPrompt(hunkIdx: number): string | undefined {
    if (hunkIdx in writingPromptEdits) return writingPromptEdits[hunkIdx]
    const h = lesson.hunks[hunkIdx]
    return h?.writingPrompts?.[writingLevel] ?? h?.writingPrompt
  }

  function updateWritingMisspokes(delta: number) {
    setCaptures(prev => {
      const next = [...prev]
      next[currentHunk] = { ...next[currentHunk], writingMisspokes: Math.max(0, next[currentHunk].writingMisspokes + delta) }
      return next
    })
  }

  function toggleWritingSkipped() {
    setCaptures(prev => {
      const next = [...prev]
      const skipping = !next[currentHunk].writingSkipped
      next[currentHunk] = { ...next[currentHunk], writingSkipped: skipping, writingResponse: skipping ? '' : next[currentHunk].writingResponse, writingMisspokes: skipping ? 0 : next[currentHunk].writingMisspokes }
      return next
    })
  }

  function setSpellerSentence(questionIdx: number, sentence: string) {
    setCaptures(prev => {
      const next = [...prev]
      const qs = [...next[currentHunk].questions]
      qs[questionIdx] = { ...qs[questionIdx], spellerSentence: sentence }
      next[currentHunk] = { ...next[currentHunk], questions: qs }
      return next
    })
  }

  async function handleGenerateInvoice() {
    setGeneratingInvoice(true)
    setInvoiceError('')
    try {
      const invoiceRes = await fetch('/api/practitioner/invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      })
      const invoiceData = await invoiceRes.json()
      if (!invoiceRes.ok) {
        setInvoiceError(invoiceData.error ?? 'Failed to create invoice')
        setGeneratingInvoice(false)
        return
      }
      const invoicePath = `/practitioner/invoice/${invoiceData.invoiceId}`
      // Save all session data (including invoice link) before navigating away
      await fetch(`/api/practitioner/sessions/${sessionId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ responses: buildResponses(false, invoicePath) }),
      })
      router.push(invoicePath)
    } catch (e) {
      setInvoiceError(e instanceof Error ? e.message : 'Failed to create invoice')
      setGeneratingInvoice(false)
    }
  }

  function buildResponses(complete: boolean, invoiceOverride?: string, capturesOverride?: HunkCapture[]) {
    const invoiceValue = (invoiceOverride ?? sessionInvoice).trim()
    return [
      { hunkNumber: 0, questionType: 'SESSION_STATE', questionText: 'Student State', capturedAnswer: studentStates.join(', '), expectedAnswer: '', misspokeCount: 0 },
      { hunkNumber: 0, questionType: 'SESSION_NOTES', questionText: 'Session Notes', capturedAnswer: sessionNotes, expectedAnswer: '', misspokeCount: 0 },
      ...(sessionVideo.trim() ? [{ hunkNumber: 0, questionType: 'SESSION_VIDEO', questionText: 'Session Video', capturedAnswer: sessionVideo.trim(), expectedAnswer: '', misspokeCount: 0 }] : []),
      ...(invoiceValue ? [{ hunkNumber: 0, questionType: 'SESSION_INVOICE', questionText: 'Session Invoice', capturedAnswer: invoiceValue, expectedAnswer: '', misspokeCount: 0 }] : []),
      ...(complete ? [{ hunkNumber: 0, questionType: 'SESSION_COMPLETE', questionText: 'Session Complete', capturedAnswer: 'true', expectedAnswer: '', misspokeCount: 0 }] : []),
      ...(capturesOverride ?? captures).flatMap((hunkCapture, hunkIdx) => [
        ...(hunkCapture.skipped ? [{ hunkNumber: hunkIdx + 1, questionType: 'HUNK_SKIPPED', questionText: 'Hunk Skipped', capturedAnswer: 'true', expectedAnswer: '', misspokeCount: 0 }] : []),
        ...hunkCapture.keywords.map(k => ({
          hunkNumber: hunkIdx + 1,
          keyword: k.keyword,
          misspokeCount: k.asked ? k.misspokeCount : 0,
          questionType: 'KEYWORD',
          questionText: `Spell: ${k.keyword}`,
          expectedAnswer: k.keyword,
          capturedAnswer: k.asked ? '' : 'SKIPPED',
        })),
        ...hunkCapture.extraKeywords
          .filter(e => e.word.trim())
          .map(e => ({
            hunkNumber: hunkIdx + 1,
            keyword: e.word.trim().toUpperCase(),
            questionType: 'EXTRA_SPELLING',
            questionText: 'Additional Spelling Word',
            expectedAnswer: '',
            capturedAnswer: e.skipped ? 'SKIPPED' : '',
            misspokeCount: e.skipped ? 0 : e.misspokeCount,
          })),
        ...hunkCapture.questions.map(q => ({
          hunkNumber: hunkIdx + 1,
          questionType: q.questionType,
          questionText: q.questionText,
          expectedAnswer: q.expectedAnswer,
          capturedAnswer: !q.asked ? 'NOT_ASKED' : q.questionType === 'SEMI-OPEN'
            ? q.completedAnswers.join(', ')
            : q.capturedAnswer,
          misspokeCount: q.asked ? q.misspokeCount : 0,
          spellerSentence: q.spellerSentence || undefined,
        })),
        ...(hunkCapture.writingSkipped ? [{
          hunkNumber: hunkIdx + 1,
          questionType: 'WRITING_PROMPT',
          questionText: getEffectiveWritingPrompt(hunkIdx) ?? 'Writing Prompt',
          capturedAnswer: 'SKIPPED',
          expectedAnswer: '',
          misspokeCount: 0,
        }] : hunkCapture.writingResponse.trim() ? [{
          hunkNumber: hunkIdx + 1,
          questionType: 'WRITING_PROMPT',
          questionText: getEffectiveWritingPrompt(hunkIdx) ?? 'Writing Prompt',
          capturedAnswer: hunkCapture.writingResponse.trim(),
          expectedAnswer: '',
          misspokeCount: hunkCapture.writingMisspokes,
        }] : []),
      ]),
    ]
  }

  // Set while Complete / Save & Exit is saving, so a background autosave
  // (which never marks the session complete) can't land after and undo it.
  const finishingRef = useRef(false)

  function autoSave(keepalive = false) {
    if (finishingRef.current) return
    fetch(`/api/practitioner/sessions/${sessionId}`, {
      method: 'POST',
      keepalive, // lets the save finish even if the window is closing
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ responses: buildResponses(false) }),
    }).catch(() => {})
  }

  async function handleSaveAndExit() {
    finishingRef.current = true
    setSaving(true)
    setSaveError('')
    try {
      const res = await fetch(`/api/practitioner/sessions/${sessionId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ responses: buildResponses(false) }),
      })
      if (!res.ok) {
        const data = await res.json()
        setSaveError(`Save failed: ${data.error ?? res.status}`)
        finishingRef.current = false
        setSaving(false)
        return
      }
      if (ttChannelRef.current) {
        ttChannelRef.current.send({ type: 'broadcast', event: 'session-end', payload: {} })
      }
      router.push(`/practitioner/students/${studentId}`)
    } catch (e) {
      setSaveError(`Error: ${e instanceof Error ? e.message : String(e)}`)
      finishingRef.current = false
      setSaving(false)
    }
  }

  // capturesOverride: pages changed in the same click (state isn't updated
  // yet). Used as an onClick handler too, so ignore a click event argument.
  // Student had to stop: mark every page after this one skipped and finish,
  // so today's accuracy counts only the pages actually done. The rest can be
  // picked up later with "Finish lesson" on the speller's page.
  function handleEndSessionHere() {
    const remaining = lesson.hunks.length - (currentHunk + 1)
    const msg = remaining > 0
      ? `End the session here? Pages ${currentHunk + 2}–${lesson.hunks.length} will be marked skipped, and today's accuracy will count only the pages you did. You can finish the rest another day with "Finish lesson" on the speller's page.`
      : 'End the session here?'
    if (!window.confirm(msg)) return
    const next = captures.map((c, i) => (i > currentHunk ? skippedCapture(c) : c))
    setCaptures(next)
    handleComplete(next)
  }

  async function handleComplete(capturesOverride?: HunkCapture[] | unknown) {
    const finalCaptures = Array.isArray(capturesOverride) ? (capturesOverride as HunkCapture[]) : undefined
    finishingRef.current = true
    setSaving(true)
    setSaveError('')
    try {
      const responses = buildResponses(true, undefined, finalCaptures)
      const res = await fetch(`/api/practitioner/sessions/${sessionId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ responses }),
      })
      const data = await res.json()
      if (!res.ok) {
        setSaveError(`Save failed: ${data.error ?? res.status}`)
        finishingRef.current = false
        setSaving(false)
        return
      }
      if (ttChannelRef.current) {
        ttChannelRef.current.send({ type: 'broadcast', event: 'session-end', payload: {} })
      }
      try { localStorage.removeItem(hunkStorageKey) } catch {}
      router.push(`/practitioner/transcript/${sessionId}`)
    } catch (e) {
      setSaveError(`Error: ${e instanceof Error ? e.message : String(e)}`)
      finishingRef.current = false
      setSaving(false)
    }
  }

  return (
    <GameResultContext.Provider value={reportGame}>
    <ArtworkContext.Provider value={async picture => {
      const form = new FormData()
      form.append('file', picture, 'coloring.jpg')
      const res = await fetch(`/api/practitioner/sessions/${sessionId}/notes-images`, { method: 'POST', body: form }).catch(() => null)
      return !!res?.ok
    }}>
    <main className="min-h-screen bg-gray-50 px-4 py-6">
      <div className="max-w-3xl mx-auto">

        {/* Header */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-gray-400 uppercase tracking-wide">Session</p>
            <p className="font-bold text-gray-900 text-lg">{studentName}</p>
            <p className="text-sm text-gray-500">{lesson.title}</p>
            <p className="text-xs text-gray-400">{new Date(sessionDate + 'T00:00:00').toLocaleDateString()}</p>
          </div>
          <div className="text-right flex flex-col items-end gap-2">
            <a href={`/lessons/${lessonId}/print`} target="_blank" className="text-xs bg-gray-100 text-gray-600 px-3 py-1.5 rounded-lg hover:bg-gray-200 transition-colors">
              🖨 Print Lesson
            </a>
            <div>
              <p className="text-xs text-gray-400">Hunk</p>
              <p className="text-3xl font-bold text-[#8a7060]">{currentHunk + 1}</p>
              <p className="text-xs text-gray-400">of {lesson.hunks.length}</p>
            </div>
            {/* Timer */}
            {timeLeft === null ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  value={timerMinutesInput}
                  onChange={e => setTimerMinutesInput(e.target.value)}
                  placeholder="min"
                  className="w-14 px-2 py-1 rounded-lg text-xs font-semibold bg-white border border-gray-300 text-center focus:outline-none focus:ring-2 focus:ring-[#C9A435]"
                  aria-label="Timer minutes"
                />
                <span className="text-xs text-gray-400">min</span>
                <button onClick={() => startTimer(Number(timerMinutesInput))} className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#fbf5e3] text-[#5a4a3a] border border-[#e8d79f] hover:bg-[#f0ede8] transition-colors">Start</button>
              </div>
            ) : (
              <div className={`text-center ${timeLeft === 0 ? 'animate-pulse' : timeLeft <= 300 ? 'animate-pulse' : ''}`}>
                <p className="text-xs text-gray-400">Time Left</p>
                <p className={`text-2xl font-bold tabular-nums ${
                  timeLeft === 0 ? 'text-red-600' :
                  timeLeft <= 300 ? 'text-[#8a7060]' :
                  'text-[#8a7060]'
                }`}>
                  {formatTime(timeLeft)}
                </p>
                <div className="flex items-center justify-center gap-2">
                  <button
                    onClick={toggleTimer}
                    className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
                  >
                    {timerActive ? 'Pause' : timeLeft === 0 ? 'Done' : 'Resume'}
                  </button>
                  <button
                    onClick={stopTimer}
                    className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
                  >
                    Stop
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Type to Talk — connect a tablet */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 mb-4 overflow-hidden">
          <button
            type="button"
            onClick={() => { setTtPanelOpen(o => !o); if (!ttPanelOpen) ensureTtChannel() }}
            className="w-full flex items-center justify-between px-5 py-3 text-sm font-medium text-gray-600 hover:bg-gray-50 transition-colors"
          >
            <span>📱 Connect a tablet {ttCode ? '· Connected' : ''}</span>
            <span className="text-gray-400">{ttPanelOpen ? '▲' : '▼'}</span>
          </button>
          {ttPanelOpen && (
            <div className="px-5 pb-5 border-t border-gray-100 pt-4 flex items-center gap-4 flex-wrap">
              {ttConnecting && !ttCode && <p className="text-sm text-gray-400">Connecting…</p>}
              {ttError && (
                <div className="flex items-center gap-2">
                  <p className="text-sm text-red-600">{ttError}</p>
                  <button type="button" onClick={ensureTtChannel} className="text-xs text-[#8a7060] hover:underline">Retry</button>
                </div>
              )}
              {ttQrDataUrl && (
                // Not a link — tapping it here just opened the tablet's
                // waiting screen on the practitioner's own device.
                <div className="shrink-0">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={ttQrDataUrl} alt="QR code to connect a student tablet — scan with the tablet's camera, do not tap here" width={90} height={90} className="bg-white rounded-lg border border-gray-100" />
                </div>
              )}
              <div className="flex-1 min-w-[200px]">
                {ttCode && <p className="text-sm text-gray-700">Code: <span className="font-mono font-bold tracking-wider">{ttCode}</span></p>}
                <p className="text-xs text-gray-400 mt-0.5">Scan this with the student&apos;s tablet camera (don&apos;t tap it here), then use &quot;Send to TT&quot; on any question to send it there.</p>
              </div>
            </div>
          )}
        </div>

        {/* Progress bar */}
        <div className="w-full bg-gray-200 rounded-full h-2 mb-4">
          <div className="bg-[#2a1f17] h-2 rounded-full transition-all" style={{ width: `${((currentHunk + 1) / lesson.hunks.length) * 100}%` }} />
        </div>

        {/* Observation panel — persistent */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 mb-4">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Student Observation</p>

          {/* Facilitator selector */}
          <div className="mb-4">
            <p className="text-xs text-gray-400 mb-1.5">Session run by</p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => selectCrp(null)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border-2 transition-colors ${
                  crpId === null
                    ? 'bg-[#2a1f17] border-[#a08060] text-white'
                    : 'border-[#e8d79f] text-[#8a7060] hover:bg-[#f0ede8]'
                }`}
              >
                Practitioner
              </button>
              {localCrps.map(crp => (
                <button
                  key={crp.id}
                  onClick={() => selectCrp(crp.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border-2 transition-colors ${
                    crpId === crp.id ? 'text-white' : 'hover:opacity-80'
                  }`}
                  style={crpId === crp.id
                    ? { backgroundColor: crp.color, borderColor: crp.color }
                    : { borderColor: crp.color, color: crp.color }
                  }
                >
                  {crp.name}
                </button>
              ))}
              {!addingCrp && (
                <button
                  onClick={() => setAddingCrp(true)}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold border-2 border-dashed border-gray-300 text-gray-400 hover:border-gray-400 hover:text-gray-600 transition-colors"
                >
                  + New CRP
                </button>
              )}
            </div>
            {addingCrp && (
              <div className="flex gap-2 mt-2">
                <input
                  type="text"
                  value={newCrpName}
                  onChange={e => setNewCrpName(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleAddCrp(); if (e.key === 'Escape') { setAddingCrp(false); setNewCrpName('') } }}
                  placeholder="CRP name…"
                  autoFocus
                  className="flex-1 border border-gray-200 rounded-lg px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435]"
                />
                <button onClick={handleAddCrp} disabled={savingCrp || !newCrpName.trim()} className="bg-[#2a1f17] text-white px-3 py-1 rounded-lg text-xs font-medium disabled:opacity-50">
                  {savingCrp ? '…' : 'Add'}
                </button>
                <button onClick={() => { setAddingCrp(false); setNewCrpName('') }} className="text-gray-400 text-xs px-1">Cancel</button>
              </div>
            )}
          </div>

          {/* Arrival regulation */}
          <div className="mb-3">
            <p className="text-xs text-gray-400 mb-1.5">Arrived</p>
            <div className="flex gap-2">
              <button
                onClick={() => toggleRegArrival('regulated')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border-2 transition-colors ${
                  regArrival === 'regulated'
                    ? 'bg-green-500 border-green-500 text-white'
                    : 'border-green-400 text-green-600 hover:bg-green-50'
                }`}
              >
                Regulated
              </button>
              <button
                onClick={() => toggleRegArrival('dysregulated')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border-2 transition-colors ${
                  regArrival === 'dysregulated'
                    ? 'bg-yellow-400 border-yellow-400 text-white'
                    : 'border-yellow-400 text-yellow-600 hover:bg-yellow-50'
                }`}
              >
                Dysregulated
              </button>
            </div>
          </div>

          {/* Session readiness & context */}
          <div className="mb-3 rounded-xl border border-[#e8d79f] bg-[#fbf5e3]/40 p-3">
            <ReadinessPanel ctx={ctx} setCtx={setCtx} onCopyToNotes={line => setSessionNotes(n => (n.trim() ? `${n.trim()}\n${line}` : line))} />
          </div>

          {/* Student state chips */}
          <p className="text-xs text-gray-400 mb-1.5">During the session</p>
          <div className="flex flex-wrap gap-2 mb-3">
            {STATE_OPTIONS.map(s => (
              <button
                key={s}
                onClick={() => toggleState(s)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium border-2 transition-colors ${
                  studentStates.includes(s)
                    ? 'bg-[#2a1f17] text-white border-[#a08060]'
                    : 'bg-white text-gray-600 border-gray-200 hover:border-[#C9A435]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          {/* Session notes */}
          <div className="mb-3">
            <SmartNotesField
              value={sessionNotes}
              onChange={setSessionNotes}
              placeholder="Session notes…"
              rows={2}
            />
          </div>

          {/* Video & Invoice */}
          <div className="flex flex-col gap-2 mb-3">
            <div>
              <p className="text-xs text-gray-400 mb-1">Session Video URL</p>
              <input
                type="text"
                value={sessionVideo}
                onChange={e => setSessionVideo(e.target.value)}
                placeholder="https://youtube.com/…"
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435]"
              />
            </div>
            <div>
              <p className="text-xs text-gray-400 mb-1">Invoice</p>
              <div className="flex gap-2 mb-2">
                <button type="button" onClick={() => setInvoiceMode('link')} className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${invoiceMode === 'link' ? 'bg-[#2a1f17] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>External Link</button>
                <button type="button" onClick={() => setInvoiceMode('generate')} className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${invoiceMode === 'generate' ? 'bg-[#2a1f17] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>Generate Invoice</button>
              </div>
              {invoiceMode === 'link' ? (
                <input
                  type="url"
                  value={sessionInvoice}
                  onChange={e => setSessionInvoice(e.target.value)}
                  placeholder="https://your-accounting-app.com/invoice/…"
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435]"
                />
              ) : (
                <div>
                  {sessionInvoice.startsWith('/practitioner/invoice/') ? (
                    <div className="flex items-center gap-3">
                      <a href={sessionInvoice} className="text-[#8a7060] text-sm font-medium hover:underline">View Invoice →</a>
                      <button type="button" onClick={() => setSessionInvoice('')} className="text-xs text-gray-400 hover:text-gray-600">Remove</button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleGenerateInvoice}
                      disabled={generatingInvoice}
                      className="bg-[#2a1f17] text-white px-4 py-1.5 rounded-lg text-sm font-medium hover:bg-[#5a4a3a] disabled:opacity-60 transition-colors"
                    >
                      {generatingInvoice ? 'Creating…' : 'Create Invoice'}
                    </button>
                  )}
                  {invoiceError && <p className="text-xs text-red-600 mt-1">{invoiceError}</p>}
                </div>
              )}
            </div>
          </div>

          {/* Departure regulation */}
          <div>
            <p className="text-xs text-gray-400 mb-1.5">Departed</p>
            <div className="flex gap-2">
              <button
                onClick={() => toggleRegDeparture('regulated')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border-2 transition-colors ${
                  regDeparture === 'regulated'
                    ? 'bg-green-500 border-green-500 text-white'
                    : 'border-green-400 text-green-600 hover:bg-green-50'
                }`}
              >
                Regulated
              </button>
              <button
                onClick={() => toggleRegDeparture('dysregulated')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border-2 transition-colors ${
                  regDeparture === 'dysregulated'
                    ? 'bg-yellow-400 border-yellow-400 text-white'
                    : 'border-yellow-400 text-yellow-600 hover:bg-yellow-50'
                }`}
              >
                Dysregulated
              </button>
            </div>
            <AfterChips ctx={ctx} setCtx={setCtx} />
          </div>
        </div>

        {/* Lesson content card */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 mb-4">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-4">Hunk {hunk.number}</p>
          {/* The lesson's coloring page, available on every hunk. */}
          <ColoringPageCard compact lessonId={lessonId} title={lesson.title} canMake
            initialUrl={lesson.hunks[lesson.hunks.length - 1]?.coloringPage?.imageUrl}
            onSend={g => handleSendGameToTt(g)} />

          {hunk.imageUrl && (
            <>
              <img src={hunk.imageUrl} alt={hunk.imageAlt || ''} className="w-full max-h-48 object-contain rounded-xl mb-2 bg-gray-50" />
              <button type="button" onClick={() => handleSendImageToTt(hunk.imageUrl!, hunk.imageAlt)}
                className="mb-4 text-xs font-semibold bg-[#fdf9f4] text-[#2a1f17] border-2 border-[#a08060] px-3 py-1.5 rounded-lg hover:bg-[#f0ede8]">
                {pictureSent ? '✓ Sent' : '📲 Send picture to tablet'}
              </button>
            </>
          )}

          <p className="text-gray-900 leading-relaxed mb-5">{hunk.text}</p>

          {hunk.watchVideo && (
            <WatchVideoCard video={hunk.watchVideo} onSendToTablet={() => handleSendVideoToTt(hunk.watchVideo!.videoId, hunk.watchVideo!.title)} />
          )}

          {/* Spelling words */}
          <div className="mb-5 p-3 bg-gray-50 rounded-xl">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Spelling Words</p>
            <div className="space-y-2">
              {capture.keywords.map((kw, i) => (
                <div key={i} className={`flex items-center justify-between rounded-lg px-2 py-1 ${kw.asked ? '' : 'opacity-40'}`}>
                  <div className="flex items-center gap-2">
                    <span className={`font-bold ${kw.asked ? 'text-gray-900' : 'text-gray-400 line-through'}`}>{kw.keyword}</span>
                    <span className="text-xs text-gray-400">{kw.keyword.replace(/\s/g, '').length} letters</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <MisspokeCounter value={kw.misspokeCount} onChange={d => updateKeywordMisspoke(i, d)} />
                    <button
                      onClick={() => toggleKeywordAsked(i)}
                      className={`text-xs px-2 py-0.5 rounded border transition-colors ${kw.asked ? 'text-gray-400 border-gray-200 hover:bg-red-50 hover:text-red-500 hover:border-red-200' : 'text-[#8a7060] border-[#e8d79f] hover:bg-[#f0ede8]'}`}
                    >
                      {kw.asked ? 'Skip' : 'Undo'}
                    </button>
                  </div>
                </div>
              ))}
              {capture.extraKeywords.map((ek, i) => (
                <div key={`extra-${i}`} className={`flex items-center justify-between rounded-lg px-2 py-1 ${ek.skipped ? 'opacity-40' : ''}`}>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={ek.word}
                      onChange={e => updateExtraKeyword(i, { word: e.target.value.toUpperCase() })}
                      placeholder="+ Add word…"
                      className="font-bold text-gray-900 bg-transparent border-b border-gray-300 focus:border-blue-500 focus:outline-none text-sm w-28 placeholder:text-gray-400 placeholder:font-normal"
                    />
                    {ek.word.trim() && (
                      <span className="text-xs text-gray-400">{ek.word.replace(/\s/g, '').length} letters</span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    {!ek.skipped && <MisspokeCounter value={ek.misspokeCount} onChange={d => updateExtraKeyword(i, { misspokeCount: Math.max(0, ek.misspokeCount + d) })} />}
                    <button
                      onClick={() => updateExtraKeyword(i, { skipped: !ek.skipped, misspokeCount: 0 })}
                      className={`text-xs px-2 py-0.5 rounded border transition-colors ${ek.skipped ? 'text-[#8a7060] border-[#e8d79f] hover:bg-[#f0ede8]' : 'text-gray-400 border-gray-200 hover:bg-red-50 hover:text-red-500 hover:border-red-200'}`}
                    >
                      {ek.skipped ? 'Undo' : 'Skip'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Writing Prompt */}
          <div className="mb-5 mt-1 p-4 bg-[#fbf5e3] rounded-xl border border-[#e8d79f]">
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-semibold text-[#8a7060] uppercase tracking-wide">Writing Prompt</p>
              <div className="flex items-center gap-2">
                <div className="flex rounded-lg border border-[#e8d79f] overflow-hidden text-xs">
                  {(['beginner', 'intermediate', 'pro'] as const).map(level => (
                    <button
                      key={level}
                      onClick={() => setWritingLevel(level)}
                      className={`px-2 py-1 capitalize transition-colors ${writingLevel === level ? 'bg-[#2a1f17] text-white' : 'bg-white text-[#8a7060] hover:bg-[#f0ede8]'}`}
                    >
                      {level}
                    </button>
                  ))}
                </div>
                {!capture.writingSkipped && editingWP !== currentHunk && getEffectiveWritingPrompt(currentHunk) && (
                  // questionIdx -1 marks the writing prompt (not one of the hunk's questions)
                  <button
                    onClick={() => handleSendToTt(currentHunk, -1, getEffectiveWritingPrompt(currentHunk) ?? '', 'writingResponse')}
                    className={`text-xs px-2 py-0.5 rounded border shrink-0 transition-colors font-medium ${
                      activeTtQuestion?.hunkIdx === currentHunk && activeTtQuestion?.questionIdx === -1
                        ? 'text-[#5a4a3a] bg-[#fdf9f4] border-[#e8d79f]'
                        : 'text-[#8a7060] border-[#e8d79f] bg-white hover:bg-[#f0ede8]'
                    }`}
                  >
                    {activeTtQuestion?.hunkIdx === currentHunk && activeTtQuestion?.questionIdx === -1 ? '✓ Sent to Speller’s Tablet' : 'Send to Speller’s Tablet'}
                  </button>
                )}
                {!capture.writingSkipped && editingWP !== currentHunk && (
                  <button
                    onClick={() => { setEditDraft(getEffectiveWritingPrompt(currentHunk) ?? ''); setEditingWP(currentHunk) }}
                    className="text-gray-300 hover:text-[#2a1f17] text-sm transition-colors"
                    title="Edit writing prompt"
                  >✏</button>
                )}
              </div>
            </div>
            {editingWP === currentHunk ? (
              <div className="space-y-1 mb-2">
                <textarea
                  value={editDraft}
                  onChange={e => setEditDraft(e.target.value)}
                  rows={2}
                  autoFocus
                  className="w-full border border-[#e8d79f] rounded-lg px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#C9A435] resize-none"
                />
                <div className="flex gap-2">
                  <button onClick={() => commitWritingPromptEdit(currentHunk)} className="text-xs bg-[#2a1f17] text-white px-3 py-1 rounded-lg hover:bg-[#5a4a3a]">Save</button>
                  <button onClick={() => setEditingWP(null)} className="text-xs text-gray-500 hover:text-gray-700">Cancel</button>
                </div>
              </div>
            ) : (
              getEffectiveWritingPrompt(currentHunk) && !capture.writingSkipped && (
                <p className="text-xs text-[#8a7060] italic mb-2">{getEffectiveWritingPrompt(currentHunk)}</p>
              )
            )}
            {capture.writingSkipped ? (
              <p className="text-xs text-gray-400 italic mb-2">Skipped — student did not engage in writing</p>
            ) : (
              <textarea
                value={capture.writingResponse}
                onChange={e => updateWritingResponse(e.target.value)}
                placeholder="Type the student's written response…"
                rows={3}
                className="w-full text-sm border-2 border-[#e8d79f] rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-[#C9A435] focus:border-pink-300 resize-none text-gray-800 placeholder-pink-300 bg-white"
              />
            )}
            <div className="flex items-center gap-4 mt-2">
              {!capture.writingSkipped && capture.writingResponse && (
                <span className="text-xs font-semibold text-[#8a7060]">
                  {capture.writingResponse.replace(/\s/g, '').length} letters
                </span>
              )}
              {!capture.writingSkipped && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-500">Misspoke:</span>
                  <MisspokeCounter value={capture.writingMisspokes} onChange={updateWritingMisspokes} />
                </div>
              )}
              <button
                onClick={toggleWritingSkipped}
                className={`text-xs font-semibold px-3 py-1 rounded-full border-2 transition-colors ml-auto ${capture.writingSkipped ? 'bg-[#fdf9f4] text-[#8a7060] border-[#e8d79f] hover:bg-[#f0ede8]' : 'bg-white text-red-500 border-red-300 hover:bg-red-50'}`}
              >
                {capture.writingSkipped ? 'Undo Skip' : 'Skip'}
              </button>
            </div>
          </div>

          {/* Questions */}
          <div className="space-y-5">
            {capture.questions.map((q, i) => {
              const color = QUESTION_COLORS[q.questionType] ?? '#666'
              const isKnown = q.questionType === 'KNOWN'
              const isSemiOpen = q.questionType === 'SEMI-OPEN'
              const isOpen = q.questionType === 'OPEN' || q.questionType === 'PRIOR KNOWLEDGE'
              const isVakt = q.questionType === 'VAKT'
              const isMath = q.questionType === 'MATH'
              const answers = q.expectedAnswer.split('/').map(a => a.trim()).filter(Boolean)

              return (
                <div key={i} className={`border rounded-xl p-4 transition-colors ${q.asked ? 'border-gray-100' : 'border-gray-100 opacity-50'}`}>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    {editingQKey === `${currentHunk}-${i}` ? (
                      <div className="flex-1 space-y-1">
                        <textarea
                          value={editDraft}
                          onChange={e => setEditDraft(e.target.value)}
                          rows={2}
                          autoFocus
                          className="w-full border border-[#e8d79f] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435] resize-none"
                        />
                        <div className="flex gap-2">
                          <button onClick={() => commitQuestionEdit(currentHunk, i)} className="text-xs bg-[#2a1f17] text-white px-3 py-1 rounded-lg hover:bg-[#5a4a3a]">Save</button>
                          <button onClick={() => setEditingQKey(null)} className="text-xs text-gray-500 hover:text-gray-700">Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex-1 flex items-start gap-1">
                        <p className={`flex-1 text-sm font-semibold ${q.asked ? '' : 'text-gray-400 line-through'}`} style={q.asked ? { color } : {}}>{q.questionText}</p>
                        <button
                          onClick={() => { setEditDraft(q.questionText); setEditingQKey(`${currentHunk}-${i}`) }}
                          className="text-gray-300 hover:text-[#2a1f17] text-sm transition-colors shrink-0"
                          title="Edit question"
                        >✏</button>
                      </div>
                    )}
                    {(isOpen || isKnown || isSemiOpen || isMath) && (
                      <button
                        onClick={() => handleSendToTt(currentHunk, i, q.questionText, isOpen ? 'capturedAnswer' : 'spellerSentence')}
                        className={`text-xs px-2 py-0.5 rounded border shrink-0 transition-colors font-medium ${
                          activeTtQuestion?.hunkIdx === currentHunk && activeTtQuestion?.questionIdx === i
                            ? 'text-[#5a4a3a] bg-[#fdf9f4] border-[#e8d79f]'
                            : 'text-[#8a7060] border-[#e8d79f] hover:bg-[#f0ede8]'
                        }`}
                      >
                        {activeTtQuestion?.hunkIdx === currentHunk && activeTtQuestion?.questionIdx === i ? '✓ Sent to Speller’s Tablet' : 'Send to Speller’s Tablet'}
                      </button>
                    )}
                    <button
                      onClick={() => toggleQuestionAsked(i)}
                      className={`text-xs px-2 py-0.5 rounded border shrink-0 transition-colors ${q.asked ? 'text-gray-400 border-gray-200 hover:bg-red-50 hover:text-red-500 hover:border-red-200' : 'text-[#8a7060] border-[#e8d79f] hover:bg-[#f0ede8]'}`}
                    >
                      {q.asked ? 'Skip' : 'Undo'}
                    </button>
                  </div>

                  {/* KNOWN — answer + misspoke counter + sentence */}
                  {isKnown && (
                    <div className="space-y-2">
                      {q.expectedAnswer && (
                        <div className="flex flex-wrap gap-2">
                          {q.expectedAnswer.split('/').map(a => a.trim()).filter(Boolean).map((ans, ai) => (
                            <span key={ai} className="flex items-center gap-1.5">
                              <span className="px-3 py-1.5 rounded-lg text-sm font-medium bg-[#fbf5e3] border border-[#e8d79f] text-[#5a4a3a]">{ans}</span>
                              <span className="px-2 py-1 rounded-lg text-xs font-semibold bg-gray-100 text-gray-500">{ans.replace(/\s/g, '').length}</span>
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-gray-500">Misspoke:</span>
                        <MisspokeCounter value={q.misspokeCount} onChange={d => updateQuestionMisspoke(i, d)} />
                      </div>
                      <textarea
                        value={q.spellerSentence}
                        onChange={e => setSpellerSentence(i, e.target.value)}
                        placeholder="Speller's full sentence…"
                        rows={2}
                        className="w-full border-2 border-[#e8d79f] bg-[#fbf5e3] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435] resize-none placeholder-gray-400"
                      />
                    </div>
                  )}

                  {/* SEMI-OPEN — misspoke counter + each answer toggleable + sentence */}
                  {isSemiOpen && (
                    <div className="space-y-2">
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-gray-500">Misspoke:</span>
                        <MisspokeCounter value={q.misspokeCount} onChange={d => updateQuestionMisspoke(i, d)} />
                      </div>
                      <div className="flex flex-wrap gap-2 mt-2">
                        {answers.map((ans, ai) => (
                          <span key={ai} className="flex items-center gap-1.5">
                            <button
                              onClick={() => toggleCompletedAnswer(i, ans)}
                              className={`px-3 py-1.5 rounded-lg text-sm font-medium border-2 transition-colors ${
                                q.completedAnswers.includes(ans)
                                  ? 'text-white border-transparent'
                                  : 'bg-white border-gray-200 text-gray-700 hover:border-[#C9A435]'
                              }`}
                              style={q.completedAnswers.includes(ans) ? { backgroundColor: color, borderColor: color } : {}}
                            >
                              {ans}
                            </button>
                            <span className="px-2 py-1 rounded-lg text-xs font-semibold bg-gray-100 text-gray-500">{ans.replace(/\s/g, '').length}</span>
                          </span>
                        ))}
                      </div>
                      <textarea
                        value={q.spellerSentence}
                        onChange={e => setSpellerSentence(i, e.target.value)}
                        placeholder="Speller's full sentence…"
                        rows={2}
                        className="w-full border-2 border-[#e8d79f] bg-[#fbf5e3] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435] resize-none placeholder-gray-400"
                      />
                    </div>
                  )}

                  {/* OPEN / PRIOR KNOWLEDGE — text input + misspoke counter */}
                  {isOpen && (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={q.capturedAnswer}
                        onChange={e => setCapturedAnswer(i, e.target.value)}
                        placeholder="Type student's response…"
                        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435]"
                      />
                      <div className="flex items-center gap-3">
                        <span className="text-xs text-gray-500">Misspoke:</span>
                        <MisspokeCounter value={q.misspokeCount} onChange={d => updateQuestionMisspoke(i, d)} />
                        {q.capturedAnswer && (
                          <span className="text-xs text-gray-400">{q.capturedAnswer.replace(/\s/g, '').length} letters</span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* MATH — correct / incorrect + sentence */}
                  {isMath && (
                    <div className="space-y-2">
                      {q.expectedAnswer && (
                        <p className="text-xs text-gray-500">Answer: <span className="font-semibold text-[#5a4a3a]">{q.expectedAnswer}</span></p>
                      )}
                      <div className="flex gap-2">
                        <button
                          onClick={() => setCapturedAnswer(i, q.capturedAnswer === 'correct' ? '' : 'correct')}
                          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${q.capturedAnswer === 'correct' ? 'bg-purple-600 text-white' : 'bg-purple-50 text-purple-700 hover:bg-purple-100'}`}
                        >
                          ✓ Correct
                        </button>
                        <button
                          onClick={() => setCapturedAnswer(i, q.capturedAnswer === 'incorrect' ? '' : 'incorrect')}
                          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${q.capturedAnswer === 'incorrect' ? 'bg-red-600 text-white' : 'bg-red-50 text-red-700 hover:bg-red-100'}`}
                        >
                          ✗ Incorrect
                        </button>
                      </div>
                      <textarea
                        value={q.spellerSentence}
                        onChange={e => setSpellerSentence(i, e.target.value)}
                        placeholder="Speller's full sentence…"
                        rows={2}
                        className="w-full border-2 border-[#e8d79f] bg-[#fbf5e3] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435] resize-none placeholder-gray-400"
                      />
                    </div>
                  )}

                  {/* VAKT — video (opens in a new window) */}
                  {isVakt && (() => {
                    const src = lesson.hunks[currentHunk]?.questions[i]
                    if (!src?.youtubeVideoId && !src?.youtubeQuery) return null
                    return (
                      <div className="mb-3 text-center">
                        <VaktVideoQR
                          videoId={src.youtubeVideoId}
                          searchQuery={src.youtubeQuery}
                          description={src.youtubeDescription}
                          duration={src.youtubeDuration}
                          videoTitle={src.youtubeVideoTitle}
                          onSendToTablet={src.youtubeVideoId ? () => handleSendVideoToTt(src.youtubeVideoId!, src.youtubeVideoTitle) : undefined}
                        />
                      </div>
                    )
                  })()}

                  {/* VAKT — completion toggle */}
                  {isVakt && (
                    <button
                      onClick={() => setCapturedAnswer(i, q.capturedAnswer === 'COMPLETED' ? '' : 'COMPLETED')}
                      className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${q.capturedAnswer === 'COMPLETED' ? 'bg-red-600 text-white' : 'bg-red-50 text-red-700 hover:bg-red-100'}`}
                    >
                      ✓ Activity Done
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* VAKT brain break after this page (play here or send to the tablet) */}
        {lesson.hunks[currentHunk]?.brainBreak && !capture.skipped && (
          <BrainBreakCard
            game={lesson.hunks[currentHunk].brainBreak!}
            onSendToTablet={() => handleSendGameToTt(lesson.hunks[currentHunk].brainBreak!)}
          />
        )}

        {/* Navigation */}
        {saveError && <p className="text-sm text-red-600 text-center pb-2">{saveError}</p>}
        <div className="flex gap-3">
          {currentHunk > 0 && (
            <button onClick={() => setCurrentHunk(h => h - 1)} className="bg-gray-100 text-gray-700 border-2 border-[#a08060] px-4 py-3 rounded-xl font-medium text-sm hover:bg-gray-200 transition-colors">
              ← Back
            </button>
          )}
          <button onClick={handleSaveAndExit} disabled={saving} className="bg-white text-gray-700 px-4 py-3 rounded-xl font-medium text-sm border-2 border-gray-300 hover:bg-gray-50 disabled:opacity-60 transition-colors">
            {saving ? '…' : '💾 Save & Exit'}
          </button>
          {capture.skipped ? (
            <button
              onClick={() => {
                setCaptures(prev => {
                  const next = [...prev]
                  const c = next[currentHunk]
                  next[currentHunk] = {
                    ...c,
                    skipped: false,
                    keywords: c.keywords.map(k => ({ ...k, asked: true, misspokeCount: 0 })),
                    extraKeywords: c.extraKeywords.map(e => ({ ...e, skipped: false, misspokeCount: 0 })),
                    questions: c.questions.map(q => ({ ...q, asked: true, misspokeCount: 0, capturedAnswer: '', completedAnswers: [] })),
                    writingSkipped: false,
                    writingResponse: '',
                    writingMisspokes: 0,
                  }
                  return next
                })
              }}
              className="bg-[#fbf5e3] text-[#8a7060] px-4 py-3 rounded-xl font-medium text-sm border border-[#e8d79f] hover:bg-[#f0ede8] transition-colors"
            >
              Unskip
            </button>
          ) : (
            <button
              onClick={() => {
                // Build the updated pages here so finishing on the last page
                // includes this skip (it used to complete with stale state,
                // counting the skipped last page as done and all-correct).
                const next = captures.map((c, i) => (i === currentHunk ? skippedCapture(c) : c))
                setCaptures(next)
                if (!isLast) setCurrentHunk(h => h + 1)
                else handleComplete(next)
              }}
              className="bg-gray-100 text-gray-500 px-4 py-3 rounded-xl font-medium text-sm border border-gray-200 hover:bg-gray-200 transition-colors"
            >
              Skip Page
            </button>
          )}
          {!isLast && (
            <button onClick={handleEndSessionHere} disabled={saving} title="Student has to stop — finish now and count only the pages done" className="bg-white text-red-600 px-4 py-3 rounded-xl font-medium text-sm border-2 border-red-200 hover:bg-red-50 disabled:opacity-60 transition-colors">
              ⏹ End session here
            </button>
          )}
          {!isLast ? (
            <button onClick={() => { autoSave(); setCurrentHunk(h => h + 1) }} className="flex-1 bg-[#2a1f17] text-white py-3 rounded-xl font-medium text-sm hover:bg-[#5a4a3a] transition-colors">
              Next Hunk →
            </button>
          ) : (
            <button onClick={handleComplete} disabled={saving} className="flex-1 bg-[#2a1f17] text-white py-3 rounded-xl font-bold text-sm hover:bg-[#5a4a3a] disabled:opacity-60 transition-colors">
              {saving ? 'Saving…' : '✓ Complete Session'}
            </button>
          )}
        </div>
      </div>
    </main>
    </ArtworkContext.Provider>
    </GameResultContext.Provider>
  )
}

function MisspokeCounter({ value, onChange, disabled }: { value: number; onChange: (delta: number) => void; disabled?: boolean }) {
  return (
    <div className={`flex items-center gap-2 ${disabled ? 'pointer-events-none opacity-30' : ''}`}>
      <button onClick={() => onChange(-1)} className="w-7 h-7 rounded-full bg-gray-200 text-gray-700 font-bold text-sm hover:bg-gray-300 transition-colors">−</button>
      <span className={`w-6 text-center font-bold text-sm ${value > 0 ? 'text-red-600' : 'text-gray-400'}`}>{value}</span>
      <button onClick={() => onChange(1)} className="w-7 h-7 rounded-full bg-red-100 text-red-700 font-bold text-sm hover:bg-red-200 transition-colors">+</button>
    </div>
  )
}
