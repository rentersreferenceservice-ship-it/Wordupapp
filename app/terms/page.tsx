import type { Metadata } from 'next'
import PublicNav from '../components/PublicNav'
import PublicFooter from '../components/PublicFooter'

export const metadata: Metadata = {
  title: 'Terms of Service | Word Up',
  description: 'The terms for using Word Up.',
}

const H = ({ children }: { children: React.ReactNode }) => <h2 className="text-xl font-bold text-[#2a1f17] mt-8 mb-2">{children}</h2>

export default function TermsPage() {
  return (
    <>
      <PublicNav />
      <main className="relative z-10 bg-[#fdf9f4] px-6 py-12">
        <article className="max-w-3xl mx-auto text-[#2a1f17] leading-relaxed">
          <h1 className="text-3xl font-bold mb-1">Terms of Service</h1>
          <p className="text-sm text-[#8a7060] mb-6">Word Up, LLC · Last updated December 11, 2026</p>

          <p>These terms apply to Word Up&apos;s websites and tools at worduplessongenerator.com and wordups2c.com (the &ldquo;Service&rdquo;). By using the Service you agree to them.</p>

          <H>Using Word Up</H>
          <ul className="list-disc pl-6 space-y-1">
            <li>Use the Service lawfully and respectfully, and keep your sign-in details private.</li>
            <li>Practitioners are responsible for the student information they enter and for having permission from families to keep it.</li>
            <li>Don&apos;t misuse the Service — for example by trying to access other people&apos;s information or disrupting it.</li>
          </ul>

          <H>Lessons and AI-generated content</H>
          <p>Many lessons, pictures and books are created with AI and reviewed for accuracy, but may still contain mistakes. Please use your professional judgment; lessons marked Verified have had an additional accuracy review.</p>

          <H>Your content</H>
          <p>You keep ownership of what you create and upload. You give Word Up permission to store and display it as needed to provide the Service to you and, for lessons you make public, to other users of the public library.</p>

          <H>Connected services</H>
          <p>If you connect YouTube, Word Up uploads only the videos you choose, as unlisted videos on your own channel, and your use of YouTube is also subject to the <a className="underline" href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">YouTube Terms of Service</a>. See our <a className="underline" href="/privacy">Privacy Policy</a> for how this data is handled.</p>

          <H>Subscriptions</H>
          <p>Paid features are billed through Stripe as described when you subscribe. You can cancel at any time; access continues until the end of the paid period.</p>

          <H>No medical advice</H>
          <p>Word Up provides educational and communication tools. It is not medical, therapeutic or legal advice.</p>

          <H>Changes and availability</H>
          <p>We may update the Service and these terms. We aim to keep Word Up available but can&apos;t guarantee it will always be uninterrupted.</p>

          <H>Limitation of liability</H>
          <p>To the extent the law allows, Word Up is provided &ldquo;as is&rdquo;, and Word Up, LLC is not liable for indirect or consequential losses arising from its use.</p>

          <H>Contact</H>
          <p><a className="underline" href="mailto:wordups2c@gmail.com">wordups2c@gmail.com</a></p>
        </article>
      </main>
      <PublicFooter />
    </>
  )
}
