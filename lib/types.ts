export type QuestionType = 'KNOWN' | 'SEMI-OPEN' | 'PRIOR KNOWLEDGE' | 'MATH' | 'VAKT' | 'OPEN'

export interface Question {
  type: QuestionType
  question: string
  answer: string
  youtubeQuery?: string
  youtubeDescription?: string
  youtubeVideoId?: string
  youtubeVideoTitle?: string
  youtubeDuration?: string
}

export interface Hunk {
  number: number
  text: string
  questions: Question[]
  writingPrompt?: string // legacy single-prompt field — kept as a fallback, superseded by writingPrompts
  writingPrompts?: {
    beginner: string
    intermediate: string
    pro: string
  }
  imageUrl?: string
  imageAlt?: string
  /** VAKT sensory-break game shown after this hunk (see lib/brainBreaks.ts). */
  brainBreak?: BrainBreak
  /** Short "Watch & listen" clip for sensory-rich pages (see lib/watchVideos.ts). */
  watchVideo?: { videoId: string; title: string; duration: string; description: string }
  /** On the lesson's last hunk: its finger-painting coloring page (see lib/bookPictures.ts drawColoringPage). */
  coloringPage?: { imageUrl: string }
}

// Short sensory-break games placed between hunks. Built for spellers:
// tap-only (no dragging), big targets, no timers.
export type BrainBreak =
  | { type: 'hangman'; word: string; hint: string; more?: { word: string; hint: string }[] } // more = later levels
  | { type: 'match'; pairs: { a: string; aLabel: string; b: string; bLabel: string }[] }
  | { type: 'wordsearch'; words: string[]; size: number }
  | { type: 'tictactoe'; x: string; o: string }
  // Calm Corner tools (app/components/CalmTools.tsx)
  | { type: 'calm'; tool: 'ineed' | 'breathe' | 'sounds' | 'lava' | 'snow' | 'heavy' | 'lazy8' }
  // Eye-hand (oculomotor) practice — the Ocular Motor Games library
  | EyeHandGame

export type TargetSize = 'small' | 'medium' | 'large'
/** A cartoon puzzle picture: a background plus emoji placed by % position and size. */
export interface PuzzleScene { bg: string; items: { e: string; x: number; y: number; s: number }[] }
export interface PuzzleLevel { grid: number; scene?: PuzzleScene; imageUrl?: string }
/** Playful = emoji/animals; grown-up = plain shapes and letters for teens and adults. */
export type GameStyle = 'playful' | 'grownup'
export type GameSpeed = 'slow' | 'medium' | 'fast'
export type EyeHandGame =
  | { type: 'bubbles'; count: number; size: TargetSize; style?: GameStyle }
  | { type: 'followstar'; count: number; size: TargetSize; speed: GameSpeed }
  | { type: 'maze'; cells: number; mode: 'slide' | 'tap'; style?: GameStyle }
  | { type: 'leftright'; count: number; size: TargetSize; style?: GameStyle }
  | { type: 'dots'; count: number; size: TargetSize; mode: 'numbers' | 'letters' | 'alternating' }
  | { type: 'findletter'; count: number; board: 'three' | 'alphabet' | 'keyboard' }
  | { type: 'cardmatch'; pairs: number; style?: GameStyle }
  | { type: 'numbergrid'; grid: number; mode: 'numbers' | 'letters' }
  | { type: 'oddone'; grid: number; rounds: number; style?: GameStyle }
  | { type: 'cups'; cups: number; swaps: number; speed: GameSpeed; rounds: number; style?: GameStyle }
  | { type: 'findall'; grid: number; targets: number; style?: GameStyle }
  | { type: 'pattern'; grid: number; squares: number; rounds: number }
  | { type: 'spotdiff'; grid: number; rounds: number; style?: GameStyle }
  | { type: 'reachpoke'; layout: 'three' | 'alphabet' | 'keyboard'; count: number }
  // Chase It (motor planning): keep a finger on a crawling bug along a path
  | { type: 'balloons'; count: number; speed: GameSpeed; size: TargetSize; style?: GameStyle }
  | { type: 'fireflies'; spots: number; length: number; glowMs: number; rounds: number }
  | { type: 'lettertrail'; length: number; decoys: number; rounds: number; hide?: boolean }
  | { type: 'trackball'; rounds: number; speed: GameSpeed; size: TargetSize; style?: GameStyle }
  | { type: 'shrink'; count: number; minPx: number; style?: GameStyle }
  | { type: 'copytaps'; pads: number; length: number; rounds: number }
  | { type: 'coloring'; page: string }
  | { type: 'findit'; scene: string; targets: number; clutter: number; size: number }
  // Finger-painting coloring page (one per lesson): tap a color, color with a finger
  | { type: 'paint'; imageUrl: string; title?: string }
  | { type: 'chase'; path: 'straight' | 'wave' | 'zigzag' | 'loop'; speed: GameSpeed; size: TargetSize; trips: number; style?: GameStyle }
  | { type: 'dressup'; scenario: string; distractors: number }
  // Newer games (app/components/NewGames.tsx)
  | { type: 'updown'; count: number; size: TargetSize; mode: 'vertical' | 'diagonal' | 'mixed'; style?: GameStyle }
  | { type: 'clock'; stops: number; speed: GameSpeed; size: TargetSize; shape: 'circle' | 'oval'; style?: GameStyle }
  | { type: 'shadow'; choices: number; rounds: number; style?: GameStyle }
  | { type: 'fish'; count: number; speed: GameSpeed; size: TargetSize; style?: GameStyle }
  | { type: 'hoop'; shots: number; speed: GameSpeed; size: TargetSize; path: 'side' | 'updown' | 'around' }
  | { type: 'gopher'; holes: number; count: number; upMs: number; decoys: boolean }
  | { type: 'trace'; shape: string; width: number }
  | { type: 'sort'; set: number; rounds: number; style?: GameStyle; crossMiddle?: boolean; size?: TargetSize }
  // Board & table games (app/components/BoardGames.tsx)
  | { type: 'checkers'; vs: 'friend' | 'easy' | 'smart' }
  | { type: 'chess'; vs: 'friend' | 'easy' | 'smart' }
  | { type: 'bingo'; size: number; kind: 'pictures' | 'letters' | 'numbers' | 'words' }
  | { type: 'ispy'; items: number; rounds: number; clues: ('color' | 'letter' | 'group')[]; size: number }
  // Picture Puzzle: a series of levels (more pieces each time). Each level is
  // a bright cartoon scene built from emoji — or a photo (older puzzles).
  | { type: 'puzzle'; levels?: PuzzleLevel[]; imageUrl?: string; grid?: number; ghost?: boolean }
  // A ladder of progressively harder levels of one game (see app/components/gameLevels.ts).
  | { type: 'levels'; game: string; style?: GameStyle; start?: number }

export interface Lesson {
  id: string
  topic: string
  ageGroup: string
  title: string
  createdAt: string
  hunks: Hunk[]
  citations: string[]
  hashtags: string[]
  practitionerId?: string
  isAiGenerated?: boolean
  author?: string
  verified?: boolean
}
