'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

const NAV_LINKS = [
  { href: '/', label: 'Home' },
  { href: '/type-to-talk', label: 'Type to Talk' },
  { href: '/about', label: 'Our Philosophy' },
  { href: '/our-practice', label: 'Our Practice' },
  { href: '/practitioner-services', label: 'Services' },
  { href: '/parent-resources', label: 'Parent Resources' },
  { href: '/practice-tools', label: 'Practice Tools' },
  { href: '/reflections', label: 'Reflections' },
  { href: '/contact', label: 'Contact' },
]

export default function PublicNav() {
  const [open, setOpen] = useState(false)
  const pathname = usePathname()

  return (
    <header className="sticky top-0 z-50" style={{ background: '#fdf9f4', boxShadow: '0 1px 0 rgba(90,60,30,0.08)' }}>
      {/* Masthead — logo + name side by side */}
      <div className="flex items-center justify-center py-6 relative" style={{ borderBottom: '1px solid rgba(160,128,96,0.15)' }}>
        <Link href="/" className="flex items-center gap-5">
          <img src="/word_up_clean.jpeg" alt="Word Up" className="h-24 w-auto rounded-2xl shadow-lg" />
          <div>
            <p className="font-black leading-none tracking-[0.18em]"
              style={{ color: '#2a1f17', fontSize: 'clamp(1.8rem, 4vw, 2.8rem)' }}>
              WORD UP
            </p>
          </div>
        </Link>

        {/* Hamburger — mobile only */}
        <button
          onClick={() => setOpen(o => !o)}
          className="xl:hidden absolute right-5 p-2 text-xl"
          style={{ color: '#8a7060' }}
          aria-label="Toggle menu">
          {open ? '✕' : '☰'}
        </button>
      </div>

      {/* Donate strip — every public page */}
      <div className="flex items-center justify-center gap-3 flex-wrap px-4 py-2.5 text-center"
        style={{ background: 'linear-gradient(90deg, #2a1f17, #5a4a3a)', color: '#fdf9f4' }}>
        <p className="text-sm">Word Up is free for families. Donations help pay for the cost of running the site and storing the lessons you create.</p>
        <Link href="/donate" className="text-sm font-black px-5 py-1.5 rounded-full border-2 hover:brightness-110 whitespace-nowrap"
          style={{ background: '#C9A435', color: '#2a1f17', borderColor: '#ab8b2d' }}>
          💛 Donate
        </Link>
      </div>

      {/* Nav links row — desktop */}
      <nav className="hidden xl:flex items-center justify-center gap-7 py-3.5" style={{ background: '#fdf9f4' }}>
        {NAV_LINKS.map(l => (
          <Link key={l.href} href={l.href}
            className="text-sm transition-all whitespace-nowrap"
            style={pathname === l.href
              ? { color: '#C9A435', fontWeight: '700' }
              : { color: '#7a6a5a', fontWeight: '500' }}>
            {l.label}
          </Link>
        ))}
        <Link href="/practitioner/get-started"
          className="text-sm font-semibold px-4 py-2 rounded-full transition-all hover:opacity-90 whitespace-nowrap"
          style={{ background: '#C9A435', color: '#2a1f17' }}>
          Practitioner Portal
        </Link>
      </nav>

      {/* Mobile menu */}
      {open && (
        <div className="xl:hidden" style={{ borderTop: '1px solid rgba(160,128,96,0.15)', background: '#fdf9f4' }}>
          <div className="px-5 py-4 space-y-1">
            {NAV_LINKS.map(l => (
              <Link key={l.href} href={l.href}
                onClick={() => setOpen(false)}
                className="block px-4 py-3 rounded-xl text-sm transition-colors"
                style={pathname === l.href
                  ? { background: '#f0e8dc', color: '#C9A435', fontWeight: '700' }
                  : { color: '#5a4a3a', fontWeight: '500' }}>
                {l.label}
              </Link>
            ))}
          </div>
          <Link href="/practitioner/get-started"
            onClick={() => setOpen(false)}
            className="block mx-4 mt-2 px-4 py-3 rounded-xl text-sm text-center font-semibold transition-colors"
            style={{ background: '#C9A435', color: '#2a1f17' }}>
            Practitioner Portal
          </Link>
        </div>
      )}
    </header>
  )
}
