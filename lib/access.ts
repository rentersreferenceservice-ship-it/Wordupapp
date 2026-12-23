import { auth } from '@clerk/nextjs/server'
import { getUserUsage } from './usageStore'
import { getPractitionerSubscription } from './practitionerStore'
import { PAY_WHAT_YOU_CAN } from './payWhatYouCan'

const ADMIN_USER_ID = 'user_3CDvdqpvQ2gtVYzPEzJZuleRX9p'

/** True for Word Up's account, paying families (incl. access codes) and
 *  practitioners with an active subscription. Everyone else gets the free
 *  sample (e.g. one game per category on the game pages). */
export async function hasFullAccess(): Promise<boolean> {
  if (PAY_WHAT_YOU_CAN) return true
  const { userId } = await auth()
  if (!userId) return false
  if (userId === ADMIN_USER_ID) return true
  const [usage, practSub] = await Promise.all([
    getUserUsage(userId).catch(() => null),
    getPractitionerSubscription(userId).catch(() => null),
  ])
  return (usage?.isSubscribed ?? false) || (practSub?.isActive ?? false)
}
