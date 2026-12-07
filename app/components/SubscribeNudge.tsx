import Link from 'next/link'

// Shown to visitors without a subscription on the game pages: one game per
// category is free to try; the rest need a subscription.
export function SubscribeBanner({ freeName }: { freeName: string }) {
  return (
    <div className="mb-5 bg-[#C9A435] border-2 border-[#ab8b2d] rounded-xl px-5 py-4 flex items-center justify-between gap-4 flex-wrap">
      <p className="text-sm text-[#2a1f17]">
        <b>Try {freeName} free!</b> For additional games, please consider a subscription to the Word Up Lesson Generator.
      </p>
      <Link href="/subscribe" className="shrink-0 bg-[#2a1f17] text-[#fdf9f4] px-4 py-2 rounded-lg text-sm font-bold hover:bg-[#5a4a3a]">Subscribe</Link>
    </div>
  )
}

/** Stands in for a game's Play button when it's locked. */
export function LockedButton() {
  return (
    <Link href="/subscribe" title="For additional games, please consider a subscription to the Word Up Lesson Generator."
      className="inline-flex items-center gap-1.5 bg-[#f0ede8] text-[#5a4a3a] border-2 border-[#a08060] px-4 py-2 rounded-lg text-sm font-semibold hover:bg-[#fdf9f4]">
      🔒 Subscribe to play
    </Link>
  )
}
