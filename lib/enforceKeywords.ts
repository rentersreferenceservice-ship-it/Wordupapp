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

/** Spelling-word length (letters) for an age group, set by Word Up:
 *  ages 6–8: 4–5 letters, ages 9–11: 5–6 letters, 12 and up: no limit. */
export function keywordLengthRange(ageGroup?: string): { min: number; max: number } {
  const a = (ageGroup ?? '').toLowerCase()
  if (/young children|6.8/.test(a)) return { min: 4, max: 5 }
  if (/tween|teen|adult|12.14|15.17|18/.test(a)) return { min: 3, max: 99 }
  if (/children|9.11/.test(a)) return { min: 5, max: 6 }
  return { min: 3, max: 99 }
}
// Little everyday words are never spelling words: spelling words are nouns,
// names and key words of the lesson.
export const COMMON_WORDS = new Set('the and for but nor yet are was were been being has have had having does did done doing his her hers him she they them their theirs there here this that these those then than thus with from into onto upon over under about above below after before again also each every some many much more most just like will would could should shall might must can cannot what when where which while who whom whose why how your yours ours our its you we very really only even still such same other another both either neither all any few own make made makes said says say get got gets go goes went come came take took give gave one two three four five six seven eight nine ten first last next way ways thing things lot lots kind sort part yes not now too off out down'.split(' ').map(w => w.toUpperCase()))
export const isMeaningful = (word: string) => !COMMON_WORDS.has(word.toUpperCase())

const fits = (word: string, r: { min: number; max: number }) => {
  const n = word.replace(/[^A-Za-z]/g, '').length
  return n >= r.min && n <= r.max
}

/** Plain-language spelling guidance for the top-up step. */
function ageSpellingHint(ageGroup?: string): string {
  const r = keywordLengthRange(ageGroup)
  if (r.max >= 99) return ''
  const eg = r.max <= 5 ? 'FROG, JUMP, POND, GREEN' : 'PLANET, FOREST, BRIDGE, SHADOW'
  return ` The readers are ${ageGroup}: pick ONLY common words this age can spell, ${r.min} to ${r.max} letters long (like ${eg}). Never longer or shorter words, and nothing tricky.`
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
  const range = keywordLengthRange(ageGroup)

  // 0. Wrong length for the age group, or a little everyday word: the word
  //    stays in the text, just not as a spelling word.
  {
    for (const h of out) {
      for (const kw of keywordsIn(h.text)) {
        if (fits(kw, range) && isMeaningful(kw)) continue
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
Rules:${ageSpellingHint(ageGroup)} Each pick is ONE whole word exactly as it appears in the passage (no phrases, hyphenated words, abbreviations, numbers or possessives); a meaningful word of this lesson — a noun, name or key topic word (never a little everyday word like his, hers, they, this, with, very); 3+ letters; and NOT any of these words already used in the lesson: ${all.join(', ') || '(none)'}. Never pick the same word for two passages.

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
        if (!/^[A-Za-z']{3,}$/.test(word) || !fits(word, range) || !isMeaningful(word) || used.has(word.toUpperCase())) continue
        const next = replaceFirstOutsideParens(out[x.i].text, word, w => w.toUpperCase())
        if (next !== out[x.i].text) { out[x.i].text = next; used.add(word.toUpperCase()); have++ }
      }
    }
  } catch (e) {
    console.error('enforceKeywords: could not add spelling words:', e)
  }
  return out
}
