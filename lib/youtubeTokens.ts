import { getSupabase } from './supabase'

/** The practitioner's YouTube access token, refreshed when it's about to expire. */
export async function getValidAccessToken(practitionerId: string): Promise<string | null> {
  const { data } = await getSupabase()
    .from('practitioner_youtube_tokens')
    .select('access_token, refresh_token, expires_at')
    .eq('practitioner_id', practitionerId)
    .single()
  if (!data) return null
  if (data.expires_at && data.expires_at < Date.now() + 60_000) {
    if (!data.refresh_token) return null
    const refreshRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: googleClientId(),
        client_secret: googleClientSecret(),
        refresh_token: data.refresh_token,
        grant_type: 'refresh_token',
      }),
    })
    if (!refreshRes.ok) return null
    const newTokens = await refreshRes.json()
    await getSupabase().from('practitioner_youtube_tokens').update({
      access_token: newTokens.access_token,
      expires_at: Date.now() + newTokens.expires_in * 1000,
    }).eq('practitioner_id', practitionerId)
    return newTokens.access_token
  }
  return data.access_token
}

/** Whether the connection includes permission to upload videos. */
export async function canUpload(accessToken: string): Promise<boolean> {
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`)
  if (!res.ok) return false
  const info = await res.json().catch(() => ({}))
  return String(info.scope ?? '').includes('youtube.upload')
}

/** The Google Client ID, cleaned up — pasting it through an email can turn it
 *  into a link ("http://…/"), which Google rejects as an unknown client. */
export function googleClientId(): string {
  return (process.env.GOOGLE_CLIENT_ID ?? '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '')
}
export function googleClientSecret(): string {
  return (process.env.GOOGLE_CLIENT_SECRET ?? '').trim()
}
