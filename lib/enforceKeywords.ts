import Anthropic from '@anthropic-ai/sdk'
import type { Lesson } from './types'

// Spelling words (KEYWORDS) are the ALL-CAPS words in each hunk. The writer
// is told 5–7 per hunk and never the same word twice in a lesson, but it
// doesn't always comply — so after writing, this check fixes it by changing
// only which words are capitalized (the wording never changes):
// - a hunk with fewer than 5 gets more good words from its own text capitalized
// - a keyword already used in an earlier hunk goes back to normal letters
//   (unless one of this hunk's questions needs it as an answer)

const MIN = 5, MAX = 7

/** Longest spelling word for an age group (letters). Matches the writer's rules. */
export function maxKeywordLength(ageGroup?: string): number {
  const a = (ageGroup ?? '').toLowerCase()
  if (/young children|6.8/.test(a)) return 5
  if (/tween|12.14/.test(a)) return 9
  if (/teen|15.17/.test(a)) return 12
  if (/children|9.11/.test(a)) return 7
  return 99
}

/** Plain-language spelling guidance for the top-up step. */
function ageSpellingHint(ageGroup?: string): string {
  const max = maxKeywordLength(ageGroup)
  if (max >= 99) return ''
  if (max <= 5) return ` The readers are ${ageGroup}: pick ONLY short, common words a first or second grader can spell (3 to ${max} letters, simple sounds, like FROG, JUMP, POND, GREEN). Never long or tricky words.`
  return ` The readers are ${ageGroup}: pick only words of ${max} letters or fewer that this age can spell.`
}

import { keywordsIn } from './keywords'
export { keywordsIn }

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Replaces the first whole-word occurrence outside parentheses. */
function replaceFirstOutsideParens(text: string, word: string, to: (w: string, atStart: boolean) => string): string {
  const re = new RegExp(`\\b${esc(word)}\\b`, 'gi')
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    const before = text.slice(0, m.index)
    if ((before.match(/\(/g) ?? []).length > (before.match(/\)/g) ?? []).length) continue // inside ( )
    const atStart = /(^|[.!?]\s+)$/.test(before)
    return text.slice(0, m.index) + to(m[0], atStart) + text.slice(m.index + m[0].length)
  }
  return text
}

export async function enforceKeywords(hunks: Lesson['hunks'], client: Anthropic, ageGroup?: string): Promise<Lesson['hunks']> {
  const out = hunks.map(h => ({ ...h }))
  const used = new Set<string>()
  const maxLen = maxKeywordLength(ageGroup)

  // 0. Too long for the age group: the word stays in the text, just not as a spelling word.
  if (maxLen < 99) {
    for (const h of out) {
      for (const kw of keywordsIn(h.text)) {
        if (kw.replace(/[^A-Z]/g, '').length <= maxLen) continue
        h.text = h.text.replace(new RegExp(`\\b${esc(kw)}\\b(?![^(]*\\))`, 'g'), (w, offset: number, all: string) => {
          const lower = w.toLowerCase()
          return /(^|[.!?]\s+)$/.test(all.slice(0, offset)) ? lower[0].toUpperCase() + lower.slice(1) : lower
        })
      }
    }
  }

  // 1. No repeats: a keyword already used earlier goes back to normal letters in later hunks.
  for (const h of out) {
    const answers = (h.questions ?? []).map(q => (q.answer ?? '').toUpperCase()).join(' / ')
    for (const kw of keywordsIn(h.text)) {
      if (used.has(kw) && !new RegExp(`\\b${esc(kw)}\\b`).test(answers)) {
        h.text = h.text.replace(new RegExp(`\\b${esc(kw)}\\b(?![^(]*\\))`, 'g'), (w, offset: number, all: string) => {
          const before = all.slice(0, offset)
          const lower = w.toLowerCase()
          return /(^|[.!?]\s+)$/.test(before) ? lower[0].toUpperCase() + lower.slice(1) : lower
        })
      } else used.add(kw)
    }
  }

  // 2. Too few: ask for good words already in the hunk to capitalize.
  const short = out.map((h, i) => ({ i, have: keywordsIn(h.text) })).filter(x => x.have.length < MIN)
  if (!short.length) return out
  try {
    const all = [...used]
    const message = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 2000,
      messages: [{
        role: 'user',
        content: `These letterboard lesson passages need more spelling words. For each one, pick words that ALREADY APPEAR in that passage to become spelling words, so the passage has ${MIN} to ${MAX} in total.
Rules:${ageSpellingHint(ageGroup)} Each pick is ONE whole word exactly as it appears in the passage (no phrases, hyphenated words, abbreviations, numbers or possessives); a meaningful topic word (nouns, strong verbs, describing words — not "the", "and", "very"); 3+ letters; and NOT any of these words already used in the lesson: ${all.join(', ') || '(none)'}. Never pick the same word for two passages.

${short.map(x => `Passage ${x.i + 1} (already has ${x.have.length}: ${x.have.join(', ') || 'none'}; needs ${MIN - x.have.length} to ${MAX - x.have.length} more):\n${out[x.i].text}`).join('\n\n')}

Reply with ONLY JSON like {"${short[0].i + 1}":["word","word"]}.`,
      }],
    })
    const text = message.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map(b => b.text).join('')
    const picks = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as Record<string, string[]>
    for (const x of short) {
      let have = keywordsIn(out[x.i].text).length
      for (const raw of picks[String(x.i + 1)] ?? []) {
        if (have >= MAX) break
        const word = String(raw).trim()
        if (!/^[A-Za-z']{3,}$/.test(word) || word.length > maxLen || used.has(word.toUpperCase())) continue
        const next = replaceFirstOutsideParens(out[x.i].text, word, w => w.toUpperCase())
        if (next !== out[x.i].text) { out[x.i].text = next; used.add(word.toUpperCase()); have++ }
      }
    }
  } catch (e) {
    console.error('enforceKeywords: could not add spelling words:', e)
  }
  return out
}
