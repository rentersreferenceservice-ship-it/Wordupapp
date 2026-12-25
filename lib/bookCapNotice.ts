import { clerkClient } from '@clerk/nextjs/server'
import { Resend } from 'resend'

const OWNER = 'user_3CDvdqpvQ2gtVYzPEzJZuleRX9p'

/** Tells the owner (by email) that families' lessons hit this month's picture cap. */
export async function notifyFamilyCapReached(cap: number, books: number): Promise<void> {
  if (!process.env.RESEND_API_KEY) return
  const clerk = await clerkClient()
  const user = await clerk.users.getUser(OWNER)
  const to = user.primaryEmailAddress?.emailAddress ?? user.emailAddresses[0]?.emailAddress
  if (!to) return
  const month = new Date().toLocaleDateString('en-US', { month: 'long', timeZone: 'America/New_York' })
  const origin = process.env.NEXT_PUBLIC_APP_URL ?? 'https://wordups2c.com'
  const text = `Hi Melody,

Families' lessons have reached this month's $${cap} cap for drawn pictures and flip books (${books} books so far in ${month}).

From now until the 1st, new lessons made by families keep the free photos. Your own lessons still get drawn pictures as always.

To raise the cap for this month, open your dashboard: ${origin}/practitioner/dashboard

Word Up`
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: 'Word Up <noreply@worduplessongenerator.com>',
    to: [to],
    subject: `Families' lesson pictures reached the $${cap} cap for ${month}`,
    text,
  })
  if (error) throw new Error(error.message)
}
