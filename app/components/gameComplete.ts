'use client'

import { createContext, useContext, useEffect } from 'react'

// Lets a game tell its parent (the level runner) "this level is done".
// Every game shows a <Done> message exactly when it's finished, so Done
// calls this once when it appears.
export const GameCompleteContext = createContext<(() => void) | null>(null)

// Which game and level is being played — set by BrainBreakGame (the game's
// type) and LevelRunner (the ladder's game and level number).
export const GameInfoContext = createContext<{ game: string; level?: number } | null>(null)

export interface GameResult { game: string; level?: number; score?: number; total?: number }

// Where finished games get saved for the speller's progress page: provided
// by the session screen, the speller's tablet and the family games page.
// Elsewhere (e.g. the practitioner trying a game) nothing is saved.
export const GameResultContext = createContext<((r: GameResult) => void) | null>(null)

export function useSignalComplete(score?: { score: number; total: number }) {
  const onComplete = useContext(GameCompleteContext)
  const info = useContext(GameInfoContext)
  const report = useContext(GameResultContext)
  useEffect(() => {
    onComplete?.()
    if (report && info) report({ ...info, ...(score ?? {}) })
    // Once, when the game's Done message first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

/** Sends a finished game to the given endpoint; never interrupts play. */
export function postGameResult(url: string, body: Record<string, unknown>) {
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).catch(() => {})
}

// Where a finished coloring page is saved — attached to the current session
// (its transcript pictures). Provided by the session screen and the speller's
// paired tablet; elsewhere finished pages aren't saved.
export const ArtworkContext = createContext<((picture: Blob) => Promise<boolean>) | null>(null)
