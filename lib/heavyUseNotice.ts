import { clerkClient } from '@clerk/nextjs/server'
import { Resend } from 'resend'

const OWNER = 'user_3CDvdqpvQ2gtVYzPEzJZuleRX9p'

/** Emails the owner (once, when it happens) that an account passed 20 lessons + prints this month. */
export async function notifyHeavyUse(userId: string, total: number): Promise<void> {
  if (!process.env.RESEND_API_KEY || userId === OWNER) return
  const clerk = await clerkClient()
  const [owner, user] = await Promise.all([clerk.users.getUser(OWNER), clerk.users.getUser(userId).catch(() => null)])
  const to = owner.primaryEmailAddress?.emailAddress ?? owner.emailAddresses[0]?.emailAddress
  if (!to) return
  const who = user ? [user.firstName, user.lastName].filter(Boolean).join(' ') || 'No name given' : 'Unknown account'
  const email = user?.primaryEmailAddress?.emailAddress ?? user?.emailAddresses[0]?.emailAddress ?? '—'
  const month = new Date().toLocaleDateString('en-US', { month: 'long', timeZone: 'America/New_York' })
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: 'Word Up <noreply@worduplessongenerator.com>',
    to: [to],
    subject: `Word Up: ${who} has made ${total} lessons and prints in ${month}`,
    text: `Hi Melody,

Just letting you know: this account has now made ${total} lessons and prints in ${month}.

Name: ${who}
Email: ${email}

Nothing has been blocked — there's no limit right now. You'll get this note once per person per month. Counts start fresh on the 1st.

Word Up`,
  })
  if (error) throw new Error(error.message)
}
