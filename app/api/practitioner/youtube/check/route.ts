import { auth } from '@clerk/nextjs/server'
import { googleClientId, googleClientSecret } from '@/lib/youtubeTokens'

export const dynamic = 'force-dynamic'

// Setup check (Word Up's account only): shows the saved Google Client ID —
// which is not secret — and only whether the secret is set, never its value.
export async function GET() {
  const { userId } = await auth()
  if (userId !== 'user_3CDvdqpvQ2gtVYzPEzJZuleRX9p') return Response.json({ error: 'Not allowed' }, { status: 403 })
  const id = googleClientId()
  const secret = googleClientSecret()
  return Response.json({
    clientId: id,
    clientIdLength: id.length,
    clientIdHasSpaces: /\s/.test(id),
    clientIdLooksRight: /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(id),
    secretIsSet: secret.length > 0,
    secretHasSpaces: /\s/.test(secret),
  })
}
