'use client'

import { track } from '@/lib/track'
import DonateBanner from '@/app/components/DonateBanner'
import { useState, useEffect } from 'react'
import { STORY_CHOICES } from '@/app/components/storyChoices'
import { ombre } from '@/lib/brandOmbre'
import { useRouter } from 'next/navigation'
import { useUser, SignUpButton } from '@clerk/nextjs'
import ManageSubscriptionButton from '../ManageSubscriptionButton'
import type { Lesson } from '@/lib/types'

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

export default function GeneratePage() {
  const router = useRouter()
  const { isSignedIn, user } = useUser()
  // Word Up's own account can ask for a flip book with a public lesson.
  const isAdmin = user?.id === 'user_3CDvdqpvQ2gtVYzPEzJZuleRX9p'
  const [makeBook, setMakeBook] = useState(false)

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
  const [kind, setKind] = useState<'factual' | 'story'>('factual')
  const [storyTypes, setStoryTypes] = useState<string[]>(['rhyming'])
  const [storyOther, setStoryOther] = useState('')
  const [storyIdea, setStoryIdea] = useState('')
  function toggleStoryType(v: string) {
    setStoryTypes(prev => prev.includes(v) ? prev.filter(x => x !== v) : [...prev, v].slice(-2))
  }
  const [email, setEmail] = useState('')
  const [referral, setReferral] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [showSubscribe, setShowSubscribe] = useState(false)
  const [showLimitReached, setShowLimitReached] = useState(false)

  useEffect(() => {
    const saved = sessionStorage.getItem('wordupEmail')
    if (saved) setEmail(saved)
  }, [])

  function toggleStyle(value: string) {
    setStyles(prev =>
      prev.includes(value)
        ? prev.length === 1 ? prev : prev.filter(s => s !== value)
        : [...prev, value].slice(-2) // at most 2 tones — more made lessons repetitive
    )
  }

  async function handleGenerate() {
    if (!topic.trim()) {
      setError('Please enter a topic.')
      return
    }
    if (!isSignedIn) {
      if (!email.trim()) {
        setError('Please enter your email address to generate a free lesson.')
        return
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setError('Please enter a valid email address.')
        return
      }
    }

    setError('')
    setLoading(true)
    try {
      const body: Record<string, unknown> = kind === 'story'
        ? { topic, ageGroup, story: { types: storyTypes, other: storyOther, idea: storyIdea } }
        : { topic, ageGroup, style: styles, genre: genres }
      if (!isSignedIn) body.email = email.trim().toLowerCase()

      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })

      if (!res.ok) {
        const data = await res.json()
        if (data.error === 'SIGNUP_REQUIRED') {
          // Pay what you can: more lessons with a free account.
          setShowSubscribe(true)
          return
        }
        if (data.error === 'SUBSCRIBE_REQUIRED') {
          router.push('/subscribe')
          return
        }
        if (data.error === 'LESSON_LIMIT_REACHED') {
          track('lesson_limit')
          setShowLimitReached(true)
          return
        }
        throw new Error(data.error || 'Generation failed')
      }

      const lesson: Lesson = await res.json()
      track('free_lesson', kind === 'story' ? 'story' : undefined)
      if (!isSignedIn) sessionStorage.setItem('wordupEmail', email.trim().toLowerCase())
      if (isAdmin && makeBook) sessionStorage.setItem(`makebook_${lesson.id}`, '1')
      router.push(`/lessons/${lesson.id}`)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4 py-8">
      {isSignedIn && (
        <div style={ombre(0, 2)} className="w-full max-w-lg mb-3 text-sm rounded-xl px-4 py-2.5 flex items-center justify-between">
          <ManageSubscriptionButton className="text-white/80 hover:text-white text-xs underline underline-offset-2" />
          <a href="/practitioner/dashboard" className="font-semibold underline hover:no-underline">Go to Dashboard →</a>
        </div>
      )}
      <div className="w-full max-w-lg bg-white/90 backdrop-blur-sm rounded-3xl shadow-xl p-8">
        {loading ? (
          <div className="text-center py-10">
            <img src="/word_up_clean.jpeg" alt="Word Up Logo" className="mx-auto mb-6" style={{ width: 160 }} />
            <div className="flex justify-center mb-4">
              <div className="w-8 h-8 border-4 border-[#e8d79f] border-t-blue-600 rounded-full animate-spin" />
            </div>
            <p className="text-gray-700 font-semibold text-sm">Generating your lesson…</p>
            <p className="text-gray-400 text-xs mt-1">This usually takes about a minute. Please wait.</p>
          </div>
        ) : (
        <>
        <div className="text-center mb-6">
          <img src="/word_up_clean.jpeg" alt="Word Up Logo" className="mx-auto mb-1" style={{ width: 220 }} />
          <p className="text-gray-500 text-sm">Letterboard Lesson Generator</p>
          <p className="text-gray-500 text-sm mt-0.5 font-medium">worduplessongenerator.com</p>
          <p className="text-gray-500 text-sm font-medium">wordups2c@gmail.com</p>
        </div>

        <DonateBanner className="mb-3" />
        {!isSignedIn && (
          <div className="bg-[#fbf5e3] border border-[#e8d79f] rounded-xl px-5 py-4 text-center mb-3">
            <p className="text-sm font-semibold text-[#5a4a3a]">Make 2 lessons with just your email. Create a free account to make more.</p>
            <p className="text-xs text-[#8a7060] mt-0.5">Word Up is free for families. If it helps you, <a href="/donate" className="underline font-semibold">give what you can</a> 💛</p>
          </div>
        )}
        <div className="text-center mb-5">
          <a
            href="/lessons"
            style={ombre(0, 2)}
            className="inline-block border-2 px-6 py-2.5 rounded-xl text-sm font-bold hover:brightness-110 transition shadow-sm"
          >
            📚 View Lesson Library
          </a>
        </div>

        {showSubscribe && (
          <div className="bg-[#fbf5e3] border border-[#e8d79f] rounded-xl p-5 mb-4">
            <p className="font-semibold text-gray-800 mb-1 text-center">Create a free account to keep making lessons</p>
            <p className="text-sm text-gray-600 mb-4 text-center">It&apos;s free, with up to 20 new lessons a month (print as many as you like). Word Up runs on donations, so if it helps you, <a href="/donate" className="underline font-semibold">give what you can</a> 💛</p>
            <div className="mb-4">
              <label className="block text-xs font-medium text-gray-600 mb-1">How did you hear about us? <span className="text-gray-400">(optional)</span></label>
              <input
                type="text"
                value={referral}
                onChange={e => setReferral(e.target.value)}
                placeholder="e.g. a practitioner's name, community room, social media…"
                className="w-full border border-[#e8d79f] rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435] bg-white"
              />
            </div>
            <div className="text-center">
              {isSignedIn ? (
                <a href="/donate" style={ombre(1, 2)} className="inline-block border-2 px-5 py-2 rounded-lg text-sm font-bold hover:brightness-110 transition">💛 Donate what you can</a>
              ) : (
                <SignUpButton>
                  <button style={ombre(1, 2)} className="border-2 px-5 py-2 rounded-lg text-sm font-bold hover:brightness-110 transition">
                    Create a Free Account
                  </button>
                </SignUpButton>
              )}
            </div>
          </div>
        )}

        {showLimitReached && (
          <div className="bg-red-50 border border-red-300 rounded-xl p-5 text-center mb-4">
            <p className="font-semibold text-gray-800 mb-1">Monthly limit reached</p>
            <p className="text-sm text-gray-600">You&apos;ve made 20 new lessons this month, the monthly limit. It starts fresh on the 1st. You can still open and print every lesson. Need more? Email wordups2c@gmail.com.</p>
          </div>
        )}

        <div className="space-y-5">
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
                  onClick={() => toggleStyle(t.value)}
                  disabled={loading}
                />
              ))}
            </div>
          </div>

          </>)}

          {isAdmin && (
            <label className="flex items-start gap-3 cursor-pointer select-none">
              <input type="checkbox" checked={makeBook} onChange={e => setMakeBook(e.target.checked)} disabled={loading} className="mt-1 w-5 h-5 accent-[#2a1f17]" />
              <span>
                <span className="block text-sm font-medium text-gray-700">📖 Also make a flip book</span>
                <span className="block text-xs text-gray-400">Only you see this. After the lesson is made, one tap writes and draws the book; it stays private until you share it.</span>
              </span>
            </label>
          )}

          {!isSignedIn && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Your Email <span className="text-gray-400 font-normal">(required for free access)</span>
              </label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A435]"
                disabled={loading}
              />
            </div>
          )}

          {error && <p className="text-red-600 text-sm">{error}</p>}

          <button
            onClick={handleGenerate}
            disabled={loading}
            style={ombre(1, 2)}
            className="w-full border-2 py-3 rounded-lg font-bold text-sm hover:brightness-110 disabled:opacity-60 disabled:cursor-not-allowed transition"
          >
            Generate Lesson
          </button>
        </div>

        <div className="text-center mt-4">
          <a href="/submit" className="text-sm text-[#8a7060] hover:underline">Submit a lesson</a>
        </div>
        </>
        )}
      </div>
    </main>
  )
}
