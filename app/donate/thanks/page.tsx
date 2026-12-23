import Link from 'next/link'

export const metadata = { title: 'Thank you | Word Up' }

export default function DonateThanksPage() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4">
      <div className="w-full max-w-md bg-white/90 backdrop-blur-sm rounded-3xl shadow-xl p-8 text-center">
        <div className="text-5xl mb-4">💛</div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Thank you!</h1>
        <p className="text-gray-600 mb-6">Your gift helps cover the cost of running Word Up, so it stays free for spellers and their families. Stripe will email you a receipt.</p>
        <div className="flex flex-col gap-2">
          <Link href="/lessons" className="bg-[#2a1f17] text-white px-6 py-3 rounded-lg font-medium text-sm hover:bg-[#5a4a3a]">Go to the lesson library</Link>
          <Link href="/ocular-motor-games" className="text-[#8a7060] underline text-sm">Play the games</Link>
        </div>
      </div>
    </main>
  )
}
