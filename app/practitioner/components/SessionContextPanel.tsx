'use client'

import { useEffect, useRef, useState } from 'react'
import { AFTER_OPTIONS, CONTEXT_FACTORS, RATINGS, contextSummary, type SessionContext } from '@/lib/sessionContext'

// Keeps a session's readiness & context in one place and saves it (shortly
// after each change) to the session. Used by the live session screen and the
// transcript edit page.
export function useSessionContext(sessionId: string, initial: SessionContext | null | undefined) {
  const [ctx, setCtx] = useState<SessionContext>(initial ?? {})
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    const t = setTimeout(() => {
      fetch(`/api/practitioner/sessions/${sessionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_context: ctx }),
        keepalive: true,
      }).catch(() => {})
    }, 700)
    return () => clearTimeout(t)
  }, [ctx, sessionId])
  return [ctx, setCtx] as const
}

const toggle = (list: string[] | undefined, v: string) => (list ?? []).includes(v) ? (list ?? []).filter(x => x !== v) : [...(list ?? []), v]

/** "Relevant circumstances today" chips + the three quick ratings. */
export function ReadinessPanel({ ctx, setCtx, onCopyToNotes }: {
  ctx: SessionContext
  setCtx: React.Dispatch<React.SetStateAction<SessionContext>>
  onCopyToNotes?: (line: string) => void
}) {
  const [copied, setCopied] = useState(false)
  const summary = contextSummary(ctx)
  // Open to start; once filled in it can fold up to one line so it doesn't
  // push the lesson down on every page.
  const [open, setOpen] = useState(!summary)
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="w-full text-left">
        <p className="text-xs font-semibold text-[#5a4a3a]">Readiness &amp; context <span className="font-normal text-[#8a7060] underline">edit</span></p>
        <p className="text-sm text-gray-700 mt-0.5">{summary || 'Nothing checked — tap to fill in.'}</p>
      </button>
    )
  }
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-[#5a4a3a]">Readiness &amp; context</p>
        <button type="button" onClick={() => setOpen(false)} className="text-xs font-semibold text-[#5a4a3a] border border-[#e8d79f] px-2 py-0.5 rounded-lg hover:bg-[#f0ede8]">Done ▴</button>
      </div>
      <div>
        <p className="text-xs text-gray-400 mb-1.5">Relevant circumstances today</p>
        <div className="flex flex-wrap gap-1.5">
          {CONTEXT_FACTORS.map(f => {
            const on = (ctx.factors ?? []).includes(f)
            return (
              <button key={f} type="button" onClick={() => setCtx(c => ({ ...c, factors: toggle(c.factors, f) }))}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border-2 transition-colors ${on ? 'bg-[#2a1f17] text-white border-[#a08060]' : 'bg-white text-gray-600 border-gray-200 hover:border-[#C9A435]'}`}>
                {f}
              </button>
            )
          })}
        </div>
        {(ctx.factors ?? []).includes('Other') && (
          <input type="text" value={ctx.other ?? ''} onChange={e => setCtx(c => ({ ...c, other: e.target.value }))}
            placeholder="Other — a few words" className="mt-2 w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435]" />
        )}
      </div>

      <div className="space-y-1.5">
        <p className="text-xs text-gray-400">Quick rating <span className="text-gray-300">(optional)</span></p>
        {RATINGS.map(r => (
          <div key={r.key} className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-gray-600 w-44">{r.label}</span>
            {r.options.map(o => {
              const on = ctx.ratings?.[r.key] === o
              return (
                <button key={o} type="button"
                  onClick={() => setCtx(c => ({ ...c, ratings: { ...c.ratings, [r.key]: on ? undefined : o } }))}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border-2 transition-colors ${on ? 'bg-[#2a1f17] text-white border-[#a08060]' : 'bg-white text-gray-600 border-gray-200 hover:border-[#C9A435]'}`}>
                  {o}
                </button>
              )
            })}
          </div>
        ))}
      </div>

      {onCopyToNotes && (
        <button type="button" disabled={!summary}
          onClick={() => { onCopyToNotes(summary); setCopied(true); setTimeout(() => setCopied(false), 1500) }}
          className="text-xs font-semibold text-[#5a4a3a] border-2 border-[#e8d79f] px-3 py-1.5 rounded-lg hover:bg-[#f0ede8] disabled:opacity-40">
          {copied ? '✓ Added to notes' : '📋 Copy into Session Notes'}
        </button>
      )}
    </div>
  )
}

/** How they left — next to Departed: Regulated / Dysregulated. */
export function AfterChips({ ctx, setCtx }: { ctx: SessionContext; setCtx: React.Dispatch<React.SetStateAction<SessionContext>> }) {
  return (
    <div className="flex flex-wrap gap-1.5 mt-2">
      {AFTER_OPTIONS.map(a => {
        const on = (ctx.after ?? []).includes(a)
        return (
          <button key={a} type="button" onClick={() => setCtx(c => ({ ...c, after: toggle(c.after, a) }))}
            className={`px-2.5 py-1 rounded-full text-xs font-medium border-2 transition-colors ${on ? 'bg-[#2a1f17] text-white border-[#a08060]' : 'bg-white text-gray-600 border-gray-200 hover:border-[#C9A435]'}`}>
            {a}
          </button>
        )
      })}
    </div>
  )
}
