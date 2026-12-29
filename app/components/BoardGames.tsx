'use client'

import { useEffect, useMemo, useState } from 'react'
import { useSignalComplete } from './gameComplete'
import { playCorrect, playPop, playWin, playWrong } from './sounds'

// Checkers, Chess, Bingo and I Spy. Board games are played by tapping: tap a
// piece (its moves light up), then tap where it goes. Against a friend on the
// same screen, or against the computer (easy or a bit smarter).

function Done({ text, score }: { text: string; score?: { score: number; total: number } }) {
  useSignalComplete(score)
  useEffect(() => { playWin() }, [])
  return <p className="text-center text-2xl font-bold text-green-600 mt-4">{text}</p>
}
function Say({ children }: { children: React.ReactNode }) {
  return <p className="text-center text-lg font-semibold text-gray-800 mb-2">{children}</p>
}
const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]
function shuffle<T>(items: readonly T[]): T[] {
  const a = [...items]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}
export type Opponent = 'friend' | 'easy' | 'smart'
// n spots (in %) spread out so things don't sit on top of each other.
function spread(n: number, minDist: number): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = []
  for (let i = 0; i < n; i++) {
    let p = { x: 50, y: 50 }
    for (let t = 0; t < 120; t++) {
      p = { x: 8 + Math.random() * 84, y: 10 + Math.random() * 80 }
      if (pts.every(q => Math.hypot(q.x - p.x, q.y - p.y) >= minDist)) break
    }
    pts.push(p)
  }
  return pts
}

// ════════════════════════════════ CHECKERS ════════════════════════════════
// Board: 8x8 of null | { side: 'r' | 'b', king }. Red (the speller) starts at the bottom.
type CPiece = { side: 'r' | 'b'; king: boolean } | null
type CMove = { from: [number, number]; to: [number, number]; jump?: [number, number] }

export function startCheckers(): CPiece[][] {
  return Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) =>
    (r + c) % 2 === 1 && r < 3 ? { side: 'b' as const, king: false } : (r + c) % 2 === 1 && r > 4 ? { side: 'r' as const, king: false } : null))
}
export function checkerMoves(b: CPiece[][], side: 'r' | 'b', only?: [number, number]): CMove[] {
  const out: CMove[] = []
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const p = b[r][c]
    if (!p || p.side !== side || (only && (only[0] !== r || only[1] !== c))) continue
    const dirs = p.king ? [-1, 1] : [side === 'r' ? -1 : 1]
    for (const dr of dirs) for (const dc of [-1, 1]) {
      const r1 = r + dr, c1 = c + dc, r2 = r + 2 * dr, c2 = c + 2 * dc
      if (r1 < 0 || r1 > 7 || c1 < 0 || c1 > 7) continue
      if (!b[r1][c1]) { if (!only) out.push({ from: [r, c], to: [r1, c1] }) }
      else if (b[r1][c1]!.side !== side && r2 >= 0 && r2 <= 7 && c2 >= 0 && c2 <= 7 && !b[r2][c2]) out.push({ from: [r, c], to: [r2, c2], jump: [r1, c1] })
    }
  }
  return out
}
function applyChecker(b: CPiece[][], m: CMove): { board: CPiece[][]; kinged: boolean } {
  const n = b.map(row => [...row])
  const p = n[m.from[0]][m.from[1]]!
  n[m.from[0]][m.from[1]] = null
  if (m.jump) n[m.jump[0]][m.jump[1]] = null
  const kinged = !p.king && ((p.side === 'r' && m.to[0] === 0) || (p.side === 'b' && m.to[0] === 7))
  n[m.to[0]][m.to[1]] = { ...p, king: p.king || kinged }
  return { board: n, kinged }
}
function computerChecker(b: CPiece[][], level: Opponent, only?: [number, number]): CMove | null {
  const moves = checkerMoves(b, 'b', only)
  if (!moves.length) return null
  const jumps = moves.filter(m => m.jump)
  if (level === 'easy') return pick(jumps.length ? jumps : moves)
  // Smarter: take pieces, make kings, and don't step where red can jump right away.
  const score = (m: CMove) => {
    const { board, kinged } = applyChecker(b, m)
    const danger = checkerMoves(board, 'r').some(x => x.jump && x.jump[0] === m.to[0] && x.jump[1] === m.to[1])
    return (m.jump ? 10 : 0) + (kinged ? 6 : 0) - (danger ? 8 : 0) + Math.random()
  }
  return [...moves].sort((a, c) => score(c) - score(a))[0]
}

export function Checkers({ vs }: { vs: Opponent }) {
  const [board, setBoard] = useState(startCheckers)
  const [turn, setTurn] = useState<'r' | 'b'>('r')
  const [sel, setSel] = useState<[number, number] | null>(null)
  const [chain, setChain] = useState<[number, number] | null>(null) // piece mid multi-jump
  const moves = useMemo(() => checkerMoves(board, turn, chain ?? undefined), [board, turn, chain])
  const winner = !moves.length && !chain ? (turn === 'r' ? 'b' : 'r') : null

  function endTurn() { setChain(null); setSel(null); setTurn(t => (t === 'r' ? 'b' : 'r')) }
  function doMove(m: CMove) {
    const { board: nb, kinged } = applyChecker(board, m)
    m.jump ? playCorrect() : playPop()
    setBoard(nb)
    // After a jump, the same piece may keep jumping.
    if (m.jump && !kinged && checkerMoves(nb, turn, m.to).length) { setChain(m.to); setSel(m.to); return }
    setChain(null); setSel(null); setTurn(t => (t === 'r' ? 'b' : 'r'))
  }
  useEffect(() => {
    if (vs === 'friend' || turn !== 'b' || winner) return
    const t = setTimeout(() => {
      const m = computerChecker(board, vs, chain ?? undefined)
      if (m) doMove(m); else endTurn()
    }, 700)
    return () => clearTimeout(t)
  }) // eslint-disable-line react-hooks/exhaustive-deps

  function tap(r: number, c: number) {
    if (winner || (vs !== 'friend' && turn === 'b')) return
    const p = board[r][c]
    if (p && p.side === turn && !chain) { setSel([r, c]); return }
    const m = sel && moves.find(x => x.from[0] === sel[0] && x.from[1] === sel[1] && x.to[0] === r && x.to[1] === c)
    if (m) doMove(m)
  }
  if (winner) return <Done text={winner === 'r' ? '🎉 Red wins!' : vs === 'friend' ? '🎉 Black wins!' : '🤖 The computer won this time. Play again?'} />
  const targets = new Set(sel ? moves.filter(m => m.from[0] === sel[0] && m.from[1] === sel[1]).map(m => `${m.to[0]},${m.to[1]}`) : [])
  const movable = new Set(moves.map(m => `${m.from[0]},${m.from[1]}`))
  return (
    <div>
      <Say>{turn === 'r' ? '🔴 Red’s turn' : vs === 'friend' ? '⚫ Black’s turn' : '🤖 Computer is thinking…'} — tap a piece, then where it goes.</Say>
      {chain && turn === 'r' && <p className="text-center mb-2"><button type="button" onClick={endTurn} className="px-4 py-1.5 rounded-lg border-2 border-[#a08060] text-sm font-semibold">Done jumping</button></p>}
      <div className="grid grid-cols-8 max-w-[min(92vw,560px)] mx-auto border-4 border-[#5a4a3a] rounded-lg overflow-hidden">
        {board.map((row, r) => row.map((p, c) => {
          const dark = (r + c) % 2 === 1, k = `${r},${c}`
          const isSel = sel && sel[0] === r && sel[1] === c
          return (
            <button key={k} type="button" onClick={() => tap(r, c)} aria-label={`square ${r},${c}`}
              className={`aspect-square flex items-center justify-center relative ${dark ? 'bg-[#8a6a4a]' : 'bg-[#f0dcc0]'} ${isSel ? 'ring-4 ring-yellow-300 ring-inset' : ''}`}>
              {p && <span className={`w-[78%] h-[78%] rounded-full flex items-center justify-center text-xl sm:text-2xl font-bold border-4 shadow
                ${p.side === 'r' ? 'bg-red-600 border-red-800 text-yellow-200' : 'bg-gray-900 border-gray-600 text-yellow-300'}
                ${movable.has(k) && p.side === turn && !isSel ? 'ring-2 ring-white/70' : ''}`}>{p.king ? '♛' : ''}</span>}
              {targets.has(k) && <span className="absolute w-1/3 h-1/3 rounded-full bg-yellow-300/90" />}
            </button>
          )
        }))}
      </div>
    </div>
  )
}

// ═════════════════════════════════ CHESS ═════════════════════════════════
// Squares 0..63 (row 0 = black's back rank). Pieces: 'wK','bQ', etc.
type Sq = string | null
type Move = { from: number; to: number; promo?: boolean; castle?: 'k' | 'q'; ep?: boolean }
type ChessState = { b: Sq[]; turn: 'w' | 'b'; castle: { wk: boolean; wq: boolean; bk: boolean; bq: boolean }; ep: number | null }
const GLYPH: Record<string, string> = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' }
const VALUE: Record<string, number> = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 }

export function startChess(): ChessState {
  const back = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R']
  const b: Sq[] = Array(64).fill(null)
  back.forEach((t, i) => { b[i] = 'b' + t; b[56 + i] = 'w' + t; b[8 + i] = 'bP'; b[48 + i] = 'wP' })
  return { b, turn: 'w', castle: { wk: true, wq: true, bk: true, bq: true }, ep: null }
}
const rc = (i: number) => [Math.floor(i / 8), i % 8]
const on = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8
function attacked(b: Sq[], sq: number, by: 'w' | 'b'): boolean {
  const [r, c] = rc(sq)
  const at = (rr: number, cc: number) => (on(rr, cc) ? b[rr * 8 + cc] : null)
  const pr = by === 'w' ? r + 1 : r - 1
  if (at(pr, c - 1) === by + 'P' || at(pr, c + 1) === by + 'P') return true
  for (const [dr, dc] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) if (at(r + dr, c + dc) === by + 'N') return true
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) if ((dr || dc) && at(r + dr, c + dc) === by + 'K') return true
  for (const [dr, dc, kinds] of [[1, 0, 'RQ'], [-1, 0, 'RQ'], [0, 1, 'RQ'], [0, -1, 'RQ'], [1, 1, 'BQ'], [1, -1, 'BQ'], [-1, 1, 'BQ'], [-1, -1, 'BQ']] as const) {
    let rr = r + dr, cc = c + dc
    while (on(rr, cc)) { const p = b[rr * 8 + cc]; if (p) { if (p[0] === by && kinds.includes(p[1])) return true; break } rr += dr; cc += dc }
  }
  return false
}
function pseudoMoves(s: ChessState): Move[] {
  const out: Move[] = [], { b, turn } = s, foe = turn === 'w' ? 'b' : 'w'
  for (let i = 0; i < 64; i++) {
    const p = b[i]; if (!p || p[0] !== turn) continue
    const [r, c] = rc(i), t = p[1]
    const add = (rr: number, cc: number, extra: Partial<Move> = {}) => out.push({ from: i, to: rr * 8 + cc, ...extra })
    if (t === 'P') {
      const d = turn === 'w' ? -1 : 1, last = turn === 'w' ? 0 : 7, home = turn === 'w' ? 6 : 1
      if (on(r + d, c) && !b[(r + d) * 8 + c]) {
        add(r + d, c, { promo: r + d === last })
        if (r === home && !b[(r + 2 * d) * 8 + c]) add(r + 2 * d, c)
      }
      for (const dc of [-1, 1]) {
        if (!on(r + d, c + dc)) continue
        const to = (r + d) * 8 + c + dc
        if (b[to]?.[0] === foe) add(r + d, c + dc, { promo: r + d === last })
        else if (s.ep === to) add(r + d, c + dc, { ep: true })
      }
    } else if (t === 'N' || t === 'K') {
      const steps = t === 'N' ? [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
      for (const [dr, dc] of steps) if (on(r + dr, c + dc) && b[(r + dr) * 8 + c + dc]?.[0] !== turn) add(r + dr, c + dc)
      if (t === 'K') {
        const row = turn === 'w' ? 7 : 0, k = turn === 'w' ? s.castle.wk : s.castle.bk, q = turn === 'w' ? s.castle.wq : s.castle.bq
        if (i === row * 8 + 4 && !attacked(b, i, foe)) {
          if (k && !b[row * 8 + 5] && !b[row * 8 + 6] && b[row * 8 + 7] === turn + 'R' && !attacked(b, row * 8 + 5, foe)) add(row, 6, { castle: 'k' })
          if (q && !b[row * 8 + 3] && !b[row * 8 + 2] && !b[row * 8 + 1] && b[row * 8] === turn + 'R' && !attacked(b, row * 8 + 3, foe)) add(row, 2, { castle: 'q' })
        }
      }
    } else {
      const dirs = t === 'R' ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : t === 'B' ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
      for (const [dr, dc] of dirs) {
        let rr = r + dr, cc = c + dc
        while (on(rr, cc)) { const q = b[rr * 8 + cc]; if (q?.[0] === turn) break; add(rr, cc); if (q) break; rr += dr; cc += dc }
      }
    }
  }
  return out
}
export function applyChess(s: ChessState, m: Move): ChessState {
  const b = [...s.b], p = b[m.from]!, side = p[0] as 'w' | 'b'
  b[m.to] = m.promo ? side + 'Q' : p
  b[m.from] = null
  if (m.ep) b[m.to + (side === 'w' ? 8 : -8)] = null
  if (m.castle) { const row = side === 'w' ? 7 : 0; if (m.castle === 'k') { b[row * 8 + 5] = b[row * 8 + 7]; b[row * 8 + 7] = null } else { b[row * 8 + 3] = b[row * 8]; b[row * 8] = null } }
  const castle = { ...s.castle }
  if (p[1] === 'K') { if (side === 'w') { castle.wk = castle.wq = false } else { castle.bk = castle.bq = false } }
  for (const [sq, key] of [[63, 'wk'], [56, 'wq'], [7, 'bk'], [0, 'bq']] as const) if (m.from === sq || m.to === sq) castle[key] = false
  const ep = p[1] === 'P' && Math.abs(m.to - m.from) === 16 ? (m.from + m.to) / 2 : null
  return { b, turn: side === 'w' ? 'b' : 'w', castle, ep }
}
export function legalMoves(s: ChessState): Move[] {
  return pseudoMoves(s).filter(m => {
    const n = applyChess(s, m)
    const king = n.b.indexOf(s.turn + 'K')
    return !attacked(n.b, king, n.turn)
  })
}
const material = (b: Sq[], side: 'w' | 'b') => b.reduce((t, p) => t + (p ? (p[0] === side ? 1 : -1) * VALUE[p[1]] : 0), 0)
export function computerChess(s: ChessState, level: Opponent): Move | null {
  const moves = legalMoves(s)
  if (!moves.length) return null
  if (level === 'easy') {
    const caps = moves.filter(m => s.b[m.to] || m.ep)
    return pick(caps.length && Math.random() < 0.7 ? caps : moves)
  }
  // Smarter: look one reply ahead — take what's free, don't leave pieces hanging, deliver mate.
  let best: Move = moves[0], bestScore = -Infinity
  for (const m of moves) {
    const n = applyChess(s, m)
    const replies = legalMoves(n)
    let score: number
    if (!replies.length) score = attacked(n.b, n.b.indexOf(n.turn + 'K'), s.turn) ? 1000 : 0
    else score = Math.min(...replies.map(r => material(applyChess(n, r).b, s.turn)))
    score += Math.random() * 0.3
    if (score > bestScore) { bestScore = score; best = m }
  }
  return best
}

export function Chess({ vs }: { vs: Opponent }) {
  const [s, setS] = useState(startChess)
  const [sel, setSel] = useState<number | null>(null)
  const moves = useMemo(() => legalMoves(s), [s])
  const inCheck = attacked(s.b, s.b.indexOf(s.turn + 'K'), s.turn === 'w' ? 'b' : 'w')
  const over = moves.length === 0
  useEffect(() => {
    if (vs === 'friend' || s.turn !== 'b' || over) return
    const t = setTimeout(() => { const m = computerChess(s, vs); if (m) { s.b[m.to] ? playCorrect() : playPop(); setS(applyChess(s, m)) } }, 600)
    return () => clearTimeout(t)
  }, [s, vs, over])
  function tap(i: number) {
    if (over || (vs !== 'friend' && s.turn === 'b')) return
    if (s.b[i]?.[0] === s.turn) { setSel(i); return }
    const m = sel !== null && moves.find(x => x.from === sel && x.to === i)
    if (m) { s.b[m.to] || m.ep ? playCorrect() : playPop(); setS(applyChess(s, m)); setSel(null) }
    else if (sel !== null) playWrong()
  }
  if (over) {
    const text = !inCheck ? '🤝 Stalemate — it’s a draw!' : s.turn === 'b' ? '🎉 Checkmate! White wins!' : vs === 'friend' ? '🎉 Checkmate! Black wins!' : '🤖 Checkmate — the computer won this time. Play again?'
    return <Done text={text} />
  }
  const targets = new Set(sel !== null ? moves.filter(m => m.from === sel).map(m => m.to) : [])
  return (
    <div>
      <Say>{s.turn === 'w' ? '⚪ White’s turn' : vs === 'friend' ? '⚫ Black’s turn' : '🤖 Computer is thinking…'}{inCheck ? ' — CHECK!' : ''}</Say>
      <p className="text-center text-sm text-gray-500 mb-2">Tap a piece — its moves light up — then tap where it goes.</p>
      <div className="grid grid-cols-8 max-w-[min(92vw,560px)] mx-auto border-4 border-[#5a4a3a] rounded-lg overflow-hidden">
        {s.b.map((p, i) => {
          const [r, c] = rc(i), dark = (r + c) % 2 === 1
          const kingInCheck = inCheck && p === s.turn + 'K'
          return (
            <button key={i} type="button" onClick={() => tap(i)} aria-label={`square ${i}`}
              className={`aspect-square flex items-center justify-center relative ${dark ? 'bg-[#8a6a4a]' : 'bg-[#f0dcc0]'} ${sel === i ? 'ring-4 ring-yellow-300 ring-inset' : ''} ${kingInCheck ? 'bg-red-400' : ''}`}>
              {p && <span className="leading-none text-[min(9vw,52px)]" style={p[0] === 'w' ? { color: '#fff', WebkitTextStroke: '1.5px #2a1f17' } : { color: '#1f1712' }}>{GLYPH[p[1]]}</span>}
              {targets.has(i) && <span className={`absolute rounded-full ${p ? 'inset-1 border-4 border-yellow-300' : 'w-1/3 h-1/3 bg-yellow-300/90'}`} />}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ═════════════════════════════════ BINGO ═════════════════════════════════
const BINGO_POOLS: Record<string, string[]> = {
  pictures: ['🐶', '🐱', '🐸', '🐵', '🦁', '🐷', '🐰', '🐻', '🐢', '🐙', '🦋', '🐝', '🍎', '🍌', '🚗', '🚀', '⚽', '🎈', '⭐', '🌙', '🌻', '🍕', '🎸', '🚂', '🍦'],
  letters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''),
  numbers: Array.from({ length: 30 }, (_, i) => String(i + 1)),
  words: ['CAT', 'DOG', 'SUN', 'HAT', 'RED', 'BLUE', 'TREE', 'FISH', 'BOOK', 'CAKE', 'MOON', 'STAR', 'BALL', 'FROG', 'BIRD', 'BOAT', 'MILK', 'RAIN', 'SNOW', 'DUCK', 'LION', 'BEAR', 'CAR', 'BUS', 'PIG'],
}
export function Bingo({ size, kind }: { size: number; kind: 'pictures' | 'letters' | 'numbers' | 'words' }) {
  const free = size === 5
  const card = useMemo(() => {
    const items = shuffle(BINGO_POOLS[kind]).slice(0, size * size)
    if (free) items[12] = '★'
    return items
  }, [size, kind, free])
  const calls = useMemo(() => shuffle(card.filter(x => x !== '★')), [card])
  const [k, setK] = useState(0)
  const [marked, setMarked] = useState<Set<number>>(() => new Set(free ? [12] : []))
  const [shake, setShake] = useState<number | null>(null)
  const lines = useMemo(() => {
    const L: number[][] = []
    for (let i = 0; i < size; i++) { L.push(Array.from({ length: size }, (_, j) => i * size + j)); L.push(Array.from({ length: size }, (_, j) => j * size + i)) }
    L.push(Array.from({ length: size }, (_, j) => j * size + j)); L.push(Array.from({ length: size }, (_, j) => j * size + size - 1 - j))
    return L
  }, [size])
  const bingo = lines.some(l => l.every(i => marked.has(i)))
  if (bingo) return <Done text="🎉 BINGO!" score={{ score: 1, total: 1 }} />
  const call = calls[k]
  function tap(i: number) {
    if (card[i] === call) { playCorrect(); setMarked(m => new Set(m).add(i)); setK(v => v + 1) }
    else if (!marked.has(i)) { playWrong(); setShake(i); setTimeout(() => setShake(null), 400) }
  }
  return (
    <div>
      <Say>Find it on your card and tap it!</Say>
      <div className="flex justify-center mb-4">
        <span className={`bg-[#2a1f17] text-[#fdf9f4] rounded-2xl px-8 py-3 font-black ${kind === 'pictures' ? 'text-7xl' : 'text-6xl'}`}>{call}</span>
      </div>
      <div className="grid gap-2 max-w-[min(92vw,520px)] mx-auto" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
        {card.map((x, i) => (
          <button key={i} type="button" onClick={() => tap(i)}
            className={`aspect-square rounded-xl border-4 font-black flex items-center justify-center relative
              ${size >= 5 ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-5xl'}
              ${marked.has(i) ? 'bg-yellow-200 border-yellow-400' : shake === i ? 'bg-red-50 border-red-400' : 'bg-white border-[#a08060]'}`}>
            {x}
            {marked.has(i) && x !== '★' && <span className="absolute inset-2 rounded-full border-[6px] border-red-500/70" />}
          </button>
        ))}
      </div>
    </div>
  )
}

// ═════════════════════════════════ I SPY ═════════════════════════════════
type SpyItem = { e: string; word: string; color: string; group: string }
const SPY_ITEMS: SpyItem[] = [
  { e: '🍎', word: 'Apple', color: 'red', group: 'eat' }, { e: '🍌', word: 'Banana', color: 'yellow', group: 'eat' }, { e: '🥕', word: 'Carrot', color: 'orange', group: 'eat' },
  { e: '🍇', word: 'Grapes', color: 'purple', group: 'eat' }, { e: '🥦', word: 'Broccoli', color: 'green', group: 'eat' }, { e: '🍓', word: 'Strawberry', color: 'red', group: 'eat' },
  { e: '🍋', word: 'Lemon', color: 'yellow', group: 'eat' }, { e: '🧀', word: 'Cheese', color: 'yellow', group: 'eat' }, { e: '🍪', word: 'Cookie', color: 'brown', group: 'eat' },
  { e: '🐸', word: 'Frog', color: 'green', group: 'animal' }, { e: '🐷', word: 'Pig', color: 'pink', group: 'animal' }, { e: '🦊', word: 'Fox', color: 'orange', group: 'animal' },
  { e: '🐻', word: 'Bear', color: 'brown', group: 'animal' }, { e: '🐳', word: 'Whale', color: 'blue', group: 'animal' }, { e: '🐥', word: 'Chick', color: 'yellow', group: 'animal' },
  { e: '🦀', word: 'Crab', color: 'red', group: 'animal' }, { e: '🐢', word: 'Turtle', color: 'green', group: 'animal' }, { e: '🦋', word: 'Butterfly', color: 'blue', group: 'animal' },
  { e: '🚗', word: 'Car', color: 'red', group: 'ride' }, { e: '🚌', word: 'Bus', color: 'yellow', group: 'ride' }, { e: '🚲', word: 'Bike', color: 'green', group: 'ride' },
  { e: '🚂', word: 'Train', color: 'black', group: 'ride' }, { e: '⛵', word: 'Boat', color: 'white', group: 'ride' }, { e: '🚀', word: 'Rocket', color: 'white', group: 'ride' },
  { e: '🎈', word: 'Balloon', color: 'red', group: 'play' }, { e: '⚽', word: 'Ball', color: 'white', group: 'play' }, { e: '🧸', word: 'Teddy', color: 'brown', group: 'play' },
  { e: '🪁', word: 'Kite', color: 'blue', group: 'play' }, { e: '🎸', word: 'Guitar', color: 'orange', group: 'play' }, { e: '🥁', word: 'Drum', color: 'red', group: 'play' },
  { e: '👟', word: 'Shoe', color: 'blue', group: 'wear' }, { e: '🧢', word: 'Cap', color: 'blue', group: 'wear' }, { e: '🧦', word: 'Socks', color: 'red', group: 'wear' },
  { e: '👑', word: 'Crown', color: 'yellow', group: 'wear' }, { e: '🧤', word: 'Gloves', color: 'green', group: 'wear' }, { e: '👓', word: 'Glasses', color: 'black', group: 'wear' },
]
const GROUP_CLUE: Record<string, string> = { eat: 'you can eat', animal: 'that is an animal', ride: 'you can ride in or on', play: 'you play with', wear: 'you can wear' }
const COLOR_HEX: Record<string, string> = { red: '#dc2626', yellow: '#ca8a04', orange: '#ea580c', purple: '#9333ea', green: '#16a34a', brown: '#92400e', pink: '#db2777', blue: '#2563eb', black: '#111827', white: '#6b7280' }

export function ISpy({ items, rounds, clues, size }: { items: number; rounds: number; clues: ('color' | 'letter' | 'group')[]; size: number }) {
  const [round, setRound] = useState(0)
  const [wrong, setWrong] = useState<string | null>(null)
  const q = useMemo(() => {
    for (let t = 0; t < 200; t++) {
      const scene = shuffle(SPY_ITEMS).slice(0, items)
      const answer = pick(scene), kind = pick(clues)
      const matches = (x: SpyItem) => kind === 'color' ? x.color === answer.color : kind === 'letter' ? x.word[0] === answer.word[0] : x.group === answer.group
      if (scene.filter(matches).length !== 1) continue // the clue must point to exactly one thing
      const spots = spread(scene.length, items > 12 ? 14 : 18)
      const clue = kind === 'color' ? <>something <b style={{ color: COLOR_HEX[answer.color] }}>{answer.color.toUpperCase()}</b></>
        : kind === 'letter' ? <>something that starts with <b className="text-3xl">{answer.word[0]}</b></>
        : <>something {GROUP_CLUE[answer.group]}</>
      return { scene, answer, spots, clue }
    }
    const scene = shuffle(SPY_ITEMS).slice(0, items), answer = scene[0]
    return { scene, answer, spots: spread(scene.length, 14), clue: <>the {answer.word.toLowerCase()}</> }
  }, [round, items, clues]) // eslint-disable-line react-hooks/exhaustive-deps
  if (round >= rounds) return <Done text="🎉 You spied them all!" score={{ score: rounds, total: rounds }} />
  function tap(x: SpyItem) {
    if (x === q.answer) { playCorrect(); setRound(r => r + 1) }
    else { playWrong(); setWrong(x.e); setTimeout(() => setWrong(null), 450) }
  }
  return (
    <div>
      <p className="text-center text-2xl font-semibold text-gray-800 mb-1">👀 I spy {q.clue}!</p>
      <p className="text-center text-gray-500 mb-2">{round + 1} of {rounds}</p>
      <div className="relative w-full h-[62vh] min-h-[360px] rounded-2xl border-2 border-green-200 overflow-hidden" style={{ background: 'linear-gradient(#e0f2fe 0 40%, #dcfce7 40%)' }}>
        {q.scene.map((x, i) => (
          <button key={x.e} type="button" onClick={() => tap(x)} aria-label={x.word}
            className={`absolute leading-none ${wrong === x.e ? 'animate-pulse opacity-50' : ''}`}
            style={{ left: `${q.spots[i].x}%`, top: `${q.spots[i].y}%`, fontSize: size, transform: 'translate(-50%, -50%)' }}>{x.e}</button>
        ))}
      </div>
    </div>
  )
}
