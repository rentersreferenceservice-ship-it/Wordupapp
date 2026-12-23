import Link from 'next/link'

// The donation ask shown across the site: espresso strip, gold button.
export default function DonateBanner({ className = '' }: { className?: string }) {
  return (
    <div
      className={`print:hidden rounded-xl px-5 py-4 flex items-center justify-between gap-4 flex-wrap shadow-md ${className}`}
      style={{ background: 'linear-gradient(90deg, #2a1f17, #5a4a3a)', color: '#fdf9f4' }}
    >
      <p className="text-sm sm:text-base leading-snug flex-1 min-w-[14rem]">
        <b>Word Up is free for families.</b> Donations help pay for the cost of running the site and storing the lessons you create.
      </p>
      <Link
        href="/donate"
        className="shrink-0 px-6 py-3 rounded-xl text-base font-black border-2 hover:brightness-110 transition shadow"
        style={{ background: '#C9A435', color: '#2a1f17', borderColor: '#ab8b2d' }}
      >
        💛 Donate
      </Link>
    </div>
  )
}
