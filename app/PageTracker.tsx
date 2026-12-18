'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { track } from '@/lib/track'

// Counts each page someone opens (anonymously) for the Traffic page.
export default function PageTracker() {
  const pathname = usePathname()
  useEffect(() => { if (pathname && !pathname.startsWith('/api')) track('page') }, [pathname])
  return null
}
