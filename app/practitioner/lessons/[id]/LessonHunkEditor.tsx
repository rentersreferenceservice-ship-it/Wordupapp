'use client'

import { useState } from 'react'
import type { Hunk, Lesson, QuestionType } from '@/lib/types'
import VaktVideoQR from '@/app/components/VaktVideoQR'
import TabletConnectionProvider from '@/app/components/TabletConnectionProvider'
import SendToTabletButton from '@/app/components/SendToTabletButton'
import BrainBreakCard from '@/app/components/BrainBreakCard'
import WatchVideoCard from '@/app/components/WatchVideoCard'
import type { Student } from '@/lib/practitionerStore'
import StartSessionFromLesson from './StartSessionFromLesson'

const QUESTION_COLORS: Record<QuestionType, string> = {
  KNOWN: 'text-green-700',
  'SEMI-OPEN': 'text-orange-500',
  'PRIOR KNOWLEDGE': 'text-blue-600',
  MATH: 'text-purple-700',
  VAKT: 'text-red-500',
  OPEN: 'text-pink-500',
}

type EditingKey = {
  type: 'question'
  hunkIdx: number
  qIdx: number
} | {
  type: 'writing'
  hunkIdx: number
}

export default function LessonHunkEditor({
  lessonId,
  lessonTitle,
  initialHunks,
  qrMap,
  students,
  isAdmin = false,
  fullLesson,
}: {
  lessonId: string
  lessonTitle: string
  initialHunks: Hunk[]
  qrMap: Record<string, string>
  students: Student[]
  isAdmin?: boolean
  fullLesson?: Lesson
}) {
  const [hunks, setHunks] = useState<Hunk[]>(initialHunks)
  const [editing, setEditing] = useState<EditingKey | null>(null)
  const [draft, setDraft] = useState('')
  const [writingLevel, setWritingLevel] = useState<'beginner' | 'intermediate' | 'pro'>('intermediate')

  function getWritingPromptText(hunk: Hunk): string {
    return hunk.writingPrompts?.[writingLevel] ?? hunk.writingPrompt ?? ''
  }
  const hasEdits = JSON.stringify(hunks) !== JSON.stringify(initialHunks)

  // Admin-only: hunk body text editing
  const [editingHunkIdx, setEditingHunkIdx] = useState<number | null>(null)
  const [hunkDraft, setHunkDraft] = useState('')
  const [hunkSaving, setHunkSaving] = useState(false)
  const [hunkSaveSuccess, setHunkSaveSuccess] = useState<number | null>(null)
  const [hunkSaveError, setHunkSaveError] = useState<string | null>(null)

  function startHunkEdit(idx: number) {
    setEditingHunkIdx(idx)
    setHunkDraft(hunks[idx].text)
    setHunkSaveError(null)
  }

  async function saveHunkText() {
    if (editingHunkIdx === null || !fullLesson) return
    setHunkSaving(true)
    setHunkSaveError(null)
    const updatedHunks = hunks.map((h, i) =>
      i === editingHunkIdx ? { ...h, text: hunkDraft } : h
    )
    const res = await fetch(`/api/lessons/${lessonId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fullLesson, hunks: updatedHunks }),
    })
    setHunkSaving(false)
    if (res.ok) {
      setHunks(updatedHunks)
      setEditingHunkIdx(null)
      setHunkSaveSuccess(editingHunkIdx)
      setTimeout(() => setHunkSaveSuccess(null), 3000)
    } else {
      setHunkSaveError('Save failed — please try again.')
    }
  }

  function startEdit(key: EditingKey) {
    if (key.type === 'question') {
      setDraft(hunks[key.hunkIdx].questions[key.qIdx].question)
    } else {
      setDraft(getWritingPromptText(hunks[key.hunkIdx]))
    }
    setEditing(key)
  }

  function saveEdit() {
    if (!editing) return
    setHunks(prev => {
      const next = prev.map(h => ({ ...h, questions: [...h.questions] }))
      if (editing.type === 'question') {
        next[editing.hunkIdx].questions[editing.qIdx] = {
          ...next[editing.hunkIdx].questions[editing.qIdx],
          question: draft,
        }
      } else {
        const h = next[editing.hunkIdx]
        next[editing.hunkIdx] = {
          ...h,
          writingPrompt: draft,
          // Overwrite the specific tier being edited so it sticks for this session.
          writingPrompts: { beginner: '', intermediate: '', pro: '', ...h.writingPrompts, [writingLevel]: draft },
        }
      }
      return next
    })
    setEditing(null)
  }

  function cancelEdit() {
    setEditing(null)
  }

  function resetHunk(hunkIdx: number) {
    setHunks(prev => prev.map((h, i) => i === hunkIdx ? initialHunks[i] : h))
  }

  const isEditingKey = (key: EditingKey) =>
    editing?.type === key.type &&
    editing.hunkIdx === key.hunkIdx &&
    (key.type === 'writing' || (editing as { qIdx: number }).qIdx === key.qIdx)

  return (
    <TabletConnectionProvider>
      {hasEdits && (
        <div className="mb-4 bg-[#fbf5e3] border border-[#e8d79f] rounded-xl px-4 py-3 text-sm text-[#5a4a3a] print:hidden">
          You have edited questions — these changes will be saved to the student record when you start a session.
        </div>
      )}

      <div className="bg-[#fbf5e3] border border-[#e8d79f] rounded-xl px-5 py-4 mb-4 print:hidden">
        <StartSessionFromLesson
          lessonId={lessonId}
          lessonTitle={lessonTitle}
          students={students}
          customHunks={hasEdits ? hunks : null}
        />
      </div>

      {hunks.map((hunk, hunkIdx) => {
        const hunkEdited = JSON.stringify(hunk) !== JSON.stringify(initialHunks[hunkIdx])
        return (
          <section key={hunk.number} className="mb-8">
            {hunk.imageUrl && (
              <img
                src={hunk.imageUrl}
                alt={hunk.imageAlt || ''}
                className="w-full max-h-48 object-contain rounded-xl mb-3 bg-gray-50"
              />
            )}

            {isAdmin && editingHunkIdx === hunkIdx ? (
              <div className="mb-3 print:hidden">
                <textarea
                  value={hunkDraft}
                  onChange={e => setHunkDraft(e.target.value)}
                  rows={6}
                  autoFocus
                  className="w-full border border-[#a08060] rounded-lg px-3 py-2 text-sm text-gray-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#C9A435] resize-y"
                />
                <div className="flex items-center gap-3 mt-2">
                  <button
                    onClick={saveHunkText}
                    disabled={hunkSaving || hunkDraft.trim() === ''}
                    className="text-xs bg-[#2a1f17] text-white px-4 py-1.5 rounded-lg hover:bg-[#5a4a3a] disabled:opacity-50 font-semibold"
                  >
                    {hunkSaving ? 'Saving…' : 'Save to Lesson'}
                  </button>
                  <button
                    onClick={() => setEditingHunkIdx(null)}
                    disabled={hunkSaving}
                    className="text-xs text-gray-500 hover:text-gray-700"
                  >
                    Cancel
                  </button>
                  {hunkSaveError && <span className="text-xs text-red-600">{hunkSaveError}</span>}
                </div>
              </div>
            ) : (
              <div className="group relative mb-3">
                <p className="text-gray-900 leading-relaxed">{hunk.text}</p>
                {hunk.watchVideo && <div className="mt-3"><WatchVideoCard video={hunk.watchVideo} /></div>}
                {isAdmin && (
                  <button
                    onClick={() => startHunkEdit(hunkIdx)}
                    title="Edit lesson content"
                    className="print:hidden absolute top-0 right-0 opacity-0 group-hover:opacity-100 text-gray-300 hover:text-[#2a1f17] transition-opacity"
                  >
                    ✏
                  </button>
                )}
                {hunkSaveSuccess === hunkIdx && (
                  <span className="print:hidden text-xs text-[#8a7060] ml-2">✓ Saved</span>
                )}
              </div>
            )}

            {hunkEdited && (
              <button
                onClick={() => resetHunk(hunkIdx)}
                className="print:hidden text-xs text-gray-400 hover:text-red-500 mb-2 underline underline-offset-2"
              >
                Reset hunk to original
              </button>
            )}

            <div className="space-y-2 pl-2">
              {hunk.questions.map((q, qi) => {
                const key: EditingKey = { type: 'question', hunkIdx, qIdx: qi }
                const isActive = isEditingKey(key)
                const qrDataUrl = q.type === 'VAKT' ? qrMap[`${hunk.number}-${qi}`] : undefined
                return (
                  <div key={qi} className="group">
                    {isActive ? (
                      <div className="print:hidden space-y-1">
                        <textarea
                          value={draft}
                          onChange={e => setDraft(e.target.value)}
                          rows={2}
                          autoFocus
                          className="w-full border border-[#e8d79f] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435] resize-none"
                        />
                        <div className="flex gap-2">
                          <button onClick={saveEdit} className="text-xs bg-[#2a1f17] text-white px-3 py-1 rounded-lg hover:bg-[#5a4a3a]">Save</button>
                          <button onClick={cancelEdit} className="text-xs text-gray-500 hover:text-gray-700">Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start gap-2">
                        <div className="flex-1 flex items-start gap-3">
                          <div className="flex-1">
                            <span className={`font-medium ${QUESTION_COLORS[q.type]}`}>{q.question}</span>
                            {q.answer && <div className="ml-4 text-black font-normal">{q.answer}</div>}
                          </div>
                          {qrDataUrl && (
                            <div className="shrink-0 text-center" style={{ maxWidth: 96 }}>
                              <VaktVideoQR
                                qrDataUrl={qrDataUrl}
                                videoId={q.youtubeVideoId}
                                searchQuery={q.youtubeQuery}
                                description={q.youtubeDescription}
                                duration={q.youtubeDuration}
                                videoTitle={q.youtubeVideoTitle}
                              />
                            </div>
                          )}
                          <SendToTabletButton questionText={q.question} />
                        </div>
                        <button
                          onClick={() => startEdit(key)}
                          title="Edit question"
                          className="print:hidden opacity-0 group-hover:opacity-100 text-gray-300 hover:text-[#2a1f17] transition-opacity shrink-0 mt-0.5"
                        >
                          ✏
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Writing prompt */}
            {(() => {
              const key: EditingKey = { type: 'writing', hunkIdx }
              const isActive = isEditingKey(key)
              return hunk.writingPrompt || hunk.writingPrompts || isActive ? (
                <div className="mt-3 border border-[#e8d79f] rounded-lg p-3 bg-[#fbf5e3] group">
                  <div className="flex items-center justify-between mb-1">
                    <p className="text-xs font-semibold text-[#8a7060] uppercase tracking-wide">Writing Prompt</p>
                    <div className="flex items-center gap-2 print:hidden">
                      <div className="flex rounded-lg border border-[#e8d79f] overflow-hidden text-[10px]">
                        {(['beginner', 'intermediate', 'pro'] as const).map(level => (
                          <button
                            key={level}
                            onClick={() => setWritingLevel(level)}
                            className={`px-1.5 py-0.5 capitalize transition-colors ${writingLevel === level ? 'bg-[#2a1f17] text-white' : 'bg-white text-[#8a7060] hover:bg-[#f0ede8]'}`}
                          >
                            {level}
                          </button>
                        ))}
                      </div>
                      {!isActive && (
                        <button
                          onClick={() => startEdit(key)}
                          title="Edit writing prompt"
                          className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-[#2a1f17] transition-opacity text-sm"
                        >
                          ✏
                        </button>
                      )}
                    </div>
                  </div>
                  {isActive ? (
                    <div className="space-y-1">
                      <textarea
                        value={draft}
                        onChange={e => setDraft(e.target.value)}
                        rows={2}
                        autoFocus
                        className="w-full border border-[#e8d79f] rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435] resize-none bg-white"
                      />
                      <div className="flex gap-2">
                        <button onClick={saveEdit} className="text-xs bg-[#2a1f17] text-white px-3 py-1 rounded-lg hover:bg-[#5a4a3a]">Save</button>
                        <button onClick={cancelEdit} className="text-xs text-gray-500 hover:text-gray-700">Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm text-[#8a7060]">{getWritingPromptText(hunk)}</p>
                      {getWritingPromptText(hunk) && <SendToTabletButton questionText={getWritingPromptText(hunk)} />}
                    </div>
                  )}
                </div>
              ) : null
            })()}
            {hunk.brainBreak && <BrainBreakCard game={hunk.brainBreak} />}
          </section>
        )
      })}
    </TabletConnectionProvider>
  )
}
