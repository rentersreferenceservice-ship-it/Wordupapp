import Anthropic from '@anthropic-ai/sdk'
import { getSupabase } from './supabase'
import { isMeaningful } from './enforceKeywords'
import type { Hunk, Question } from './types'

// One-time catch-up (Dec 23, 2026): older questions whose answer is only a little
// everyday word (OUT, GO, HOW, OTHER...) get rewritten so the answer is a
// meaningful word of the lesson. Claude may keep an answer that is really fine
// (vitamin D, the X on a treasure map). Only those questions change — the
// passage, the question type and every other question stay the same.

const BATCH = 10
const TRIED = 'admin/question-fix-tried-v1.json'

// Counting/order words are fine answers ("insects have SIX legs").
const OK_ANSWERS = new Set('one two three four five six seven eight nine ten first last next same kind part'.split(' ').map(w => w.toUpperCase()))

export function weakAnswer(q: Question): boolean {
  const a = String(q.answer ?? '').trim()
  if (!a || q.type === 'MATH' || q.type === 'OPEN' || /[0-9]/.test(a)) return false
  const options = a.split(/\s*\/\s*|\s*,\s*|\s+or\s+/i).filter(Boolean)
  return options.length > 0 && options.every(o => o.split(/\s+/).every(w => {
    const c = w.replace(/[^A-Za-z]/g, '')
    return c.length < 2 || (!isMeaningful(c) && !OK_ANSWERS.has(c.toUpperCase()))
  }))
}

type Fix = { keep?: boolean; question?: string; answer?: string }

export async function fixLessonQuestions(hunks: Hunk[], client: Anthropic, ageGroup?: string): Promise<Hunk[]> {
  const weak: { h: number; q: number }[] = []
  hunks.forEach((h, hi) => (h.questions ?? []).forEach((q, qi) => { if (weakAnswer(q)) weak.push({ h: hi, q: qi }) }))
  if (!weak.length) return hunks

  const message = await client.messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 2000,
    messages: [{
      role: 'user',
      content: `These letterboard lesson questions${ageGroup ? ` (for ages ${ageGroup})` : ''} have answers that are little everyday words (like OUT, GO, HOW, OTHER). A speller spells the answer on a letterboard, so the answer should be a MEANINGFUL word of the lesson — a noun, name or key topic word from the passage.

For each question, either:
- rewrite it so its answer is a meaningful word or short phrase found in the passage (same question type, clear and simple, no yes/no), or
- keep it, ONLY if the short answer is truly the point (a letter name like vitamin D or the X on a map, a famous name like "Deaf President Now").

${weak.map(w => `[${w.h}-${w.q}] type ${hunks[w.h].questions[w.q].type}
Passage: ${hunks[w.h].text}
Question: ${hunks[w.h].questions[w.q].question}
Answer: ${hunks[w.h].questions[w.q].answer}`).join('\n\n')}

Reply with ONLY JSON like {"0-2":{"question":"...","answer":"..."},"3-1":{"keep":true}}. Answers in CAPITAL letters.`,
    }],
  })
  const text = message.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map(b => b.text).join('')
  const fixes = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as Record<string, Fix>

  const out = hunks.map(h => ({ ...h, questions: [...(h.questions ?? [])] }))
  for (const w of weak) {
    const f = fixes[`${w.h}-${w.q}`]
    if (!f || f.keep || !f.question?.trim() || !f.answer?.trim()) continue
    const old = out[w.h].questions[w.q]
    const next: Question = { ...old, question: f.question.trim(), answer: f.answer.trim().toUpperCase() }
    if (weakAnswer(next) || /^(YES|NO|TRUE|FALSE)$/.test(next.answer)) continue
    out[w.h].questions[w.q] = next
  }
  return out
}

export async function fixOldQuestions(): Promise<{ fixed: number; remaining: number }> {
  const s = getSupabase()
  const store = s.storage.from('book-images')
  let tried: string[] = []
  try { const { data } = await store.download(TRIED); if (data) tried = JSON.parse(await data.text()) } catch {}
  const triedSet = new Set(tried)

  const all: { id: string; age_group?: string; hunks: Hunk[] }[] = []
  for (let from = 0; ; from += 500) {
    const { data } = await s.from('lessons').select('id, age_group, hunks').range(from, from + 499)
    if (!data?.length) break
    all.push(...(data as typeof all))
    if (data.length < 500) break
  }
  const todo = all.filter(l => !triedSet.has(l.id) && (l.hunks ?? []).some(h => (h.questions ?? []).some(weakAnswer)))
  const client = new Anthropic()
  let fixed = 0
  for (const l of todo.slice(0, BATCH)) {
    const next = await fixLessonQuestions(l.hunks, client, l.age_group).catch(() => null)
    if (next && JSON.stringify(next) !== JSON.stringify(l.hunks)) {
      const { error } = await s.from('lessons').update({ hunks: next }).eq('id', l.id)
      if (!error) fixed++
    }
    tried.push(l.id)
  }
  await store.upload(TRIED, new Blob([JSON.stringify(tried)], { type: 'application/json' }), { upsert: true, contentType: 'application/json' }).catch(() => {})
  return { fixed, remaining: Math.max(0, todo.length - BATCH) }
}
