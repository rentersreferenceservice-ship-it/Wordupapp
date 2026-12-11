import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import UploadVideosClient from './UploadVideosClient'
import YouTubeConnect from '@/app/practitioner/dashboard/YouTubeConnect'
import { getSupabase } from '@/lib/supabase'
import { Suspense } from 'react'

export const dynamic = 'force-dynamic'

export default async function UploadVideosPage() {
  const { userId } = await auth()
  if (!userId) redirect('/practitioner/get-started')
  const { data: yt } = await getSupabase().from('practitioner_youtube_tokens').select('practitioner_id').eq('practitioner_id', userId).maybeSingle()
  return (
    <main className="min-h-screen px-4 sm:px-6 py-8 max-w-3xl mx-auto">
      <Link href="/practitioner/dashboard" className="text-sm text-[#8a7060] hover:underline mb-1 block">← Dashboard</Link>
      <h1 className="text-2xl font-bold text-gray-900">🎬 Upload session videos</h1>
      <p className="text-sm text-gray-500 mt-1 mb-6">Choose all of today&apos;s clips at once. Each one goes to your YouTube channel as <b>unlisted</b>, is attached to its session transcript, and — if you leave it ticked — its invoice is created and emailed to the funder.</p>
      <div className="mb-6"><Suspense><YouTubeConnect isConnected={!!yt} /></Suspense></div>
      <UploadVideosClient />
    </main>
  )
}
