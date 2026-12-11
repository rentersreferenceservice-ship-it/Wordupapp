import { auth } from '@clerk/nextjs/server'
import { getValidAccessToken } from '@/lib/youtubeTokens'

export const dynamic = 'force-dynamic'


export async function GET() {
  const { userId } = await auth()
  if (!userId) return Response.json({ error: 'Not logged in' }, { status: 401 })

  const accessToken = await getValidAccessToken(userId)
  if (!accessToken) return Response.json({ error: 'YouTube not connected', notConnected: true }, { status: 200 })

  // Get the uploads playlist ID from the user's channel
  const channelRes = await fetch(
    'https://www.googleapis.com/youtube/v3/channels?part=contentDetails&mine=true',
    { headers: { Authorization: `Bearer ${accessToken}` } }
  )
  if (!channelRes.ok) return Response.json({ error: 'Failed to fetch channel' }, { status: 502 })
  const channelData = await channelRes.json()
  const uploadsId = channelData.items?.[0]?.contentDetails?.relatedPlaylists?.uploads
  if (!uploadsId) return Response.json({ videos: [] })

  // Fetch up to 50 videos from uploads playlist (includes unlisted)
  const playlistRes = await fetch(
    `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${uploadsId}&maxResults=50`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  )
  if (!playlistRes.ok) return Response.json({ error: 'Failed to fetch videos' }, { status: 502 })
  const playlistData = await playlistRes.json()

  const videos = (playlistData.items ?? []).map((item: {
    snippet: {
      resourceId: { videoId: string }
      title: string
      thumbnails?: { default?: { url: string } }
      publishedAt: string
    }
  }) => ({
    id: item.snippet.resourceId.videoId,
    title: item.snippet.title,
    thumbnail: item.snippet.thumbnails?.default?.url ?? '',
    publishedAt: item.snippet.publishedAt,
  }))

  return Response.json({ videos })
}
