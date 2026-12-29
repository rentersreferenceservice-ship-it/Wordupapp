'use client'

import { useState, useMemo } from 'react'
import DonateBanner from '@/app/components/DonateBanner'
import { ombre } from '@/lib/brandOmbre'
import Link from 'next/link'
import { useUser, UserButton, useClerk } from '@clerk/nextjs'
import type { Lesson } from '@/lib/types'
import { lessonMatchesSearch } from '@/lib/lessonSearch'

const SUBJECT_KEYWORDS: Record<string, string[]> = {
  Relationships: [
    'relationship', 'relationships', 'dating', 'romance', 'romantic',
    'marriage', 'wedding', 'divorce', 'breakup',
    'trust', 'boundaries', 'consent', 'intimacy', 'attraction',
    'spouse', 'couple', 'boyfriend', 'girlfriend', 'crush',
    'social connection', 'healthy relationship', 'communication skills',
  ],
  History: [
    'history', 'historical', 'ancient', 'medieval', 'colonial', 'civilization', 'empire',
    'revolution', 'revolutionary', 'civil war', 'world war', 'ww1', 'ww2', 'wwii', 'cold war',
    'president', 'constitution', 'declaration', 'independence', 'democracy', 'government', 'congress',
    'abraham lincoln', 'george washington', 'martin luther king', 'harriet tubman', 'rosa parks',
    'slavery', 'abolition', 'suffrage', 'rights movement', 'holocaust', 'genocide',
    'greek', 'roman', 'viking', 'aztec', 'mayan', 'inca', 'mesopotamia',
    'war', 'battle', 'soldier', 'army', 'navy', 'military', 'treaty', 'election',
    'explorer', 'columbus', 'pilgrims', 'pioneer', 'westward', 'gold rush',
    'century', 'decade', 'era', 'period', 'dynasty',
    'royal', 'royalty', 'royalties', 'king', 'queen', 'prince', 'princess', 'monarch', 'monarchy',
    'throne', 'crown', 'castle', 'knight', 'noble', 'aristocrat', 'feudal',
  ],
  Geography: [
    'geography', 'continent', 'country', 'countries', 'nation', 'capital', 'city', 'cities',
    'europe', 'european', 'asia', 'asian', 'africa', 'african', 'australia', 'oceania',
    'north america', 'south america', 'latin america', 'middle east',
    'cobblestone', 'landmark', 'monument', 'culture', 'cultural', 'tradition', 'customs',
    'map', 'compass', 'latitude', 'longitude', 'equator', 'hemisphere',
    'flag', 'population', 'immigration', 'border', 'region',
    'france', 'germany', 'spain', 'italy', 'england', 'britain', 'japan', 'china', 'india',
    'brazil', 'mexico', 'canada', 'russia', 'egypt', 'kenya', 'nigeria',
    'neighborhood', 'urban', 'rural', 'suburban', 'village', 'town',
  ],
  Academics: [
    'ged', 'academics', 'academic', 'exam', 'test prep', 'standardized test',
    'high school equivalency', 'diploma', 'degree', 'college', 'university', 'scholarship',
    'homework', 'tutoring', 'curriculum',
  ],
  Science: [
    // Life science — animals
    'animal', 'frog', 'toad', 'amphibian', 'reptile', 'lizard', 'snake', 'turtle', 'crocodile', 'alligator',
    'mammal', 'dog', 'cat', 'horse', 'cow', 'whale', 'dolphin', 'shark', 'fish', 'bird', 'eagle', 'owl', 'penguin',
    'insect', 'butterfly', 'bee', 'ant', 'spider', 'bug', 'worm', 'beetle', 'dragonfly', 'moth',
    'dinosaur', 'fossil', 'extinct', 'predator', 'prey', 'habitat', 'hibernate',
    // Life science — plants & ecology
    'plant', 'tree', 'flower', 'seed', 'leaf', 'root', 'photosynthesis', 'ecosystem', 'ecology',
    'forest', 'jungle', 'rainforest', 'desert', 'ocean', 'reef', 'wetland', 'biome', 'nature',
    // Life science — body & health science
    'cell', 'bacteria', 'virus', 'germ', 'immune', 'dna', 'genetics', 'evolution', 'organism',
    // Earth science
    'volcano', 'earthquake', 'rock', 'mineral', 'crystal', 'geology',
    'mountain', 'weather', 'hurricane', 'tornado', 'cloud', 'climate', 'atmosphere',
    // Physical science
    'science', 'biology', 'chemistry', 'physics', 'element', 'atom', 'molecule',
    'gravity', 'magnet', 'electricity', 'chemical', 'experiment', 'laboratory',
    // Space
    'space', 'astronomy', 'nasa', 'artemis', 'moon', 'planet', 'star', 'galaxy', 'solar', 'sun',
    'mars', 'jupiter', 'saturn', 'comet', 'asteroid', 'telescope', 'orbit', 'rocket', 'astronaut',
    'universe', 'black hole', 'nebula',
  ],
  Math: [
    'math', 'mathematics', 'geometry', 'algebra', 'calculus', 'statistics',
    'number', 'counting', 'fraction', 'decimal', 'percent', 'ratio',
    'addition', 'subtraction', 'multiplication', 'division', 'equation',
    'shape', 'triangle', 'circle', 'square', 'rectangle', 'polygon',
    'measurement', 'area', 'perimeter', 'volume', 'graph', 'probability',
  ],
  'Language Arts': [
    'writing', 'reading', 'grammar', 'paragraph', 'sentence', 'vocabulary', 'spelling',
    'literature', 'story', 'novel', 'poem', 'poetry', 'author', 'character', 'plot',
    'metaphor', 'simile', 'figurative', 'punctuation', 'essay', 'narrative',
    'alphabet', 'letter', 'word', 'language', 'communication', 'speech', 'debate',
    'shakespeare', 'fiction', 'nonfiction', 'biography', 'memoir',
  ],
  'Social Emotional': [
    'emotion', 'feeling', 'feelings', 'sel', 'mental health', 'social skills',
    'friendship', 'kindness', 'empathy', 'compassion', 'gratitude', 'respect',
    'selfcare', 'self-care', 'anxiety', 'confidence', 'self-esteem', 'mindfulness',
    'anger', 'fear', 'sadness', 'happiness', 'joy', 'worry', 'stress', 'calm',
    'bullying', 'inclusion', 'teamwork', 'cooperation', 'conflict', 'resolution',
  ],
  Health: [
    'health', 'nutrition', 'fitness', 'exercise', 'hygiene', 'sleep', 'wellness',
    'food', 'vegetable', 'fruit', 'vitamin', 'protein', 'diet', 'hydration', 'water',
    'muscle', 'bone', 'heart', 'lung', 'stomach', 'organ', 'brain', 'nervous system',
    'dentist', 'doctor', 'medicine', 'vaccine', 'disease', 'diabetes', 'allergy',
    'puberty', 'growth', 'development',
  ],
  Technology: [
    'technology', 'computer', 'coding', 'programming', 'robot', 'robotics',
    'internet', 'digital', 'software', 'hardware', 'artificial intelligence', 'ai',
    'stem', 'engineering', 'machine', 'invention', 'innovate', 'design',
    'app', 'smartphone', 'tablet', 'video game', 'social media', 'cybersecurity',
    '3d printing', 'drone', 'electric', 'renewable', 'solar panel', 'battery',
  ],
  Arts: [
    'art', 'artist', 'painting', 'drawing', 'sculpture', 'pottery', 'craft',
    'music', 'musician', 'song', 'singing', 'instrument', 'piano', 'guitar', 'violin',
    'orchestra', 'symphony', 'jazz', 'classical', 'hip hop', 'rap', 'opera',
    'dance', 'ballet', 'theater', 'drama', 'acting', 'film', 'movie', 'animation',
    'creative', 'imagination', 'design', 'color', 'portrait', 'landscape',
    'mozart', 'beethoven', 'picasso', 'shakespeare',
  ],
}

function detectSubject(lesson: Lesson): string {
  const searchText = [
    lesson.title,
    lesson.topic,
    ...(lesson.hashtags ?? []),
  ].join(' ').toLowerCase().replace(/#/g, '')

  // Direct subject name match in title/topic takes priority
  const subjectNames: Record<string, string> = {
    'ged': 'Academics',
    'academics': 'Academics',
    'relationship': 'Relationships',
    'relationships': 'Relationships',
    'geography': 'Geography',
    'science': 'Science',
    'history': 'History',
    'math': 'Math',
    'mathematics': 'Math',
    'language arts': 'Language Arts',
    'social emotional': 'Social Emotional',
    'health': 'Health',
    'technology': 'Technology',
    'arts': 'Arts',
    'art': 'Arts',
    'music': 'Arts',
  }
  for (const [name, subject] of Object.entries(subjectNames)) {
    const titleTopic = [lesson.title, lesson.topic].join(' ').toLowerCase()
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    if (new RegExp(`\\b${escaped}\\b`).test(titleTopic)) return subject
  }

  // Fall back to keyword matching
  for (const [subject, keywords] of Object.entries(SUBJECT_KEYWORDS)) {
    if (keywords.some(k => {
      const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      return new RegExp(`\\b${escaped}\\b`).test(searchText)
    })) return subject
  }
  return 'Other'
}

const AGE_GROUPS = [
  'All Ages',
  'Young Children (ages 6–8)',
  'Children (ages 9–11)',
  'Tweens (ages 12–14)',
  'Teens (ages 15–17)',
  'Adults (18+)',
]

const SUBJECTS = ['All Subjects', ...Object.keys(SUBJECT_KEYWORDS), 'Other']

function SuggestEditModal({ lessons, onClose }: { lessons: Lesson[]; onClose: () => void }) {
  const [lessonTitle, setLessonTitle] = useState('')
  const [hunkNumber, setHunkNumber] = useState('')
  const [whatToEdit, setWhatToEdit] = useState('')
  const [citation, setCitation] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!lessonTitle.trim() || !whatToEdit.trim()) {
      setError('Please fill in the lesson name and what needs to be edited.')
      return
    }
    setSending(true)
    setError('')
    const res = await fetch('/api/suggest-edit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lessonTitle, hunkNumber, whatToEdit, citation }),
    })
    setSending(false)
    if (res.ok) { setSent(true); setTimeout(onClose, 2000) }
    else setError('Something went wrong. Please try again.')
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg p-6" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-gray-900">Suggest an Edit</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">✕</button>
        </div>
        {sent ? (
          <div className="text-center py-6">
            <p className="text-[#8a7060] font-semibold text-lg">Sent!</p>
            <p className="text-sm text-gray-500 mt-1">Thank you — we&apos;ll review your suggestion.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Lesson Name <span className="text-red-500">*</span></label>
              <input type="text" value={lessonTitle} onChange={e => setLessonTitle(e.target.value)} placeholder="e.g. Photosynthesis" list="lesson-titles-pub"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435]" />
              <datalist id="lesson-titles-pub">{lessons.map(l => <option key={l.id} value={l.title} />)}</datalist>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Hunk Number</label>
              <input type="number" min={1} max={8} value={hunkNumber} onChange={e => setHunkNumber(e.target.value)} placeholder="1–8"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435]" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">What needs to be edited <span className="text-red-500">*</span></label>
              <textarea value={whatToEdit} onChange={e => setWhatToEdit(e.target.value)} placeholder="Describe what is incorrect or needs improvement…" rows={4}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435] resize-none" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Supporting link / citation <span className="text-gray-400 font-normal">(required for factual corrections)</span></label>
              <input type="url" value={citation} onChange={e => setCitation(e.target.value)} placeholder="https://…"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435]" />
            </div>
            {error && <p className="text-red-600 text-sm">{error}</p>}
            <button type="submit" disabled={sending}
              style={ombre(0, 2)} className="w-full border-2 py-2.5 rounded-lg text-sm font-semibold hover:brightness-110 transition disabled:opacity-60">
              {sending ? 'Sending…' : 'Submit Suggestion'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}

export default function LessonBrowser({ lessons, isSubscribed = false, bookLessonIds = [] }: { lessons: Lesson[]; isSubscribed?: boolean; bookLessonIds?: string[] }) {
  const hasBook = new Set(bookLessonIds)
  const { isSignedIn } = useUser()
  const { openSignIn, openSignUp } = useClerk()
  const [ageFilter, setAgeFilter] = useState('All Ages')
  const [subjectFilter, setSubjectFilter] = useState('All Subjects')
  const [search, setSearch] = useState('')
  const [showSuggest, setShowSuggest] = useState(false)

  // Build a lesson number per subject+ageGroup combo (oldest first = #1)
  const lessonNumbers = useMemo(() => {
    const sorted = [...lessons].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
    const counters: Record<string, number> = {}
    const numbers: Record<string, number> = {}
    for (const lesson of sorted) {
      const key = `${detectSubject(lesson)}|${lesson.ageGroup}`
      counters[key] = (counters[key] ?? 0) + 1
      numbers[lesson.id] = counters[key]
    }
    return numbers
  }, [lessons])

  const filtered = useMemo(() => {
    return lessons.filter(lesson => {
      const ageMatch = ageFilter === 'All Ages' || lesson.ageGroup === ageFilter
      const subjectMatch = subjectFilter === 'All Subjects' || detectSubject(lesson) === subjectFilter
      const searchMatch = lessonMatchesSearch(lesson, search)
      return ageMatch && subjectMatch && searchMatch
    })
  }, [lessons, ageFilter, subjectFilter, search])

  return (
    <main className="relative z-10 min-h-screen px-4 py-6 max-w-3xl mx-auto">
      {showSuggest && <SuggestEditModal lessons={lessons} onClose={() => setShowSuggest(false)} />}

      <DonateBanner className="mb-4" />

      {/* Practitioner callout */}
      <div className="bg-[#fbf5e3] border border-[#e8d79f] rounded-lg px-4 py-2.5 mb-4 flex items-center justify-between gap-4">
        <p className="text-xs text-[#2a1f17]"><span className="font-semibold">Practitioner?</span> Manage sessions, invoices & student progress.</p>
        <a href="/practitioner/get-started" className="shrink-0 text-xs font-bold text-[#8a7060] hover:text-[#2a1f17] hover:underline whitespace-nowrap">
          Try free →
        </a>
      </div>

      {/* Account / auth buttons */}
      <div className="flex flex-wrap gap-2 mb-4 justify-end">
        {isSignedIn ? (
          <>
            <a href="/donate" style={ombre(1, 2)} className="px-4 py-2 rounded-lg text-sm font-bold border-2 hover:brightness-110 transition">
              💛 Donate
            </a>
            <div style={ombre(0, 2)} className="flex items-center gap-2 px-4 py-2 rounded-lg border-2">
              <span className="text-sm font-medium">My Account</span>
              <UserButton />
            </div>
          </>
        ) : (
          <>
            <button onClick={() => openSignIn()} style={ombre(0, 2)} className="px-4 py-2 rounded-lg text-sm font-semibold border-2 hover:brightness-110 transition">
              Log In
            </button>
            <button onClick={() => openSignUp()} style={ombre(1, 2)} className="px-4 py-2 rounded-lg text-sm font-semibold border-2 hover:brightness-110 transition">
              Create Account
            </button>
          </>
        )}
      </div>

      {/* Verified explanation note */}
      <div className="mb-4 bg-[#C9A435] border-2 border-[#ab8b2d] rounded-xl px-5 py-4">
        <p className="text-sm text-[#2a1f17]"><span className="font-bold">✓ Verified for Accuracy</span> — Lessons marked Verified have completed a three-step accuracy review: AI generation, plus independent AI review by Perplexity AI (real-time web search with cited sources) and Claude Opus by Anthropic (advanced AI reasoning and knowledge). Reviewed by the Word Up team.</p>
      </div>

      {/* Preview banner for non-subscribers */}
      {!isSubscribed && (
        <div className="mb-4 bg-[#fbf5e3] border-2 border-[#e8d79f] rounded-xl px-5 py-3 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#5a4a3a]">You&apos;re browsing in preview mode</p>
            <p className="text-xs text-[#5a4a3a] mt-0.5">Open any lesson to see the first section. Subscribe to access all hunks, copy, print, and use lessons in sessions.</p>
          </div>
          <a href="/subscribe" style={ombre(1, 2)} className="shrink-0 border-2 px-4 py-2 rounded-lg text-sm font-bold hover:brightness-110 transition whitespace-nowrap">
            Subscribe $9.99/mo
          </a>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 bg-white border-4 border-gray-300 rounded-xl px-5 py-4">
        <div className="min-w-0">
          <Link href="/generate" style={ombre(0, 7)} className="inline-block border-2 px-4 py-2 rounded-lg text-sm font-semibold hover:brightness-110 transition mb-3">← Generate Lesson</Link>
          <h1 className="text-2xl font-bold text-gray-900">Saved Lessons</h1>
          <p className="text-sm text-gray-500 mt-0.5">{lessons.length} lesson{lessons.length !== 1 ? 's' : ''} saved</p>
          <p className="text-sm text-gray-500 font-medium mt-1 break-words">worduplessongenerator.com &nbsp;·&nbsp; wordups2c@gmail.com</p>
        </div>
        {/* Buttons flow in the website's colors, espresso → gold (lib/brandOmbre.ts). */}
        <div className="flex flex-col gap-2 w-full sm:w-auto sm:shrink-0">
          {[
            { href: '/generate', label: '+ New Lesson' },
            { href: '/submit', label: 'Submit a Lesson' },
            { href: '/type-to-talk/conversation', label: 'Tablet to Tablet' },
            { href: '/ocular-motor-games', label: '👀 Ocular Motor Games' },
            { href: '/motor-planning', label: '🖐️ Motor Planning Exercises' },
            { href: '/at-home', label: '🏠 At-Home Activities' },
            { href: '/calm', label: '🌿 Calm Corner' },
          ].map((b, i) => (
            <Link key={b.href} href={b.href} style={ombre(i, 7)}
              className="border-2 px-4 py-2 rounded-lg text-sm font-semibold hover:brightness-110 transition text-center">
              {b.label}
            </Link>
          ))}
          <button
            onClick={() => setShowSuggest(true)}
            style={ombre(6, 7)}
            className="border-2 px-4 py-2 rounded-lg text-sm font-semibold hover:brightness-110 transition text-center"
          >
            Suggest Edits
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="mb-4">
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search lessons…"
          className="w-full bg-white border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435]"
        />
      </div>

      {/* Filters */}
      <div className="flex gap-3 mb-6 flex-wrap">
        <select value={ageFilter} onChange={e => setAgeFilter(e.target.value)} style={ombre(2, 4)} className="border-2 rounded-lg px-3 py-2 text-sm font-semibold focus:outline-none cursor-pointer">
          {AGE_GROUPS.map(a => <option key={a}>{a}</option>)}
        </select>
        <select value={subjectFilter} onChange={e => setSubjectFilter(e.target.value)} style={ombre(3, 4)} className="border-2 rounded-lg px-3 py-2 text-sm font-semibold focus:outline-none cursor-pointer">
          {SUBJECTS.map(s => <option key={s}>{s}</option>)}
        </select>
        {(ageFilter !== 'All Ages' || subjectFilter !== 'All Subjects' || search) && (
          <button onClick={() => { setAgeFilter('All Ages'); setSubjectFilter('All Subjects'); setSearch('') }} className="text-sm text-gray-400 hover:text-gray-700 underline">
            Clear filters
          </button>
        )}
      </div>

      {lessons.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <p className="text-lg">No lessons yet.</p>
          <Link href="/generate" className="text-[#8a7060] text-sm hover:underline mt-2 inline-block">Generate your first lesson</Link>
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <p>No lessons match these filters.</p>
          <button onClick={() => { setAgeFilter('All Ages'); setSubjectFilter('All Subjects'); setSearch('') }} className="text-[#8a7060] text-sm hover:underline mt-2">Clear filters</button>
        </div>
      ) : (
        <ul className="space-y-3">
          {filtered.map(lesson => (
            <li key={lesson.id}>
              <Link href={`/lessons/${lesson.id}`} className="block bg-white border-4 border-gray-300 rounded-xl px-5 py-4 hover:border-[#C9A435] hover:shadow-md transition-all">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-medium text-gray-900">{lesson.title}</span>
                  {lesson.verified && (
                    <span className="inline-flex items-center gap-1 bg-[#C9A435] border border-[#ab8b2d] text-[#2a1f17] text-[10px] font-semibold px-2 py-0.5 rounded-full">✓ Verified</span>
                  )}
                  {hasBook.has(lesson.id) && (
                    <span className="inline-flex items-center gap-1 bg-[#C9A435] border border-[#ab8b2d] text-[#2a1f17] text-[10px] font-semibold px-2 py-0.5 rounded-full">📖 Flip book inside</span>
                  )}
                </div>
                <div className="text-sm text-gray-500 mt-0.5 flex gap-2 flex-wrap items-center">
                  <span className="font-semibold text-[#8a7060]">#{lessonNumbers[lesson.id]}</span>
                  <span>·</span>
                  <span>{lesson.ageGroup}</span>
                  <span>·</span>
                  <span>{detectSubject(lesson)}</span>
                  <span>·</span>
                  <span>{new Date(lesson.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' })}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
