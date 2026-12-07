'use client'

import { useState } from 'react'
import { ombre } from '@/lib/brandOmbre'
import { useRouter } from 'next/navigation'

const AGE_GROUPS = [
  'Young Children (ages 6–8)',
  'Children (ages 9–11)',
  'Tweens (ages 12–14)',
  'Teens (ages 15–17)',
  'Adults (18+)',
]

const TONES = [
  { value: 'conversational', label: 'Conversational' },
  { value: 'humor', label: 'Humor & Playful' },
  { value: 'story', label: 'Narrative Story' },
  { value: 'science', label: 'Science & Discovery' },
  { value: 'realworld', label: 'Real-World' },
  { value: 'mystery', label: 'Mystery' },
  { value: 'mockserious', label: 'Mock-Serious' },
  { value: 'timetraveler', label: 'Time Traveler' },
  { value: 'explorer', label: "Explorer's Perspective" },
  { value: 'bigquestion', label: 'Big Questions' },
  { value: 'patterndetective', label: 'Pattern Detective' },
  { value: 'mythvsreality', label: 'Myth vs. Reality' },
  { value: 'sensory', label: 'Sensory' },
  { value: 'experimental', label: 'What If?' },
  { value: 'identity', label: 'Identity & Belonging' },
  { value: 'humanweirdness', label: 'Wonderfully Weird' },
]

const GENRES = [
  { value: '', label: 'General' },
  { value: 'science', label: 'Science & Nature' },
  { value: 'history', label: 'History' },
  { value: 'math', label: 'Mathematics' },
  { value: 'geography', label: 'Geography & Culture' },
  { value: 'literature', label: 'Language Arts' },
  { value: 'health', label: 'Health & Wellness' },
  { value: 'arts', label: 'Arts & Music' },
  { value: 'technology', label: 'Technology' },
  { value: 'sel', label: 'Social-Emotional' },
]

function Chip({ label, selected, onClick, disabled, i = 0, n = 1 }: { label: string; selected: boolean; onClick: () => void; disabled: boolean; i?: number; n?: number }) {
  // Part of the espresso → gold flow: filled when picked, outlined when not.
  const shade = ombre(i, n)
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={selected ? shade : { backgroundColor: '#fdf9f4', color: '#2a1f17', borderColor: shade.backgroundColor }}
      className="px-3 py-1.5 rounded-full text-xs font-semibold border-2 hover:brightness-105 transition disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {label}
    </button>
  )
}

// Story lessons (make-believe; see STORY_TYPES in lib/generateLesson.ts).
const STORY_CHOICES = [
  { value: 'rhyming', label: '🎵 Rhyming' },
  { value: 'silly', label: '🤪 Silly & Funny' },
  { value: 'animals', label: '🐻 Animal Friends' },
  { value: 'adventure', label: '🗺️ Adventure' },
  { value: 'mystery', label: '🔍 Mystery' },
  { value: 'fantasy', label: '🐉 Fantasy & Magic' },
  { value: 'space', label: '🚀 Space' },
  { value: 'ocean', label: '🐠 Under the Sea' },
  { value: 'friendship', label: '🤝 Friendship' },
  { value: 'feelings', label: '💛 Big Feelings' },
]

export default function PractitionerGeneratePage() {
  const router = useRouter()
  const [topic, setTopic] = useState('')
  const [ageGroup, setAgeGroup] = useState(AGE_GROUPS[0])
  const [styles, setStyles] = useState<string[]>(['conversational'])
  const [genres, setGenres] = useState<string[]>([])
  // Up to 2 genres; "General" clears them. Picking a third replaces the older one.
  function toggleGenre(value: string) {
    if (!value) { setGenres([]); return }
    setGenres(prev =>
      prev.includes(value) ? prev.filter(g => g !== value) : [...prev, value].slice(-2)
    )
  }
  const [makeBook, setMakeBook] = useState(false)
  const [kind, setKind] = useState<'factual' | 'story'>('factual')
  const [storyTypes, setStoryTypes] = useState<string[]>(['rhyming'])
  const [storyOther, setStoryOther] = useState('')
  // Up to 2 kinds; picking a third replaces the older one.
  function toggleStoryType(v: string) {
    setStoryTypes(prev => prev.includes(v) ? prev.filter(x => x !== v) : [...prev, v].slice(-2))
  }
  const [storyIdea, setStoryIdea] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleGenerate() {
    if (!topic.trim()) {
      setError(kind === 'story' ? 'Please say what the story is about.' : 'Please enter a topic.')
      return
    }
    setError('')
    setLoading(true)
    try {
      const res = await fetch('/api/practitioner/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(kind === 'story'
          ? { topic, ageGroup, story: { types: storyTypes, other: storyOther, idea: storyIdea } }
          : { topic, ageGroup, style: styles, genre: genres }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Generation failed')
      // Stories are make-believe — no automatic fact check.
      if (kind === 'factual') sessionStorage.setItem(`autocheck_${data.id}`, '1')
      if (makeBook) sessionStorage.setItem(`makebook_${data.id}`, '1')
      router.push(`/practitioner/lessons/${data.id}`)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Something went wrong.')
      setLoading(false)
    }
  }

  return (
    <main className="min-h-screen px-6 py-8 max-w-2xl mx-auto">
      <div className="mb-6">
        <a href="/practitioner/library" className="text-sm text-[#8a7060] hover:underline">← My Lesson Library</a>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-1">Generate a Lesson</h1>
        <p className="text-sm text-gray-500 mb-6">Lessons you generate here are private to your portal — families won&apos;t see them.</p>

        <div className="space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Lesson type</label>
            <div className="grid grid-cols-2 gap-2">
              {([['factual', '📚 Factual', 'Researched, real facts'], ['story', '✨ Story', 'Make-believe, just for fun']] as const).map(([v, label, sub]) => (
                <button key={v} type="button" disabled={loading} onClick={() => setKind(v)}
                  className={`text-left rounded-xl border-2 px-4 py-3 transition ${kind === v ? 'bg-[#2a1f17] border-[#2a1f17] text-[#fdf9f4]' : 'bg-[#fdf9f4] border-[#a08060] text-[#2a1f17] hover:bg-[#f0ede8]'}`}>
                  <span className="block font-bold">{label}</span>
                  <span className={`block text-xs ${kind === v ? 'text-[#e8d79f]' : 'text-[#8a7060]'}`}>{sub}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">{kind === 'story' ? 'What is the story about?' : 'Topic'}</label>
            <input
              type="text"
              value={topic}
              onChange={e => setTopic(e.target.value)}
              placeholder={kind === 'story' ? 'e.g. a brave little turtle, a trip to the moon, a dragon who is afraid of the dark' : 'e.g. Photosynthesis, The American Revolution, Emotions'}
              className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435]"
              disabled={loading}
              onKeyDown={e => e.key === 'Enter' && handleGenerate()}
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Age Group</label>
            <select
              value={ageGroup}
              onChange={e => setAgeGroup(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435] bg-white"
              disabled={loading}
            >
              {AGE_GROUPS.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>

          {kind === 'story' ? (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Kind of story <span className="text-gray-400 font-normal text-xs">(pick 1 or 2)</span></label>
                <div className="flex flex-wrap gap-2">
                  {STORY_CHOICES.map((c, i) => (
                    <Chip key={c.value} label={c.label} selected={storyTypes.includes(c.value)} onClick={() => toggleStoryType(c.value)} disabled={loading} i={i} n={STORY_CHOICES.length} />
                  ))}
                </div>
                <input type="text" value={storyOther} onChange={e => setStoryOther(e.target.value)} disabled={loading}
                  placeholder="Something else? e.g. a bedtime story, a pirate story, a fairy tale"
                  className="mt-3 w-full border border-gray-300 rounded-lg px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435]" />
                <p className="text-xs text-gray-400 mt-2">Little ones get a rhythmic, read-aloud picture-book style; older spellers get a richer, more imaginative story.</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Story idea or favorite things <span className="text-gray-400 font-normal text-xs">(optional)</span></label>
                <input type="text" value={storyIdea} onChange={e => setStoryIdea(e.target.value)} disabled={loading}
                  placeholder="e.g. loves trains and the color green — make Maya the hero"
                  className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435]" />
              </div>
            </>
          ) : (<>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Genre <span className="text-gray-400 font-normal text-xs">(pick up to 2 — two makes a cross-subject lesson)</span></label>
            <div className="flex flex-wrap gap-2">
              {GENRES.map((g, gi) => (
                <Chip
                  i={gi} n={GENRES.length}
                  key={g.value}
                  label={g.label}
                  selected={g.value === '' ? genres.length === 0 : genres.includes(g.value)}
                  onClick={() => toggleGenre(g.value)}
                  disabled={loading}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Tone <span className="text-gray-400 font-normal text-xs">(pick 1 or 2)</span></label>
            <div className="flex flex-wrap gap-2">
              {TONES.map((t, ti) => (
                <Chip
                  i={ti} n={TONES.length}
                  key={t.value}
                  label={t.label}
                  selected={styles.includes(t.value)}
                  onClick={() => setStyles(prev =>
                    prev.includes(t.value)
                      ? prev.length === 1 ? prev : prev.filter(s => s !== t.value)
                      : [...prev, t.value].slice(-2) // at most 2 tones — more made lessons repetitive
                  )}
                  disabled={loading}
                />
              ))}
            </div>
          </div>

          </>)}

          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input type="checkbox" checked={makeBook} onChange={e => setMakeBook(e.target.checked)} disabled={loading} className="mt-1 w-5 h-5 accent-[#2a1f17]" />
            <span>
              <span className="block text-sm font-medium text-gray-700">📖 Also make a flip book</span>
              <span className="block text-xs text-gray-400">After you check the lesson, one tap writes a picture book from it and draws every page in one matching style (about 40¢).</span>
            </span>
          </label>

          {error && <p className="text-red-600 text-sm">{error}</p>}

          <button
            onClick={handleGenerate}
            disabled={loading}
            className="w-full bg-[#2a1f17] text-white py-3 rounded-lg font-medium text-sm hover:bg-[#5a4a3a] disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? 'Generating lesson — this may take a minute…' : 'Generate Lesson'}
          </button>
        </div>
      </div>
    </main>
  )
}
