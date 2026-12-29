import type { Metadata } from 'next'
import TabletConnectionProvider from '@/app/components/TabletConnectionProvider'
import DonateBanner from '@/app/components/DonateBanner'
import CalmLibrary from './CalmLibrary'

export const metadata: Metadata = {
  title: 'Calm Corner — Free Calming Tools for Spellers | Word Up',
  description: 'Free calming tools for when the senses get overloaded: an “I need…” picture board, a breathing buddy, rain and ocean sounds, a lava lamp, a snow globe, heavy-work body breaks and a lazy-8 trace.',
  alternates: { canonical: '/calm' },
}

// Calm Corner: tools for settling when a speller's sensory system is overloaded.
export default function CalmPage() {
  return (
    <main className="relative z-10 min-h-screen bg-white px-4 py-8">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-2xl font-bold text-gray-900">🌿 Calm Corner</h1>
        <p className="text-sm text-gray-600 mt-1 mb-5">
          For when everything feels like too much. Pick what helps — there are no scores and no timers. Every tool can be opened here or sent to the speller&apos;s tablet.
        </p>
        <DonateBanner className="mb-5" />
        <TabletConnectionProvider>
          <CalmLibrary />
        </TabletConnectionProvider>
      </div>
    </main>
  )
}
