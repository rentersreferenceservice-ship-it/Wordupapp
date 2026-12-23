import Anthropic from '@anthropic-ai/sdk'
import { getSupabase } from './supabase'
import { keywordsIn } from './keywords'
import { enforceKeywords, keywordLengthRange, isMeaningful } from './enforceKeywords'

// One-time catch-up for lessons made before the spelling-word rules: each run
// brings up to BATCH lessons to 5–7 spelling words per hunk with no repeats
// (capitalization only — the wording never changes). Lessons already tried
// are remembered (book-images/admin/keyword-fix-tried.json) so a lesson
// whose hunks have too few good words isn't retried forever.

const BATCH = 25
// v2 (Dec 23, 2026): also fixes spelling words that are the wrong length for the
// age group or are little everyday words — so every lesson gets one more pass.
const TRIED = 'admin/keyword-fix-tried-v2.json'

function needsFix(hunks: { text: string }[], ageGroup?: string): boolean {
  const seen = new Set<string>()
  const r = keywordLengthRange(ageGroup)
  for (const h of hunks) {
    const k = keywordsIn(h.text)
    for (const w of k) {
      const n = w.replace(/[^A-Z]/g, '').length
      if (n < r.min || n > r.max || !isMeaningful(w)) return true
    }
    if (k.length < 5) return true
    for (const w of k) { if (seen.has(w)) return true; seen.add(w) }
  }
  return false
}

export async function fixOldKeywords(): Promise<{ fixed: number; remaining: number }> {
  const s = getSupabase()
  const store = s.storage.from('book-images')
  let tried: string[] = []
  try { const { data } = await store.download(TRIED); if (data) tried = JSON.parse(await data.text()) } catch {}
  const triedSet = new Set(tried)

  const all: { id: string; age_group?: string; hunks: { text: string }[] }[] = []
  for (let from = 0; ; from += 500) {
    const { data } = await s.from('lessons').select('id, age_group, hunks').range(from, from + 499)
    if (!data?.length) break
    all.push(...(data as typeof all))
    if (data.length < 500) break
  }
  const todo = all.filter(l => !triedSet.has(l.id) && needsFix(l.hunks ?? [], l.age_group))
  const client = new Anthropic()
  let fixed = 0
  for (const l of todo.slice(0, BATCH)) {
    const next = await enforceKeywords(l.hunks as never, client, l.age_group).catch(() => null)
    if (next && JSON.stringify(next) !== JSON.stringify(l.hunks)) {
      const { error } = await s.from('lessons').update({ hunks: next }).eq('id', l.id)
      if (!error) fixed++
    }
    tried.push(l.id)
  }
  await store.upload(TRIED, new Blob([JSON.stringify(tried)], { type: 'application/json' }), { upsert: true, contentType: 'application/json' }).catch(() => {})
  return { fixed, remaining: Math.max(0, todo.length - BATCH) }
}
