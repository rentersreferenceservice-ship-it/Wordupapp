'use client'

import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'

interface FactCheckResult {
  perplexity: string
  gemini: string
  perplexityClean: boolean
  geminiClean: boolean
  geminiUnavailable?: boolean
  autoVerified: boolean
}

interface Change {
  hunkNumber: number
  originalText: string
  correctedText: string
  correctedQuestions: { index: number; question?: string; answer?: string }[]
}

interface CitationChange {
  index: number
  originalCitation: string
  citation: string
}

type Stage = 'idle' | 'checking' | 'results' | 'applying' | 'preview' | 'saving' | 'verifying'

export default function FactCheckButton({ lessonId }: { lessonId: string }) {
  const [stage, setStage] = useState<Stage>('idle')
  const [result, setResult] = useState<FactCheckResult | null>(null)
  const [changes, setChanges] = useState<Change[]>([])
  const [citationChanges, setCitationChanges] = useState<CitationChange[]>([])
  const [error, setError] = useState('')
  const [autoStage, setAutoStage] = useState<'checking' | 'done' | 'error' | null>(null)
  const [autoSummary, setAutoSummary] = useState('')

  useEffect(() => {
    const key = `autocheck_${lessonId}`
    if (sessionStorage.getItem(key) === '1') {
      sessionStorage.removeItem(key)
      runAutoCheck()
    }
  }, [])

  // Auto-check: runs fact check only — no auto-fix
  async function runAutoCheck() {
    setAutoStage('checking')
    try {
      const res = await fetch(`/api/lessons/${lessonId}/factcheck`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Fact check failed')

      if (data.perplexityClean) {
        setAutoSummary(data.autoVerified
          ? '✓ Perplexity found no issues — lesson auto-verified.'
          : '✓ Perplexity found no issues. Claude Opus has advisory notes — click Fact Check to view.'
        )
      } else {
        setAutoSummary('⚠️ Perplexity found issues with this lesson. Click Fact Check to review and apply corrections.')
      }
      setAutoStage('done')
    } catch (e) {
      setAutoSummary(e instanceof Error ? e.message : 'Auto-check failed')
      setAutoStage('error')
    }
  }

  async function runCheck() {
    setStage('checking')
    setError('')
    setResult(null)
    try {
      const res = await fetch(`/api/lessons/${lessonId}/factcheck`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Unknown error')
      setResult(data)
      setStage('results')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong')
      setStage('idle')
    }
  }

  async function applyFixes(issuesOverride?: string) {
    if (!result) return
    setStage('applying')
    setError('')
    try {
      const issues = issuesOverride ?? [
        !result.perplexityClean ? result.perplexity : '',
        !result.geminiClean ? result.gemini : '',
      ].filter(Boolean).join('\n\n')

      const res = await fetch(`/api/lessons/${lessonId}/apply-fixes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ issues }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        const msg = typeof data.error === 'string' ? data.error : JSON.stringify(data.error ?? `HTTP ${res.status}`)
        throw new Error(msg)
      }
      if (issuesOverride && (!data.changes || data.changes.length === 0)) {
        setError('Opus has no specific corrections to apply — its notes are advisory only. Edit the lesson manually if needed.')
        setStage('results')
        return
      }
      setChanges(data.changes ?? [])
      setCitationChanges(data.correctedCitations ?? [])
      setStage('preview')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setStage('results')
    }
  }

  // Save fixes then immediately re-run fact check in the same modal
  async function confirmFixes() {
    setStage('saving')
    try {
      const saveRes = await fetch(`/api/lessons/${lessonId}/apply-fixes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true, correctedHunks: changes, correctedCitations: citationChanges }),
      })
      if (!saveRes.ok) {
        const errData = await saveRes.json().catch(() => ({}))
        throw new Error(`Save failed (${saveRes.status}): ${errData.error ?? 'unknown'}`)
      }

      // Auto re-check so the user sees the result immediately
      setStage('verifying')
      const checkRes = await fetch(`/api/lessons/${lessonId}/factcheck`, { method: 'POST' })
      const checkData = await checkRes.json()
      if (!checkRes.ok) throw new Error(checkData.error ?? 'Fact check failed after save')
      setResult(checkData)
      setChanges([])
      setCitationChanges([])
      setError('')
      setStage('results')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong')
      setStage('preview')
    }
  }

  function close() {
    setStage('idle')
    setResult(null)
    setChanges([])
    setError('')
  }

  const showModal = stage !== 'idle' && stage !== 'checking' && typeof document !== 'undefined'

  const modal = showModal && createPortal(
    <div
      className="fixed inset-0 z-[9999] bg-black/50 flex items-center justify-center p-4"
      onClick={stage === 'results' || stage === 'preview' ? close : undefined}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-gray-900">
            {stage === 'applying' && '⏳ Generating Fixes…'}
            {stage === 'saving' && '💾 Saving…'}
            {stage === 'verifying' && '🔍 Verifying Fix…'}
            {stage === 'preview' && '📝 Review Changes'}
            {stage === 'results' && result?.autoVerified && '✓ Verified!'}
            {stage === 'results' && !result?.autoVerified && '⚠️ Issues Found'}
          </h2>
          {(stage === 'results' || stage === 'preview') && (
            <button onClick={close} className="text-gray-400 hover:text-gray-600 text-xl">✕</button>
          )}
        </div>

        <div className="px-6 py-5 space-y-4">

          {/* Loading states */}
          {(stage === 'applying' || stage === 'saving' || stage === 'verifying') && (
            <div className="text-center py-8 text-gray-500 text-sm space-y-2">
              <div className="text-2xl animate-pulse">
                {stage === 'applying' && '✍️'}
                {stage === 'saving' && '💾'}
                {stage === 'verifying' && '🔍'}
              </div>
              <p>
                {stage === 'applying' && 'Claude is rewriting the flagged sections. This takes about 15 seconds…'}
                {stage === 'saving' && 'Saving corrected lesson…'}
                {stage === 'verifying' && 'Saved. Now re-running Perplexity to verify the fix…'}
              </p>
            </div>
          )}

          {/* Fact check results */}
          {stage === 'results' && result && (
            <>
              {result.autoVerified && (
                <div className="bg-[#fbf5e3] border border-[#e8d79f] rounded-xl p-4">
                  <p className="text-green-800 font-semibold">Perplexity confirmed accuracy. Lesson auto-verified — you&apos;ll receive a confirmation email.</p>
                </div>
              )}

              {!result.perplexityClean && (
                <div className="bg-[#fbf5e3] border border-[#e8d79f] rounded-xl p-4">
                  <p className="text-[#5a4a3a] font-semibold">Perplexity found issues. Click &quot;Apply Fixes&quot; and Claude will rewrite only the flagged facts for you to review before anything saves.</p>
                </div>
              )}

              <div className={`rounded-xl border p-4 ${result.perplexityClean ? 'border-[#e8d79f] bg-[#fbf5e3]' : 'border-red-300 bg-red-50'}`}>
                <p className="text-sm font-bold mb-2">Perplexity AI — {result.perplexityClean ? '✓ Clean' : '⚠️ Issues Found'}</p>
                <p className="text-sm text-gray-700 whitespace-pre-wrap">{result.perplexity}</p>
              </div>

              <div className={`rounded-xl border p-4 ${result.geminiUnavailable ? 'border-gray-200 bg-gray-50' : result.geminiClean ? 'border-[#e8d79f] bg-[#fbf5e3]' : 'border-[#e8d79f] bg-[#fbf5e3]'}`}>
                <p className="text-sm font-bold mb-2">Claude Opus (Advisory) — {result.geminiUnavailable ? 'Unavailable' : result.geminiClean ? '✓ Clean' : 'Notes'}</p>
                <p className="text-sm text-gray-700 whitespace-pre-wrap">{result.gemini}</p>
              </div>

              {!result.perplexityClean && (
                <button onClick={() => applyFixes()} className="w-full bg-[#2a1f17] text-white py-3 rounded-xl text-sm font-bold hover:bg-[#5a4a3a] transition-colors">
                  Apply Fixes — Claude Will Rewrite Flagged Facts Only
                </button>
              )}

              {result.perplexityClean && !result.geminiClean && !result.geminiUnavailable && (
                <div className="border border-gray-200 rounded-xl p-4 space-y-2">
                  <p className="text-xs text-gray-500 font-medium">Perplexity already verified this lesson. Applying Opus suggestions is optional — it will un-verify and require a re-check.</p>
                  <button onClick={() => applyFixes(result.gemini)} className="w-full bg-gray-100 text-gray-700 border border-gray-300 py-2.5 rounded-xl text-sm font-medium hover:bg-gray-200 transition-colors">
                    Optionally Apply Opus Suggestions
                  </button>
                </div>
              )}

              {error && <p className="text-sm text-red-600">{error}</p>}

              <button onClick={close} className="w-full bg-gray-100 text-gray-700 border-2 border-[#a08060] py-2.5 rounded-xl text-sm font-medium hover:bg-gray-200 transition-colors">
                Close
              </button>
            </>
          )}

          {/* Changes preview */}
          {stage === 'preview' && (
            <>
              <div className="bg-[#fbf5e3] border border-[#e8d79f] rounded-xl p-4">
                <p className="text-sm text-[#5a4a3a] font-semibold">Review each change below. Nothing is saved until you click Confirm.</p>
              </div>

              {changes.length === 0 && (
                <p className="text-sm text-gray-500 text-center py-4">No specific text changes were generated. You may close and edit the lesson manually.</p>
              )}

              {changes.map(c => (
                <div key={c.hunkNumber} className="border border-gray-200 rounded-xl overflow-hidden">
                  <div className="bg-gray-50 px-4 py-2 border-b border-gray-200">
                    <p className="text-xs font-bold text-gray-600 uppercase tracking-wide">Section {c.hunkNumber}</p>
                  </div>
                  <div className="p-4 space-y-3">
                    <div>
                      <p className="text-xs font-semibold text-red-600 mb-1">Original:</p>
                      <p className="text-sm text-gray-600 bg-red-50 rounded-lg p-3 leading-relaxed">{c.originalText}</p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-green-600 mb-1">Corrected:</p>
                      <p className="text-sm text-gray-800 bg-green-50 rounded-lg p-3 leading-relaxed">{c.correctedText}</p>
                    </div>
                    {c.correctedQuestions.length > 0 && c.correctedQuestions.map(q => (
                      <div key={q.index}>
                        {q.question && (
                          <>
                            <p className="text-xs font-semibold text-green-600 mb-1">Question {q.index + 1} text corrected:</p>
                            <p className="text-sm text-gray-800 bg-[#fbf5e3] rounded-lg p-3">{q.question}</p>
                          </>
                        )}
                        {q.answer && (
                          <>
                            <p className="text-xs font-semibold text-green-600 mb-1">Question {q.index + 1} answer corrected:</p>
                            <p className="text-sm text-gray-800 bg-[#fbf5e3] rounded-lg p-3">{q.answer}</p>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              {citationChanges.length > 0 && (
                <div className="border border-gray-200 rounded-xl overflow-hidden">
                  <div className="bg-gray-50 px-4 py-2 border-b border-gray-200">
                    <p className="text-xs font-bold text-gray-600 uppercase tracking-wide">Citations</p>
                  </div>
                  <div className="p-4 space-y-4">
                    {citationChanges.map(cc => (
                      <div key={cc.index}>
                        <p className="text-xs font-semibold text-red-600 mb-1">Citation {cc.index + 1} — Original:</p>
                        <p className="text-sm text-gray-600 bg-red-50 rounded-lg p-3 leading-relaxed">{cc.originalCitation}</p>
                        <p className="text-xs font-semibold text-green-600 mt-2 mb-1">Corrected:</p>
                        <p className="text-sm text-gray-800 bg-[#fbf5e3] rounded-lg p-3 leading-relaxed">{cc.citation}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {error && <p className="text-sm text-red-600">{error}</p>}

              {(changes.length > 0 || citationChanges.length > 0) && (
                <button onClick={confirmFixes} className="w-full bg-[#2a1f17] text-white py-3 rounded-xl text-sm font-bold hover:bg-[#5a4a3a] transition-colors">
                  ✓ Confirm & Save — Fact Check Will Re-run Automatically
                </button>
              )}
              <button onClick={close} className="w-full bg-gray-100 text-gray-700 border-2 border-[#a08060] py-2.5 rounded-xl text-sm font-medium hover:bg-gray-200 transition-colors">
                Cancel
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  )

  const autoBanner = autoStage && typeof document !== 'undefined' && createPortal(
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-full max-w-xl px-4">
      <div className={`rounded-xl shadow-xl px-5 py-4 text-sm font-medium flex items-center gap-3 ${
        autoStage === 'error' ? 'bg-red-600 text-white' :
        autoStage === 'done' ? 'bg-gray-900 text-white' :
        'bg-[#2a1f17] text-white'
      }`}>
        <span className="flex-1">
          {autoStage === 'checking' && '⏳ Running fact check with Perplexity and Claude Opus…'}
          {(autoStage === 'done' || autoStage === 'error') && autoSummary}
        </span>
        {(autoStage === 'done' || autoStage === 'error') && (
          <button onClick={() => setAutoStage(null)} className="shrink-0 opacity-70 hover:opacity-100 text-lg leading-none">✕</button>
        )}
      </div>
    </div>,
    document.body
  )

  return (
    <>
      <button
        onClick={runCheck}
        disabled={stage === 'checking' || (!!autoStage && autoStage !== 'done' && autoStage !== 'error')}
        className="bg-[#2a1f17] text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-[#5a4a3a] transition-colors disabled:opacity-60"
      >
        {stage === 'checking' ? '⏳ Checking…' : '🔍 Fact Check'}
      </button>
      {modal}
      {autoBanner}
    </>
  )
}
