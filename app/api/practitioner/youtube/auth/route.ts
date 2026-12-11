import { auth } from '@clerk/nextjs/server'
import { googleClientId, googleClientSecret } from '@/lib/youtubeTokens'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Not logged in' }, { status: 401 })

  const clientId = googleClientId()
  if (!clientId) return NextResponse.json({ error: 'Google OAuth not configured' }, { status: 500 })

  // One fixed address, so it matches the redirect registered with Google.
  const redirectUri = `${process.env.NEXT_PUBLIC_APP_URL || 'https://www.worduplessongenerator.com'}/api/practitioner/youtube/callback`

  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.searchParams.set('client_id', clientId)
  url.searchParams.set('redirect_uri', redirectUri)
  url.searchParams.set('response_type', 'code')
  // Read (to pick session videos) and upload (the session video uploader).
  url.searchParams.set('scope', 'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube.upload')
  url.searchParams.set('access_type', 'offline')
  url.searchParams.set('prompt', 'consent')
  url.searchParams.set('state', userId)

  return NextResponse.redirect(url.toString())
}
