'use client'

import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ChangeEvent, useLayoutEffect } from 'react'

const SENTENCE_ENDERS = ['.', '!', '?']
const SPEECH_RATE = 1.15

export interface FinishedParagraph {
  text: string
  misspokeCount: number
}

export interface TypeToTalkSurfaceHandle {
  getAllParagraphs: () => FinishedParagraph[]
  reset: () => void
}

function speak(text: string) {
  const trimmed = text.trim()
  if (!trimmed || typeof window === 'undefined' || !window.speechSynthesis) return
  const utterance = new SpeechSynthesisUtterance(trimmed)
  utterance.rate = SPEECH_RATE
  window.speechSynthesis.speak(utterance)
}

interface TypeToTalkSurfaceProps {
  placeholder?: string
  rows?: number
  currentQuestion?: string
  onLiveChange?: (info: { combinedText: string; totalMisspokeCount: number }) => void
  /** Speller's tablet: big question and answer text, with A− / A+ to adjust (remembered on the tablet). */
  large?: boolean
}

const QUESTION_SIZES = ['text-xl', 'text-2xl', 'text-3xl', 'text-4xl', 'text-5xl']
const ANSWER_SIZES = ['text-lg', 'text-xl', 'text-2xl', 'text-3xl', 'text-4xl']
const SIZE_KEY = 'tt-tablet-text-size'

const TypeToTalkSurface = forwardRef<TypeToTalkSurfaceHandle, TypeToTalkSurfaceProps>(
  function TypeToTalkSurface({ placeholder, rows = 10, currentQuestion, onLiveChange, large = false }, ref) {
    const [size, setSize] = useState(3)
    // On the speller's tablet the box starts small and grows a line at a time
    // as they write (up to about 8 lines, then it scrolls).
    const boxRef = useRef<HTMLTextAreaElement>(null)
    useLayoutEffect(() => {
      const el = boxRef.current
      if (!el || !large) return
      const line = parseFloat(getComputedStyle(el).lineHeight) || 32
      const pad = el.offsetHeight - el.clientHeight + parseFloat(getComputedStyle(el).paddingTop) + parseFloat(getComputedStyle(el).paddingBottom)
      el.style.height = 'auto'
      const want = Math.min(el.scrollHeight + (el.offsetHeight - el.clientHeight), line * 8 + pad)
      el.style.height = `${Math.max(want, line * rows + pad)}px`
      el.style.overflowY = el.scrollHeight > want ? 'auto' : 'hidden'
    })
    useEffect(() => {
      if (!large) return
      try { const n = parseInt(localStorage.getItem(SIZE_KEY) ?? '', 10); if (n >= 0 && n < QUESTION_SIZES.length) setSize(n) } catch {}
    }, [large])
    function changeSize(d: number) {
      setSize(prev => { const n = Math.min(QUESTION_SIZES.length - 1, Math.max(0, prev + d)); try { localStorage.setItem(SIZE_KEY, String(n)) } catch {}; return n })
    }
    const [text, setText] = useState('')
    const [misspokeCount, setMisspokeCount] = useState(0)
    const [finishedParagraphs, setFinishedParagraphs] = useState<FinishedParagraph[]>([])
    const paragraphStartRef = useRef(0)
    const wordStartRef = useRef(0)
    const sentenceStartRef = useRef(0)
    const speechUnlockedRef = useRef(false)

    function unlockSpeech() {
      if (speechUnlockedRef.current || typeof window === 'undefined' || !window.speechSynthesis) return
      speechUnlockedRef.current = true
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(''))
    }

    function finishParagraph(newValue: string, cursor: number) {
      const paragraph = newValue.slice(paragraphStartRef.current, cursor - 2).trim()
      paragraphStartRef.current = cursor
      wordStartRef.current = cursor
      sentenceStartRef.current = cursor
      if (paragraph) {
        speak(paragraph)
        setFinishedParagraphs(prev => [...prev, { text: paragraph, misspokeCount }])
      }
      setMisspokeCount(0)
    }

    function handleTextChange(e: ChangeEvent<HTMLTextAreaElement>) {
      const newValue = e.target.value
      const oldValue = text
      const cursor = e.target.selectionStart ?? newValue.length

      if (newValue.length > oldValue.length) {
        const insertedLength = newValue.length - oldValue.length
        setText(newValue)
        if (insertedLength !== 1) return // paste / autocomplete block insert — skip letter-by-letter speech
        const char = newValue[cursor - 1]

        if (/[a-zA-Z]/.test(char)) {
          speak(char)
        } else if (char === ' ') {
          // Word boundary — everything since the last word/sentence/paragraph boundary, excluding this space.
          const word = newValue.slice(wordStartRef.current, cursor - 1)
          wordStartRef.current = cursor
          speak(word)
        } else if (SENTENCE_ENDERS.includes(char)) {
          // Sentence boundary — everything since the last sentence/paragraph boundary, including this punctuation.
          const sentence = newValue.slice(sentenceStartRef.current, cursor)
          sentenceStartRef.current = cursor
          wordStartRef.current = cursor // the sentence just spoken already covered its trailing word
          speak(sentence)
        } else if (char === '\n' && newValue[cursor - 2] === '\n') {
          finishParagraph(newValue, cursor)
        }
      } else if (newValue.length < oldValue.length) {
        setMisspokeCount(m => m + (oldValue.length - newValue.length))
        setText(newValue)
      } else {
        setText(newValue)
      }
    }

    function getAllParagraphs(): FinishedParagraph[] {
      const trailing = text.slice(paragraphStartRef.current).trim()
      return trailing ? [...finishedParagraphs, { text: trailing, misspokeCount }] : finishedParagraphs
    }

    useEffect(() => {
      if (!onLiveChange) return
      const combinedText = getAllParagraphs().map(p => p.text).join('\n\n')
      const totalMisspokeCount = finishedParagraphs.reduce((sum, p) => sum + p.misspokeCount, 0) + misspokeCount
      onLiveChange({ combinedText, totalMisspokeCount })
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [text, misspokeCount, finishedParagraphs])

    useImperativeHandle(ref, () => ({
      getAllParagraphs,
      reset() {
        setText('')
        setMisspokeCount(0)
        setFinishedParagraphs([])
        paragraphStartRef.current = 0
        wordStartRef.current = 0
        sentenceStartRef.current = 0
      },
    }))

    return (
      <div className="space-y-3">
        {currentQuestion && (
          <div className="bg-[#fbf5e3] border-2 border-[#e8d79f] rounded-xl px-4 py-3">
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-semibold text-[#8a7060] uppercase tracking-wide">Question</p>
              {large && (
                <div className="flex gap-1">
                  <button type="button" onClick={() => changeSize(-1)} aria-label="Smaller text" className="w-10 h-9 rounded-lg border-2 border-[#a08060] bg-white text-[#2a1f17] text-sm font-bold">A−</button>
                  <button type="button" onClick={() => changeSize(1)} aria-label="Bigger text" className="w-10 h-9 rounded-lg border-2 border-[#a08060] bg-white text-[#2a1f17] text-lg font-bold">A+</button>
                </div>
              )}
            </div>
            <p className={`font-semibold text-[#2a1f17] leading-snug ${large ? QUESTION_SIZES[size] : 'text-sm'}`}>{currentQuestion}</p>
          </div>
        )}
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Type to Talk</p>
          <div className="flex items-center gap-3 text-xs text-gray-400">
            <span>{finishedParagraphs.length} paragraph{finishedParagraphs.length === 1 ? '' : 's'} finished</span>
            <span className={misspokeCount > 0 ? 'text-red-500 font-semibold' : ''}>{misspokeCount} misspoke{misspokeCount === 1 ? '' : 's'}</span>
          </div>
        </div>
        <textarea
          ref={boxRef}
          value={text}
          onChange={handleTextChange}
          onFocus={unlockSpeech}
          placeholder={placeholder ?? "Type here — letters are spoken as they're poked, words on space, sentences on a period, and paragraphs on a double Enter…"}
          rows={rows}
          autoCorrect="off"
          autoCapitalize="off"
          autoComplete="off"
          spellCheck={false}
          className={`w-full border-2 border-[#a08060] rounded-xl px-4 py-3 leading-relaxed font-serif focus:outline-none focus:ring-2 focus:ring-[#C9A435] ${large ? 'resize-none' : 'resize-y'} ${large ? ANSWER_SIZES[size] : 'text-base'}`}
        />
        <p className="text-xs text-gray-400">Press Enter twice to finish a paragraph — it will be read aloud.</p>
      </div>
    )
  }
)

export default TypeToTalkSurface
