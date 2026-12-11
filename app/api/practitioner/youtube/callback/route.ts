import { NextRequest, NextResponse } from 'next/server'
import { googleClientId, googleClientSecret } from '@/lib/youtubeTokens'
import { auth } from '@clerk/nextjs/server'
import { getSupabase } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const code = searchParams.get('code')
  // The signed-in practitioner (not just the returned state) owns the connection.
  const { userId: signedIn } = await auth()
  const userId = signedIn && searchParams.get('state') === signedIn ? signedIn : null
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://www.worduplessongenerator.com'

  if (!code || !userId) {
    return NextResponse.redirect(`${appUrl}/practitioner/upload-videos?yt=error`)
  }

  const redirectUri = `${appUrl}/api/practitioner/youtube/callback`

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: googleClientId(),
      client_secret: googleClientSecret(),
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  })

  if (!tokenRes.ok) {
    return NextResponse.redirect(`${appUrl}/practitioner/upload-videos?yt=error`)
  }

  const tokens = await tokenRes.json()

  await getSupabase().from('practitioner_youtube_tokens').upsert({
    practitioner_id: userId,
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token ?? null,
    expires_at: tokens.expires_in ? Date.now() + tokens.expires_in * 1000 : null,
  })

  return NextResponse.redirect(`${appUrl}/practitioner/upload-videos?yt=connected`)
}
