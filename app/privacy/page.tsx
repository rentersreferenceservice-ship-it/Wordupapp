import type { Metadata } from 'next'
import PublicNav from '../components/PublicNav'
import PublicFooter from '../components/PublicFooter'

export const metadata: Metadata = {
  title: 'Privacy Policy | Word Up',
  description: 'How Word Up collects, uses and protects information.',
}

const H = ({ children }: { children: React.ReactNode }) => <h2 className="text-xl font-bold text-[#2a1f17] mt-8 mb-2">{children}</h2>

export default function PrivacyPage() {
  return (
    <>
      <PublicNav />
      <main className="relative z-10 bg-[#fdf9f4] px-6 py-12">
        <article className="max-w-3xl mx-auto text-[#2a1f17] leading-relaxed">
          <h1 className="text-3xl font-bold mb-1">Privacy Policy</h1>
          <p className="text-sm text-[#8a7060] mb-6">Word Up, LLC · Last updated December 11, 2026</p>

          <p>Word Up, LLC (&ldquo;Word Up&rdquo;, &ldquo;we&rdquo;) provides letterboard lessons, a lesson generator, communication tools and practitioner tools at worduplessongenerator.com and wordups2c.com. This policy explains what information we collect, how we use it, and the choices you have.</p>

          <H>Information we collect</H>
          <ul className="list-disc pl-6 space-y-1">
            <li><b>Account information</b> — your name and email address when you create an account (sign-in is handled by Clerk).</li>
            <li><b>Information practitioners enter</b> — student and family details, session notes, transcripts, invoices, intake forms, and similar records a practitioner keeps in their dashboard.</li>
            <li><b>Content you create</b> — lessons, flip books, game progress, coloring pages and messages written in Type to Talk.</li>
            <li><b>Payment information</b> — subscriptions are processed by Stripe; we do not store card numbers.</li>
            <li><b>Basic usage data</b> — standard technical information such as pages visited, used to keep the service working.</li>
          </ul>

          <H>How we use information</H>
          <p>We use information only to provide and improve Word Up: to show your lessons and records, run sessions, prepare transcripts and invoices, send emails you ask us to send, and support you. We do <b>not</b> sell personal information, and we do not use it for advertising.</p>

          <H>YouTube and Google account data</H>
          <p>Practitioners can choose to connect a YouTube channel. Word Up uses the YouTube API Services to:</p>
          <ul className="list-disc pl-6 space-y-1">
            <li><b>view</b> the practitioner&apos;s own uploaded videos, so a session video can be selected and attached to a session transcript; and</li>
            <li><b>upload</b> session videos that the practitioner chooses, as <b>unlisted</b> videos on the practitioner&apos;s own channel.</li>
          </ul>
          <p className="mt-2">We store the connection token only to perform these actions for the practitioner. We do not upload anything the practitioner has not chosen, do not change or delete existing videos, and do not share YouTube or Google data with anyone. Word Up&apos;s use of information received from Google APIs adheres to the <a className="underline" href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>, including the Limited Use requirements. By connecting YouTube you also agree to the <a className="underline" href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">YouTube Terms of Service</a>; Google&apos;s handling of data is described in the <a className="underline" href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google Privacy Policy</a>. You can disconnect at any time on the Upload session videos page, and revoke access at <a className="underline" href="https://myaccount.google.com/permissions" target="_blank" rel="noopener noreferrer">myaccount.google.com/permissions</a>.</p>

          <H>Service providers</H>
          <p>We use trusted providers to run Word Up, who process data only on our behalf: Vercel (hosting), Supabase (database and file storage), Clerk (sign-in), Stripe (payments), Resend (email), and AI services from Anthropic and OpenAI that help write lessons, convert notes and draw pictures. Information sent to AI services is used to produce the requested result.</p>

          <H>Children and students</H>
          <p>Student information is entered and managed by the practitioner or family responsible for that student. Families can ask their practitioner, or us, to see, correct or delete it.</p>

          <H>Keeping information safe</H>
          <p>Information is sent over encrypted connections and stored with access limited to the account it belongs to. No online service can promise perfect security, but we work to protect your information.</p>

          <H>Your choices</H>
          <p>You can view and update your information in your account, disconnect YouTube at any time, and ask us to delete your account and its data by emailing us.</p>

          <H>Contact</H>
          <p>Questions about this policy: <a className="underline" href="mailto:wordups2c@gmail.com">wordups2c@gmail.com</a></p>
        </article>
      </main>
      <PublicFooter />
    </>
  )
}
