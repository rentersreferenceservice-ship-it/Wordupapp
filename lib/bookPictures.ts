import Anthropic from '@anthropic-ai/sdk'
import sharp from 'sharp'
import { getSupabase } from './supabase'

// Flip books made from a lesson, with pictures drawn by OpenAI's image model
// (needs OPENAI_API_KEY). Cohesion: one house style for every book, a
// shared "look" note per book (characters, setting, colors), and every page
// after the first is drawn with page 1 as a reference picture.

// Picture models get renamed and retired, so ask OpenAI which ones this
// account can use and take the newest full "gpt-image" model (cached).
let imageModel: Promise<string | null> | null = null
function pickImageModel(key: string): Promise<string | null> {
  if (!imageModel) {
    imageModel = fetch('https://api.openai.com/v1/models', { headers: { Authorization: `Bearer ${key}` } })
      .then(r => r.json())
      .then((d: { data?: { id: string; created?: number }[] }) => {
        const ids = (d.data ?? []).filter(m => /^gpt-image/i.test(m.id))
        console.log('OpenAI picture models available:', ids.map(m => m.id).join(', ') || '(none)')
        const full = ids.filter(m => !/mini/i.test(m.id))
        const best = (full.length ? full : ids).sort((a, b) => (b.created ?? 0) - (a.created ?? 0))[0]
        return best?.id ?? null
      })
      .catch(() => null)
    imageModel.then(m => { if (!m) imageModel = null }) // try again next time
  }
  return imageModel
}

export type BookArt = 'photo' | 'storybook'
export const isStoryLesson = (l: { hashtags?: string[] } | null | undefined) => !!l?.hashtags?.some(h => /^#?story$/i.test(h))

function houseStyle(ageGroup: string, art: BookArt = 'photo'): string {
  if (art === 'storybook') {
    // Make-believe story lessons look like a real picture book.
    const young = /young children|6.8/i.test(ageGroup)
    return [
      young
        ? 'Warm, colorful children\'s picture-book illustration, like a beloved read-aloud book: soft painterly textures, friendly rounded characters, cheerful colors.'
        : 'Rich, imaginative storybook illustration, like a quality illustrated novel or graphic-novel cover: expressive characters, atmospheric light, detailed settings — not babyish.',
      'The same characters look exactly the same on every page. One clear moment of the story per picture, easy to read at a glance.',
      'Absolutely no words, letters, numbers, labels, logos or captions anywhere in the picture.',
      young ? 'Gentle and reassuring: nothing frightening.' : 'Exciting but never gory or graphic.',
    ].join(' ')
  }
  // Realistic, like a real documentary photograph: these books teach real
  // facts, so the pictures should look like the real thing.
  const young = /young children|6.8/i.test(ageGroup)
  return [
    'Photorealistic image, like a real documentary or nature photograph: natural light, true-to-life colors, real textures and real places.',
    'Realistic, respectful people and animals with natural expressions — never cartoon, drawing, painting or 3D-render style.',
    'The picture must make this page\'s fact obvious at a glance: show the action, the cause or the comparison the sentence describes, not just the general setting.',
    'One clear main subject, easy to recognize. Uncluttered composition.',
    'Absolutely no words, letters, numbers, labels, logos or captions anywhere in the picture.',
    young ? 'Gentle and reassuring for young children: nothing gory, frightening or upsetting.' : 'Honest about the facts but never gory or graphic.',
  ].join(' ')
}

export interface DraftPage { caption: string; scene: string }

function firstJson(text: string): string | null {
  const start = text.indexOf('{')
  if (start < 0) return null
  let depth = 0, inStr = false, esc = false
  for (let i = start; i < text.length; i++) {
    const ch = text[i]
    if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false }
    else if (ch === '"') inStr = true
    else if (ch === '{') depth++
    else if (ch === '}' && --depth === 0) return text.slice(start, i + 1)
  }
  return null
}

/** Writes the book's words from the lesson: one plain sentence per page, plus what to draw. */
export async function writeBookFromLesson(lesson: { title: string; ageGroup: string; hunks: { text: string }[]; hashtags?: string[] }): Promise<{ title: string; look: string; pages: DraftPage[]; art: BookArt }> {
  const story = isStoryLesson(lesson)
  const client = new Anthropic()
  const lessonText = lesson.hunks.map((h, i) => `Part ${i + 1}: ${h.text.replace(/\([^)]*\)/g, '')}`).join('\n\n')
  const message = await client.messages.create({
    model: 'claude-sonnet-5-5',
    max_tokens: 16000,
    messages: [{
      role: 'user',
      content: `Turn this letterboard lesson into a short picture flip book for nonspeaking and autistic readers (${lesson.ageGroup}).

Lesson: "${lesson.title}"
${lessonText}

Rules for the book's words:
- As many pages as the lesson needs to tell its main idea clearly — usually 8 to 14, never more than 16. One short, plain, concrete sentence per page, present tense, in the style of "This is Joey. This is Joey's house."
- Only facts that are in the lesson above. No metaphors, jokes, sarcasm or anything ambiguous. Sentence length and vocabulary fit ${lesson.ageGroup}.
- The pages follow the lesson's order and together tell its main idea, clearly.
${story ? '- This lesson is a make-believe STORY: retell it with its own characters (same names), keeping its rhythm, refrains and fun. Keep the magic and imagination. Do not open with "This is <name>." or by introducing the character — start in the middle of the action, and let the character come in naturally.' : '- No invented, named characters unless the lesson has them.'}

For each page also write "scene": two or three sentences describing ${story ? 'a storybook illustration that shows that moment of the story clearly' : 'a realistic photograph that makes that page\'s fact obvious at a glance'}${story ? ' — the characters, what they are doing and how they feel, in the setting of the story. No text in the picture.' : ' — the specific action, cause or comparison, not just the place. Example: for "Going down the mountain is more dangerous than going up." the scene is "Exhausted climbers clipped to a fixed rope carefully step down a steep, icy ridge near the summit of Mount Everest; a sheer drop falls away beside them and clouds are rolling in." Real places and real things only, no text in the picture.'}
Avoid copyrighted or trademarked characters, logos and brands (e.g. superheroes, cartoon characters, company mascots) in scenes — show real people, objects or places that explain the idea instead.
Never give characters a specific age or age label (no numbers like "15" or "a 12-year-old", no "teenage"/"teen"/"tween"), and don't base a character's age on the reader's age group. Describe people simply instead — a young boy, a young girl, a young man, a young woman, an old man, a sweet old lady.
Also write "look": 2–3 sentences describing what stays the same on every page (any recurring people or animals with their exact appearance, the setting, and a color palette), so every picture matches.

FIRST CHECK: if the lesson's main subject is a famous copyrighted or trademarked fictional character or franchise (e.g. Marvel or DC superheroes, Pokémon/Pikachu, Looney Tunes, Disney or Pixar characters, Scooby-Doo, Wednesday Addams, Harry Potter, Mario), do NOT write a book — the pictures can't show those characters. Reply with ONLY {"skip":true,"reason":"<the character or franchise>"} instead. Lessons about real people, real places, history, science or original made-up characters are fine.

Otherwise reply with ONLY JSON:
{"title":"...","look":"...","pages":[{"caption":"...","scene":"..."}]}`,
    }],
  })
  const text = message.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map(b => b.text).join('')
  const json = firstJson(text)
  if (!json) throw new Error('Could not write the book — please try again.')
  const parsed = JSON.parse(json)
  if (parsed.skip) throw new CharacterLessonError(String(parsed.reason ?? 'well-known characters'))
  const pages: DraftPage[] = (Array.isArray(parsed.pages) ? parsed.pages : [])
    .filter((p: unknown): p is DraftPage => !!p && typeof (p as DraftPage).caption === 'string')
    .slice(0, 16)
    .map((p: DraftPage) => ({ caption: p.caption.trim(), scene: String(p.scene ?? p.caption).trim() }))
  if (pages.length < 3) throw new Error('The book came out too short — please try again.')
  return { title: String(parsed.title || lesson.title).trim(), look: String(parsed.look ?? '').trim(), pages, art: story ? 'storybook' : 'photo' }
}

export class PictureError extends Error {}

/** The lesson is about famous copyrighted characters — no flip book for it. */
export class CharacterLessonError extends Error {
  constructor(public character: string) {
    super(`This lesson is about ${character}. Flip books can't show well-known characters (the picture service won't draw them, and they belong to their owners), so no book is made for it.`)
  }
}
/** Marks a lesson that gets no flip book (a hidden placeholder, so the maker skips it). */
export const SKIPPED_SUBTITLE = 'SKIPPED: well-known characters'

/** Draws one page and stores it; returns the picture's public URL. */
export async function drawBookPage(opts: {
  practitionerId: string; bookId: string; index: number
  caption: string; scene: string; look: string; ageGroup: string; referenceUrl?: string | null; art?: BookArt
}): Promise<string> {
  const key = process.env.OPENAI_API_KEY
  if (!key) throw new PictureError('The picture service isn’t set up yet (no OpenAI key on the server).')
  const IMAGE_MODEL = await pickImageModel(key)
  if (!IMAGE_MODEL) throw new PictureError('OpenAI isn’t letting this account use its picture maker yet. This usually means the ID verification isn’t finished (platform.openai.com → Settings → Organization → Verify).')

  const prompt = [
    houseStyle(opts.ageGroup, opts.art),
    opts.look && `Keep these the same on every page: ${opts.look}`,
    opts.referenceUrl && 'Match the attached picture exactly in drawing style, colors and any recurring characters — this is another page of the same book.',
    `This page: ${opts.scene}`,
    `(The page's sentence, for context only — do not write it in the picture: "${opts.caption}")`,
  ].filter(Boolean).join('\n')

  let res: Response
  if (opts.referenceUrl) {
    const ref = await fetch(opts.referenceUrl)
    if (!ref.ok) throw new PictureError('Could not load page 1 to match its style.')
    const form = new FormData()
    form.append('model', IMAGE_MODEL)
    form.append('prompt', prompt)
    form.append('size', '1024x1024')
    form.append('quality', 'medium')
    form.append('image[]', new Blob([await ref.arrayBuffer()], { type: ref.headers.get('content-type') ?? 'image/png' }), 'page1.png')
    res = await fetch('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form })
  } else {
    res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: IMAGE_MODEL, prompt, size: '1024x1024', quality: 'medium', n: 1 }),
    })
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const msg: string = data?.error?.message ?? `error ${res.status}`
    console.error('OpenAI image error:', res.status, msg)
    if (res.status === 401) throw new PictureError('The picture service didn’t accept the OpenAI key.')
    if (/verif/i.test(msg)) throw new PictureError('OpenAI needs your organization verified before it will draw pictures (Settings → Organization → Verify).')
    if (/billing|quota|credit|insufficient/i.test(msg)) throw new PictureError('The OpenAI account is out of credit — add credit under Settings → Billing.')
    if (/safety|moderation|rejected/i.test(msg)) throw new PictureError('The picture service declined this page — try editing the sentence, then Redraw.')
    throw new PictureError('The picture service had a problem — tap Redraw to try again.')
  }
  const b64: string | undefined = data?.data?.[0]?.b64_json
  if (!b64) throw new PictureError('The picture service sent back no picture — tap Redraw.')

  const supabase = getSupabase()
  await supabase.storage.createBucket('book-images', { public: true }).catch(() => {})
  // Saved as WebP (~10× smaller than the PNG the picture service sends), so
  // book pages load quickly on tablets. Looks the same at book size.
  const webp = await toWebp(Buffer.from(b64, 'base64'))
  const path = `${opts.practitionerId}/auto-${opts.bookId}-p${opts.index + 1}-${Date.now()}.webp`
  const { error } = await supabase.storage.from('book-images').upload(path, webp, { contentType: 'image/webp' })
  if (error) throw new PictureError(`Could not save the picture: ${error.message}`)
  return supabase.storage.from('book-images').getPublicUrl(path).data.publicUrl
}

/** For redoing an existing book in the realistic style: keeps its sentences,
 *  writes new realistic picture descriptions (and a shared "look") for them. */
export async function writeRealisticScenes(lesson: { title: string; ageGroup: string; hunks: { text: string }[] } | null, bookTitle: string, captions: string[]): Promise<{ look: string; scenes: string[] }> {
  const client = new Anthropic()
  const context = lesson ? lesson.hunks.map(h => h.text.replace(/\([^)]*\)/g, '')).join('\n\n').slice(0, 12000) : ''
  const message = await client.messages.create({
    model: 'claude-sonnet-5-5',
    max_tokens: 16000,
    messages: [{
      role: 'user',
      content: `A picture flip book called "${bookTitle}" has these pages (one sentence each):
${captions.map((c, i) => `${i + 1}. ${c}`).join('\n')}
${context ? `\nIt goes with this lesson, for facts and context:\n${context}\n` : ''}
For EACH page write "scene": two or three sentences describing a realistic photograph that makes that page's fact obvious at a glance — the specific action, cause or comparison, not just the place. Example: for "Going down the mountain is more dangerous than going up." the scene is "Exhausted climbers clipped to a fixed rope carefully step down a steep, icy ridge near the summit of Mount Everest; a sheer drop falls away beside them and clouds are rolling in." Real places and real things only, no text in the picture. Avoid copyrighted or trademarked characters, logos and brands.
Never give characters a specific age or age label (no numbers like "15" or "a 12-year-old", no "teenage"/"teen"/"tween"), and don't base a character's age on the reader's age group. Describe people simply instead — a young boy, a young girl, a young man, a young woman, an old man, a sweet old lady.
Also write "look": 2–3 sentences on what stays the same on every page (any recurring people or animals with their exact appearance, the setting, the light), so every photo matches.

Reply with ONLY JSON: {"look":"...","scenes":["...", ...]} with exactly ${captions.length} scenes, in page order.`,
    }],
  })
  const text = message.content.filter((b): b is Anthropic.TextBlock => b.type === 'text').map(b => b.text).join('')
  const json = firstJson(text)
  if (!json) throw new Error('Could not write the new picture descriptions — please try again.')
  const parsed = JSON.parse(json)
  const scenes: string[] = Array.isArray(parsed.scenes) ? parsed.scenes.map((x: unknown) => String(x ?? '')) : []
  return { look: String(parsed.look ?? ''), scenes: captions.map((c, i) => scenes[i]?.trim() || c) }
}

/** A book picture as a smaller WebP (max 1024px, good quality). */
export async function toWebp(input: Buffer): Promise<Buffer> {
  return sharp(input).resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).toBuffer()
}

/** A coloring page for a lesson: bold black outlines on white, simple enough
 *  for finger painting. If the lesson's flip book has a cover, its main
 *  character/subject is traced from it so the page matches the book. */
export async function drawColoringPage(opts: { lessonId: string; title: string; summary: string; ageGroup: string; isStory: boolean; coverUrl?: string | null }): Promise<string> {
  const key = process.env.OPENAI_API_KEY
  if (!key) throw new PictureError('The picture service isn’t set up yet (no OpenAI key on the server).')
  const model = await pickImageModel(key)
  if (!model) throw new PictureError('OpenAI isn’t letting this account use its picture maker yet.')
  const young = /young children|6.8/i.test(opts.ageGroup)
  const prompt = [
    'A children\'s coloring page: pure black outlines on a plain white background. No color, no gray, no shading, no texture, no hatching.',
    young
      ? 'Very simple: one big main subject with thick, bold, smooth outlines and a few large, closed areas to color — easy for a young child coloring with a finger.'
      : 'Simple but interesting: one main subject with bold, clean outlines, closed areas of medium size and a little detail — not babyish, still easy to color with a finger.',
    'Centered, filling most of the page, with only a very simple background (or none).',
    'Absolutely no words, letters, numbers or logos.',
    'Never a copyrighted or trademarked character.',
    opts.coverUrl
      ? 'Trace the main character or subject of the attached picture as this coloring page (same character, same pose idea), as clean line art.'
      : `Subject: the main ${opts.isStory ? 'character' : 'subject'} of this lesson — "${opts.title}". ${opts.summary}`,
  ].join('\n')

  let res: Response
  if (opts.coverUrl) {
    const ref = await fetch(opts.coverUrl)
    if (!ref.ok) throw new PictureError('Could not load the book cover.')
    const form = new FormData()
    form.append('model', model)
    form.append('prompt', prompt)
    form.append('size', '1024x1024')
    form.append('quality', 'medium')
    form.append('image[]', new Blob([await ref.arrayBuffer()], { type: ref.headers.get('content-type') ?? 'image/png' }), 'cover.png')
    res = await fetch('https://api.openai.com/v1/images/edits', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form })
  } else {
    res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, prompt, size: '1024x1024', quality: 'medium', n: 1 }),
    })
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    console.error('OpenAI coloring page error:', res.status, data?.error?.message)
    throw new PictureError('The picture service couldn’t draw this coloring page — please try again.')
  }
  const b64: string | undefined = data?.data?.[0]?.b64_json
  if (!b64) throw new PictureError('The picture service sent back no picture — please try again.')
  // Pure black-and-white keeps the lines crisp for coloring underneath.
  const png = await sharp(Buffer.from(b64, 'base64')).resize(1024, 1024, { fit: 'inside' }).grayscale().threshold(170).png({ compressionLevel: 9 }).toBuffer()
  const supabase = getSupabase()
  await supabase.storage.createBucket('book-images', { public: true }).catch(() => {})
  const path = `coloring/${opts.lessonId}-${Date.now()}.png`
  const { error } = await supabase.storage.from('book-images').upload(path, png, { contentType: 'image/png' })
  if (error) throw new PictureError(`Could not save the coloring page: ${error.message}`)
  return supabase.storage.from('book-images').getPublicUrl(path).data.publicUrl
}
