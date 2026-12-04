import Anthropic from '@anthropic-ai/sdk'
import type { BrainBreak, EyeHandGame, Lesson, PuzzleScene } from './types'

// Two sensory breaks per lesson, after pages 3 and 6. Hangman and word
// search use the lesson's own spelling words (no AI needed); picture match
// and tic-tac-toe get topic emoji from one low-cost model call.

const BREAK_AFTER = [3, 6]

function keywordsOf(lesson: Lesson): string[] {
  const words: string[] = []
  for (const h of lesson.hunks) {
    // Skip pronunciation guides in parentheses, e.g. "KHUFU (KOO-foo)".
    const text = h.text.replace(/\([^)]*\)/g, ' ')
    for (const m of text.match(/\b[A-Z][A-Z'-]{2,}\b/g) ?? []) {
      const w = m.replace(/[^A-Z]/g, '')
      if (w.length >= 3 && !words.includes(w)) words.push(w)
    }
  }
  return words
}

function isYoung(ageGroup: string): boolean {
  return /young children|6.8/i.test(ageGroup)
}

// Word Guess words stay short so the game is about guessing letters, not
// puzzling over a long, hard word.
function guessMaxLength(ageGroup: string): number {
  return [5, 6, 7, 8][ageLevel(ageGroup)]
}

function maxWordLength(ageGroup: string): number {
  if (isYoung(ageGroup)) return 5
  if (/children|9.11/i.test(ageGroup)) return 7
  if (/tween|12.14/i.test(ageGroup)) return 9
  return 12
}

// Same as simpleScene in app/components/EyeHandGames.tsx (kept here so the
// server-side generator doesn't import a client component).
const PUZZLE_STRIPES = [['#fde68a', '#fca5a5', '#93c5fd'], ['#bbf7d0', '#fde68a', '#f9a8d4'], ['#c7d2fe', '#a7f3d0', '#fed7aa']]
function simpleScene(emoji: string, i: number): PuzzleScene {
  const [a, b, c] = PUZZLE_STRIPES[i % PUZZLE_STRIPES.length]
  return { bg: `linear-gradient(${a} 0 33.4%, ${b} 33.4% 66.7%, ${c} 66.7% 100%)`, items: [{ e: emoji, x: 50, y: 52, s: 86 }] }
}

// 0 = ages 6–8, 1 = 9–11, 2 = 12–14, 3 = teens & adults.
function ageLevel(ageGroup: string): 0 | 1 | 2 | 3 {
  if (isYoung(ageGroup)) return 0
  if (/children|9.11/i.test(ageGroup)) return 1
  if (/tween|12.14/i.test(ageGroup)) return 2
  return 3
}

// Ocular motor games (from the Ocular Motor Games library) with settings for
// the lesson's age group: easy and playful for little ones, plain shapes and
// harder settings for teens and adults.
function ocularMotorOptions(ageGroup: string): EyeHandGame[] {
  const lv = ageLevel(ageGroup)
  const style = lv === 3 ? 'grownup' : 'playful'
  const pick = <T,>(values: [T, T, T, T]) => values[lv]
  return [
    { type: 'bubbles', count: pick([8, 10, 12, 15]), size: pick(['large', 'large', 'medium', 'medium']), style },
    { type: 'maze', cells: pick([4, 5, 6, 8]), mode: 'slide', style },
    { type: 'cardmatch', pairs: pick([2, 4, 6, 8]), style },
    { type: 'oddone', grid: pick([3, 4, 5, 6]), rounds: pick([3, 4, 5, 6]), style },
    { type: 'leftright', count: pick([8, 10, 12, 15]), size: pick(['large', 'large', 'medium', 'medium']), style },
    { type: 'dots', count: pick([6, 8, 10, 12]), size: pick(['large', 'large', 'medium', 'medium']), mode: lv === 3 ? 'alternating' : 'numbers' },
    { type: 'cups', cups: 3, swaps: pick([3, 4, 6, 8]), speed: pick(['slow', 'slow', 'medium', 'medium']), rounds: 3, style },
    { type: 'findall', grid: pick([4, 5, 6, 8]), targets: pick([3, 4, 6, 8]), style },
    { type: 'pattern', grid: pick([3, 3, 4, 4]), squares: pick([2, 3, 4, 5]), rounds: 3 },
    { type: 'spotdiff', grid: pick([3, 3, 4, 5]), rounds: 3, style },
  ]
}

async function topicEmoji(lesson: Lesson, guessWords: string[] = []): Promise<{ pairs: { a: string; aLabel: string; b: string; bLabel: string }[]; x: string; o: string; clues: (string | undefined)[]; puzzle?: string[] } | null> {
  try {
    const client = new Anthropic()
    const message = await client.messages.create({
      model: 'claude-haiku-5-5',
      max_tokens: 4000,
      messages: [{
        role: 'user',
        content: `A lesson titled "${lesson.title}" for ${lesson.ageGroup}. Create content for four quick games.

1. A picture-matching game: ${isYoung(lesson.ageGroup) ? 4 : 5} pairs of things that go together and relate to the topic (like a fire truck 🚒 and a firefighter helmet ⛑️). Each side is ONE emoji plus a 1–3 word label. Use common emoji that display on phones and tablets.
2. Two different topic emoji to use instead of X and O in tic-tac-toe.
3. A picture puzzle: 3 different single emoji of one clear, recognizable object each, closely tied to the lesson topic (e.g. for fire safety: "🚒","🧯","👩‍🚒"). Each will be shown very large.
4. A word-guessing game for these words, in order: ${guessWords.map(w => `"${w}"`).join(', ') || '(none)'}. For EACH word write ONE short, simple clue (under 12 words) in plain everyday language a ${lesson.ageGroup} student will understand easily — no hard vocabulary, no riddles. Never use the word itself or a form of it in its clue.

Reply with ONLY JSON in this shape:
{"pairs":[{"a":"🚒","aLabel":"Fire truck","b":"⛑️","bLabel":"Helmet"}],"x":"🦖","o":"🌋","clues":["Lizards lie on this to get warm."],"puzzle":["🦎","🌵","☀️"]}`,
      }],
    })
    const text = message.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map(b => b.text).join('')
    const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
    if (!Array.isArray(json.pairs) || json.pairs.length < 3 || !json.x || !json.o) return null
    const rawClues: unknown[] = Array.isArray(json.clues) ? json.clues : [json.clue]
    const clues = guessWords.map((w, i) => { const c = rawClues[i]; return typeof c === 'string' && c.trim() && !c.toUpperCase().includes(w) ? c.trim() : undefined })
    const puzzle = Array.isArray(json.puzzle) ? json.puzzle.filter((e: unknown) => typeof e === 'string' && e.trim()).slice(0, 3) : undefined
    return { pairs: json.pairs.slice(0, 6), x: String(json.x), o: String(json.o), clues, puzzle }
  } catch {
    return null
  }
}

// A real clue for Word Guess. Prefer the AI clue; otherwise use the lesson
// sentence the word appears in, with the word blanked out.
function wordClue(lesson: Lesson, word: string, aiClue?: string): string {
  const letters = `(${word.length} letters)`
  if (aiClue) return `${aiClue} ${letters}`
  for (const h of lesson.hunks) {
    for (const sentence of h.text.split(/(?<=[.!?])\s+/)) {
      if (new RegExp(`\\b${word}\\b`, 'i').test(sentence)) {
        const blank = sentence.replace(/\([^)]*\)/g, '').replace(new RegExp(`\\b${word}\\b`, 'gi'), '_'.repeat(word.length))
        if (blank.length <= 140) return `${blank.trim()} ${letters}`
      }
    }
  }
  return `A word from this lesson ${letters}`
}

export async function addBrainBreaks(lesson: Lesson): Promise<Lesson> {
  const maxLen = maxWordLength(lesson.ageGroup)
  const words = keywordsOf(lesson).filter(w => w.length <= maxLen)
  // Word Guess: two short, simple words from the lesson — Level 1 the
  // shorter one, Level 2 a little longer. Random so lessons vary.
  const guessPool = words.filter(w => w.length >= 3 && w.length <= guessMaxLength(lesson.ageGroup))
  const shuffled = [...guessPool].sort(() => Math.random() - 0.5)
  const guessWords = shuffled.slice(0, 2).sort((a, b) => a.length - b.length)
  const hangmanWord = guessWords[0]
  const emoji = await topicEmoji(lesson, guessWords)

  const options: BrainBreak[] = []
  if (hangmanWord) {
    const more = guessWords.slice(1).map((w, i) => ({ word: w, hint: wordClue(lesson, w, emoji?.clues[i + 1]) }))
    options.push({ type: 'hangman', word: hangmanWord, hint: wordClue(lesson, hangmanWord, emoji?.clues[0]), ...(more.length ? { more } : {}) })
  }
  if (emoji) options.push({ type: 'match', pairs: emoji.pairs })
  // 3-letter words only for little ones; for older spellers they're mostly abbreviations.
  const searchWords = words.filter(w => !guessWords.includes(w) && (isYoung(lesson.ageGroup) || w.length >= 4)).slice(0, isYoung(lesson.ageGroup) ? 4 : 6)
  if (searchWords.length >= 3) {
    options.push({ type: 'wordsearch', words: searchWords, size: isYoung(lesson.ageGroup) ? 7 : Math.min(12, Math.max(9, ...searchWords.map(w => w.length + 1))) })
  }
  options.push({ type: 'tictactoe', x: emoji?.x ?? '❌', o: emoji?.o ?? '⭕' })

  // Pick 2, varying from lesson to lesson:
  // after page 3 — a word game with the lesson's words (Word Guess or Word Search)
  // after page 6 — about half the time an ocular motor game sized for the age
  //   group, otherwise Picture Match (most often) or Tic-Tac-Toe.
  const pickOne = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)]
  const wordGames = options.filter(o => o.type === 'hangman' || o.type === 'wordsearch')
  const match = options.find(o => o.type === 'match')
  const ttt = options.find(o => o.type === 'tictactoe')
  const wordGame = wordGames.length ? pickOne(wordGames) : undefined
  // Picture Puzzle: three big, simple pictures tied to the lesson (one per
  // level, with a faint outline to follow), 4 pieces up to 9 — never 16.
  const lv = ageLevel(lesson.ageGroup)
  const puzzleEmoji = emoji?.puzzle?.length === 3 ? emoji.puzzle : emoji?.pairs.slice(0, 3).map(p => p.a)
  const grids = [[2, 2, 3], [2, 3, 3], [2, 3, 3], [3, 3, 3]][lv]
  const puzzle: BrainBreak | undefined = puzzleEmoji?.length === 3
    ? { type: 'puzzle', ghost: true, levels: puzzleEmoji.map((e, i) => ({ grid: grids[i], scene: simpleScene(e, i) })) }
    : undefined
  const roll = Math.random()
  const playGame = roll < 0.4
    ? pickOne(ocularMotorOptions(lesson.ageGroup))
    : roll < 0.6 && puzzle ? puzzle
      : match && (!ttt || Math.random() < 0.7) ? match : ttt
  const picks = [wordGame, playGame].filter((o): o is BrainBreak => !!o)

  return {
    ...lesson,
    hunks: lesson.hunks.map(h => {
      const idx = BREAK_AFTER.indexOf(h.number)
      return idx >= 0 && picks[idx] ? { ...h, brainBreak: picks[idx] } : h
    }),
  }
}

// For lessons whose Word Guess was made before clues existed.
export async function wordGuessClue(lesson: Lesson, word: string): Promise<string> {
  const emoji = await topicEmoji(lesson, [word])
  return wordClue(lesson, word, emoji?.clues[0])
}
