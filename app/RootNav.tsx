'use client'
import { usePathname } from 'next/navigation'
import { UserButton, useUser, useClerk } from '@clerk/nextjs'

export default function RootNav() {
  const pathname = usePathname()
  const { isSignedIn } = useUser()
  const { openSignIn, openSignUp } = useClerk()

  if (pathname.startsWith('/practitioner')) return null
  if (pathname.startsWith('/join')) return null
  if (pathname.startsWith('/invoice')) return null
  if (pathname.startsWith('/lessons')) return null
  if (pathname.startsWith('/books')) return null
  if (pathname.startsWith('/games')) return null
  if (pathname.startsWith('/intake')) return null
  if (pathname.startsWith('/observe')) return null
  if (pathname.startsWith('/type-to-talk')) return null
  // Marketing pages use PublicNav instead
  if (pathname === '/') return null
  if (pathname.startsWith('/about')) return null
  if (pathname.startsWith('/contact')) return null
  if (pathname.startsWith('/privacy')) return null
  if (pathname.startsWith('/terms')) return null
  if (pathname.startsWith('/practice-tools')) return null
  if (pathname.startsWith('/practitioner-services')) return null
  if (pathname.startsWith('/parent-resources')) return null
  if (pathname.startsWith('/practitioner-minute')) return null
  if (pathname.startsWith('/lesson-generator')) return null
  if (pathname.startsWith('/our-practice')) return null

  return (
    <div className="relative z-20 flex flex-wrap justify-end items-center gap-2 px-4 py-3 print:hidden">
      {!isSignedIn && (
        <>
          <a
            href="/donate"
            className="bg-[#C9A435] text-gray-900 px-5 py-2 rounded-lg text-base font-black border-2 border-[#ab8b2d] shadow-md hover:brightness-110 transition"
          >
            💛 Donate
          </a>
          <button
            onClick={() => openSignIn()}
            className="bg-white text-gray-900 px-4 py-2 rounded-lg text-sm font-medium border-2 border-gray-900 hover:bg-gray-100 transition-colors"
          >
            Log In
          </button>
          <button
            onClick={() => openSignUp()}
            className="bg-white text-gray-900 px-4 py-2 rounded-lg text-sm font-medium border-2 border-gray-900 hover:bg-gray-100 transition-colors"
          >
            Create Account
          </button>
        </>
      )}

      {isSignedIn && (
        <>
<a
            href="/donate"
            className="bg-[#C9A435] text-gray-900 px-5 py-2 rounded-lg text-base font-black border-2 border-[#ab8b2d] shadow-md hover:brightness-110 transition"
          >
            💛 Donate
          </a>
          <div className="flex items-center gap-2 bg-white text-gray-900 px-4 py-2 rounded-lg border-2 border-gray-900">
            <span className="text-sm font-medium">My Account</span>
            <UserButton />
          </div>
        </>
      )}
    </div>
  )
}
