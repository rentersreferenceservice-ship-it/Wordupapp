import type { Metadata } from 'next'
import DonateBanner from '@/app/components/DonateBanner'
import TabletConnectionProvider from '@/app/components/TabletConnectionProvider'
import MotorPlanningLibrary from './MotorPlanningLibrary'
import { hasFullAccess } from '@/lib/access'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Motor Planning Exercises | Word Up',
  description: 'Upper-body motor planning exercises for spellers — torso, shoulder, arm, wrist and pointer finger — plus a pre-session warm-up and Reach & Poke.',
  alternates: { canonical: '/motor-planning' },
}

export default async function MotorPlanningPage() {
  const fullAccess = await hasFullAccess()
  // relative z-10 + white: sit above the site's fixed background lettering
  return (
    <main className="relative z-10 min-h-screen bg-white px-4 py-8">
      <div className="max-w-3xl mx-auto">
        <h1 className="text-2xl font-bold text-gray-900">🖐️ Motor Planning Exercises</h1>
        <p className="text-sm text-gray-600 mt-1 mb-5">
          Upper-body exercises for pointing to letters, working from the middle out: a steady torso and shoulder let the arm reach
          with control, so the wrist stays steady and the pointer finger can work on its own. Almost everything can be done seated.
        </p>
        <DonateBanner className="mb-5" />
        <TabletConnectionProvider>
          <MotorPlanningLibrary fullAccess={fullAccess} />
        </TabletConnectionProvider>
      </div>
    </main>
  )
}
