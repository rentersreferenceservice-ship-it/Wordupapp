import type { BrainBreak, GameStyle } from '@/lib/types'
import { PUZZLE_SETS, simpleScene } from './EyeHandGames'
import { COLORING_PAGES, FIND_SCENES } from './MoreGames'

// Progressive level ladders for the Ocular Motor Games. Each level is a
// little harder than the last (more pieces, smaller targets, more steps),
// and many levels change the content too, so it doesn't feel like the same
// game over and over.

// Ready-made "goes together" sets for Picture Match.
export const MATCH_SETS: { label: string; pairs: { a: string; aLabel: string; b: string; bLabel: string }[] }[] = [
  { label: '🚒 Helpers', pairs: [
    { a: '🚒', aLabel: 'Fire truck', b: '⛑️', bLabel: 'Fire hat' }, { a: '🚓', aLabel: 'Police car', b: '👮', bLabel: 'Police officer' },
    { a: '🚑', aLabel: 'Ambulance', b: '🩺', bLabel: 'Stethoscope' }, { a: '📬', aLabel: 'Mailbox', b: '✉️', bLabel: 'Letter' },
    { a: '🚌', aLabel: 'School bus', b: '🎒', bLabel: 'Backpack' } ] },
  { label: '🐝 Animals & homes', pairs: [
    { a: '🐝', aLabel: 'Bee', b: '🍯', bLabel: 'Honey' }, { a: '🐦', aLabel: 'Bird', b: '🪺', bLabel: 'Nest' },
    { a: '🐟', aLabel: 'Fish', b: '🌊', bLabel: 'Water' }, { a: '🐶', aLabel: 'Dog', b: '🦴', bLabel: 'Bone' },
    { a: '🐰', aLabel: 'Rabbit', b: '🥕', bLabel: 'Carrot' } ] },
  { label: '☔ Weather & clothes', pairs: [
    { a: '🌧️', aLabel: 'Rain', b: '☂️', bLabel: 'Umbrella' }, { a: '❄️', aLabel: 'Snow', b: '🧤', bLabel: 'Gloves' },
    { a: '☀️', aLabel: 'Sun', b: '🕶️', bLabel: 'Sunglasses' }, { a: '🌬️', aLabel: 'Wind', b: '🪁', bLabel: 'Kite' },
    { a: '🏖️', aLabel: 'Beach', b: '🩱', bLabel: 'Swimsuit' } ] },
  { label: '🍳 Kitchen', pairs: [
    { a: '🥣', aLabel: 'Cereal', b: '🥄', bLabel: 'Spoon' }, { a: '🍞', aLabel: 'Bread', b: '🧈', bLabel: 'Butter' },
    { a: '☕', aLabel: 'Coffee', b: '🫖', bLabel: 'Pot' }, { a: '🥚', aLabel: 'Eggs', b: '🍳', bLabel: 'Frying pan' },
    { a: '🍝', aLabel: 'Spaghetti', b: '🍴', bLabel: 'Fork' } ] },
]

export function levelsFor(game: string, style: GameStyle = 'playful'): BrainBreak[] {
  const grown = style === 'grownup'
  switch (game) {
    case 'balloons':
      return ([[5, 'slow', 'large'], [8, 'slow', 'large'], [8, 'medium', 'large'], [10, 'medium', 'medium'], [12, 'medium', 'medium'], [12, 'fast', 'medium'], [12, 'fast', 'small'], [15, 'fast', 'small']] as const)
        .map(([count, speed, size]) => ({ type: 'balloons', count, speed, size, style }))
    case 'fireflies':
      return [[4, 1, 1200], [5, 1, 1000], [6, 2, 1000], [6, 2, 800], [7, 3, 900], [8, 3, 700], [9, 4, 700], [10, 4, 600]]
        .map(([spots, length, glowMs]) => ({ type: 'fireflies', spots, length, glowMs, rounds: 3 }))
    case 'lettertrail':
      return [[3, 0], [3, 2], [4, 0], [4, 3], [5, 2], [5, 4], [6, 3], [6, 5], [7, 4], [7, 6]]
        .map(([length, decoys]) => ({ type: 'lettertrail', length, decoys, rounds: 3 }))
    case 'trackball':
      return ([['slow', 'large'], ['slow', 'medium'], ['medium', 'large'], ['medium', 'medium'], ['medium', 'small'], ['fast', 'medium'], ['fast', 'small']] as const)
        .map(([speed, size]) => ({ type: 'trackball', rounds: 5, speed, size, style }))
    case 'shrink':
      return [[6, 100], [8, 80], [10, 64], [10, 52], [12, 44], [15, 36]].map(([count, minPx]) => ({ type: 'shrink', count, minPx, style }))
    case 'copytaps':
      return [[4, 2], [4, 3], [4, 4], [6, 3], [6, 4], [6, 5], [9, 4], [9, 5], [9, 6]].map(([pads, length]) => ({ type: 'copytaps', pads, length, rounds: 3 }))
    case 'coloring':
      // Fewest parts first.
      return COLORING_PAGES.map(p => ({ type: 'coloring', page: p.key }))
    case 'findit':
      // A new scene each level: more words to find, smaller things, more clutter.
      return FIND_SCENES.map((s, i) => ({ type: 'findit', scene: s.key, targets: [3, 3, 4, 4, 5, 5, 6, 6][i], clutter: [4, 5, 6, 8, 9, 10, 12, 14][i], size: [70, 66, 60, 56, 52, 48, 46, 44][i] }))
    case 'chase':
      // Big, slow and straight first; then wavy, zigzag and loop paths with
      // smaller, faster bugs.
      return ([['straight', 'slow', 'large'], ['wave', 'slow', 'large'], ['zigzag', 'slow', 'large'], ['straight', 'medium', 'medium'], ['wave', 'medium', 'medium'],
        ['zigzag', 'medium', 'medium'], ['loop', 'slow', 'medium'], ['wave', 'medium', 'small'], ['zigzag', 'fast', 'small'], ['loop', 'fast', 'small']] as const)
        .map(([path, speed, size]) => ({ type: 'chase', path, speed, size, trips: 3, style }))
    case 'cardmatch':
      return [2, 3, 4, 5, 6, 7, 8, 9, 10].map(pairs => ({ type: 'cardmatch', pairs, style }))
    case 'bubbles':
      return ([[5, 'large'], [8, 'large'], [10, 'large'], [10, 'medium'], [12, 'medium'], [15, 'medium'], [12, 'small'], [15, 'small'], [20, 'small']] as const)
        .map(([count, size]) => ({ type: 'bubbles', count, size, style }))
    case 'maze':
      return [3, 4, 4, 5, 5, 6, 7, 8, 9, 10].map(cells => ({ type: 'maze', cells, mode: 'slide', style }))
    case 'leftright':
      return ([[6, 'large'], [8, 'large'], [10, 'large'], [10, 'medium'], [12, 'medium'], [15, 'medium'], [12, 'small'], [15, 'small'], [20, 'small']] as const)
        .map(([count, size]) => ({ type: 'leftright', count, size, style }))
    case 'dots':
      return ([[5, 'numbers', 'large'], [6, 'numbers', 'large'], [8, 'numbers', 'large'], [10, 'numbers', 'medium'], [6, 'letters', 'large'], [8, 'letters', 'large'],
        [10, 'letters', 'medium'], [12, 'numbers', 'medium'], [8, 'alternating', 'large'], [10, 'alternating', 'medium'], [14, 'alternating', 'small']] as const)
        .map(([count, mode, size]) => ({ type: 'dots', count, mode, size }))
    case 'findletter':
      return ([[5, 'three'], [8, 'three'], [10, 'three'], [5, 'alphabet'], [8, 'alphabet'], [10, 'alphabet'], [5, 'keyboard'], [8, 'keyboard'], [12, 'keyboard'], [15, 'keyboard']] as const)
        .map(([count, board]) => ({ type: 'findletter', count, board }))
    case 'numbergrid':
      return ([[3, 'numbers'], [3, 'letters'], [4, 'numbers'], [4, 'letters'], [5, 'numbers'], [5, 'letters']] as const)
        .map(([grid, mode]) => ({ type: 'numbergrid', grid, mode }))
    case 'oddone':
      return [[3, 3], [4, 4], [4, 5], [5, 5], [5, 6], [6, 6], [7, 6], [8, 8]].map(([grid, rounds]) => ({ type: 'oddone', grid, rounds, style }))
    case 'cups':
      return ([[3, 2, 'slow'], [3, 3, 'slow'], [3, 4, 'slow'], [3, 5, 'medium'], [4, 4, 'medium'], [4, 6, 'medium'], [4, 8, 'medium'], [5, 6, 'medium'], [5, 8, 'fast'], [5, 12, 'fast']] as const)
        .map(([cups, swaps, speed]) => ({ type: 'cups', cups, swaps, speed, rounds: 3, style }))
    case 'findall':
      return [[4, 3], [5, 4], [5, 5], [6, 5], [6, 6], [7, 7], [8, 8], [9, 10], [10, 12]].map(([grid, targets]) => ({ type: 'findall', grid, targets, style }))
    case 'pattern':
      return [[3, 2], [3, 3], [3, 4], [4, 3], [4, 4], [4, 5], [5, 4], [5, 5], [5, 6], [5, 7]].map(([grid, squares]) => ({ type: 'pattern', grid, squares, rounds: 3 }))
    case 'spotdiff':
      return [3, 3, 4, 4, 5, 5, 6].map((grid, i) => ({ type: 'spotdiff', grid, rounds: i < 2 ? 3 : 4, style }))
    case 'puzzle': {
      // Every picture from every set, one per level: 4 pieces, then 9.
      const pics = PUZZLE_SETS.flatMap(s => s.emoji)
      return pics.map((e, i) => ({ type: 'puzzle', ghost: true, levels: [{ grid: grown || i >= 5 ? 3 : 2, scene: simpleScene(e, i) }] }))
    }
    case 'match':
      // A new picture set each level, growing from 3 to 5 pairs.
      return [3, 4, 5].flatMap(n => MATCH_SETS.map(set => ({ type: 'match' as const, pairs: set.pairs.slice(0, n) })))
    case 'dressup':
      // 20 different outings — no repeats — easy to harder: right clothes
      // only, then 1, 2 and 3 things that don't fit the scene. Outfits and
      // wrong items are re-picked each time, so replays look different too.
      return ([['snow', 0], ['summer', 0], ['rain', 0], ['picnic', 0], ['school', 1], ['beach', 1], ['pool', 1], ['party', 1], ['partydress', 1], ['soccer', 1],
        ['baseball', 2], ['fall', 2], ['hiking', 2], ['camping', 2], ['gardening', 2], ['construction', 2], ['doctor', 3], ['skating', 3], ['graduation', 3], ['art', 3]] as const)
        .map(([scenario, distractors]) => ({ type: 'dressup', scenario, distractors }))
    default:
      return []
  }
}
