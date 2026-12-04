'use client'

import { useEffect, useRef } from 'react'
import { ombre } from '@/lib/brandOmbre'

// Colors every button and link inside it in the website's espresso → gold
// flow, in the order they appear — even buttons that come from separate
// components with their own colors. Pop-up windows (fixed overlays) opened
// by those buttons are left alone. Re-applies when buttons change.
export default function OmbreRow({ children, selector = 'a, button' }: { children: React.ReactNode; selector?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = ref.current
    if (!root) return
    const paint = () => {
      const items = [...root.querySelectorAll<HTMLElement>(selector)]
        .filter(el => !el.closest('.fixed') && !el.closest('[data-no-ombre]'))
      items.forEach((el, i) => {
        const s = ombre(i, items.length)
        el.style.setProperty('background-color', s.backgroundColor, 'important')
        el.style.setProperty('color', s.color, 'important')
        el.style.setProperty('border-color', s.borderColor, 'important')
        el.style.setProperty('border-width', '2px', 'important')
        el.style.setProperty('border-style', 'solid', 'important')
        el.style.setProperty('font-weight', '600', 'important')
        el.classList.add('ombre-item')
      })
    }
    paint()
    const obs = new MutationObserver(() => paint())
    obs.observe(root, { childList: true, subtree: true })
    return () => obs.disconnect()
  }, [selector])
  return <div ref={ref} style={{ display: 'contents' }}>{children}</div>
}
