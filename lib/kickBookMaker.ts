import { after } from 'next/server'

// Starts the flip-book maker right away (instead of waiting for the hourly
// run), so a new lesson's drawn pictures are ready within minutes. The maker
// runs as its own request with its own time limit.
export function kickBookMaker(origin: string) {
  const secret = process.env.CRON_SECRET
  if (!secret) return
  after(async () => {
    await fetch(`${origin}/api/cron/make-books?kick=1`, {
      headers: { authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(10_000),
    }).catch(() => {})
  })
}
