import { auth } from '@clerk/nextjs/server'
import { canUpload, getValidAccessToken } from '@/lib/youtubeTokens'

export const dynamic = 'force-dynamic'

// A short-lived YouTube token for the uploader page, which sends each video
// straight from the tablet to YouTube (big files never pass through Word Up).
export async function GET() {
  const { userId } = await auth()
  if (!userId) return Response.json({ error: 'Not logged in' }, { status: 401 })
  const token = await getValidAccessToken(userId)
  if (!token) return Response.json({ error: 'Connect YouTube first (dashboard → Connect YouTube).', reconnect: true }, { status: 400 })
  if (!(await canUpload(token))) return Response.json({ error: 'Please reconnect YouTube once so Word Up can upload videos (dashboard → YouTube → Disconnect, then Connect).', reconnect: true }, { status: 400 })
  return Response.json({ accessToken: token })
}
