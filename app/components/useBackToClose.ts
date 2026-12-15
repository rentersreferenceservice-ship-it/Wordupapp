'use client'

import { useEffect, useRef } from 'react'

// While an overlay (game, coloring page, video, picture) is open, the
// tablet's Back gesture/button closes just the overlay — instead of leaving
// the lesson page (which closes the whole window when it was opened fresh
// from a QR code). Works by adding one history step while it's open.
export function useBackToClose(onClose: () => void) {
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    // Keep the router's own state so going back stays on this same page.
    window.history.pushState({ ...(window.history.state ?? {}), wordupOverlay: true }, '')
    const onPop = () => closeRef.current()
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      // Closed with the Done button: just un-mark the step we added. Never
      // step back here: on a tablet that opened the page from a QR code,
      // going back can leave the page (closing the whole lesson window).
      // The leftover step points at this same page, so a later Back press
      // simply does nothing visible.
      const state = window.history.state
      if (state?.wordupOverlay) {
        const rest = { ...state }
        delete rest.wordupOverlay
        window.history.replaceState(rest, '')
      }
    }
  }, [])
}
