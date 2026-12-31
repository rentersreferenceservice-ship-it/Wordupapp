// Every game with a level ladder, for the family games page and progress view.
export const GAME_CATALOG: { key: string; emoji: string; name: string; group: 'eyes' | 'motor'; how: string }[] = [
  { key: 'findit', emoji: '🔎', name: 'Find It', group: 'eyes', how: 'Read a word, find it in the picture, tap it.' },
  { key: 'cardmatch', emoji: '🃏', name: 'Card Match', group: 'eyes', how: 'Find the two cards that are the same.' },
  { key: 'bubbles', emoji: '🫧', name: 'Pop the Bubbles', group: 'eyes', how: 'Tap each bubble to pop it.' },
  { key: 'balloons', emoji: '🎈', name: 'Balloon Float', group: 'eyes', how: 'Tap the balloons before they float away.' },
  { key: 'fireflies', emoji: '✨', name: 'Fireflies', group: 'eyes', how: 'Watch where they light up, then tap there.' },
  { key: 'trackball', emoji: '⚽', name: 'Track the Ball', group: 'eyes', how: 'Tap the ball before it stops.' },
  { key: 'puzzle', emoji: '🧩', name: 'Picture Puzzle', group: 'eyes', how: 'Put the picture back together.' },
  { key: 'match', emoji: '🚒', name: 'Picture Match', group: 'eyes', how: 'Match things that go together.' },
  { key: 'dressup', emoji: '👕', name: 'Dress for the Day', group: 'eyes', how: 'Dress the person for the outing.' },
  { key: 'maze', emoji: '⭐', name: 'Star Maze', group: 'eyes', how: 'Guide the star to the flag.' },
  { key: 'leftright', emoji: '↔️', name: 'Left–Right Jump', group: 'eyes', how: 'Tap targets on the far left and right.' },
  { key: 'dots', emoji: '🔢', name: 'Connect the Dots', group: 'eyes', how: 'Tap the dots in order.' },
  { key: 'findletter', emoji: '🔤', name: 'Find the Letter', group: 'eyes', how: 'Find the letter on the board.' },
  { key: 'lettertrail', emoji: '🔡', name: 'Letter Trail', group: 'eyes', how: 'Tap the letters in order to spell the word.' },
  { key: 'numbergrid', emoji: '🔲', name: 'Number Grid', group: 'eyes', how: 'Tap the numbers in order.' },
  { key: 'oddone', emoji: '🔍', name: 'Odd One Out', group: 'eyes', how: 'Find the one that is different.' },
  { key: 'cups', emoji: '🥤', name: 'Cup Shuffle', group: 'eyes', how: 'Follow the cup with the ball.' },
  { key: 'findall', emoji: '🌟', name: 'Find Them All', group: 'eyes', how: 'Tap every matching shape.' },
  { key: 'pattern', emoji: '🟦', name: 'Copy the Pattern', group: 'eyes', how: 'Remember the squares, then tap them.' },
  { key: 'spotdiff', emoji: '👀', name: 'Spot the Difference', group: 'eyes', how: 'Find what is different.' },
  { key: 'updown', emoji: '↕️', name: 'Up–Down & Diagonal Jump', group: 'eyes', how: 'Tap targets that jump up, down and corner to corner.' },
  { key: 'clock', emoji: '🐞', name: 'Around the Clock', group: 'eyes', how: 'Follow it around the circle; tap when it glows.' },
  { key: 'shadow', emoji: '👤', name: 'Shadow Match', group: 'eyes', how: 'Tap the shadow that matches the picture.' },
  { key: 'bigwordsearch', emoji: '🔠', name: 'Big Word Search', group: 'eyes', how: 'Find the words in a big-letter grid.' },
  { key: 'fish', emoji: '🐟', name: 'Catch the Fish', group: 'eyes', how: 'Tap each fish as it swims by.' },
  { key: 'hoop', emoji: '🏀', name: 'Shoot the Hoop', group: 'eyes', how: 'Tap the moving hoop to shoot.' },
  { key: 'gopher', emoji: '🐹', name: 'Gopher Bonk', group: 'eyes', how: 'Bonk the gopher when it pops up.' },
  { key: 'trace', emoji: '✏️', name: 'Trace the Path', group: 'motor', how: 'Slide a finger along the path.' },
  { key: 'sort', emoji: '🧺', name: 'Drag and Sort', group: 'motor', how: 'Move each thing into the right basket.' },
  { key: 'midline', emoji: '↔️', name: 'Cross the Middle', group: 'motor', how: 'Carry it across to the basket on the other side.' },
  { key: 'ispy', emoji: '👀', name: 'I Spy', group: 'eyes', how: 'I spy something red… find it and tap it.' },
  { key: 'bingo', emoji: '🎱', name: 'Bingo', group: 'eyes', how: 'Find the called picture or letter on your card.' },
  { key: 'checkers', emoji: '🔴', name: 'Checkers', group: 'motor', how: 'Tap a piece, then where it goes.' },
  { key: 'chess', emoji: '♞', name: 'Chess', group: 'motor', how: 'Tap a piece, then where it goes.' },
  { key: 'chase', emoji: '🐞', name: 'Chase It', group: 'motor', how: 'Keep a finger on the bug to the leaf.' },
  { key: 'copytaps', emoji: '🎹', name: 'Copy My Taps', group: 'motor', how: 'Tap the colors in the same order.' },
  { key: 'shrink', emoji: '🎯', name: 'Big to Small', group: 'motor', how: 'Tap targets that get smaller.' },
  { key: 'coloring', emoji: '🎨', name: 'Coloring Pages', group: 'motor', how: 'Pick a color, tap to fill in.' },
]

const EXTRA_NAMES: Record<string, string> = {
  hangman: 'Word Guess', wordsearch: 'Word Search', tictactoe: 'Tic-Tac-Toe', reachpoke: 'Reach & Poke', followstar: 'Follow the Star',
  paint: 'Coloring Page (finger painting)', calm: 'Calm Corner',
}

export function gameName(key: string): string {
  return GAME_CATALOG.find(g => g.key === key)?.name ?? EXTRA_NAMES[key] ?? key
}
export function gameEmoji(key: string): string {
  return GAME_CATALOG.find(g => g.key === key)?.emoji ?? '🎮'
}
