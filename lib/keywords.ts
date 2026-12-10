// Spelling words (shared by the lesson writer, session screen and transcript editor).
// Words in ALL CAPS, ignoring pronunciation guides in parentheses.
export function keywordsIn(text: string): string[] {
  const clean = text.replace(/\([^)]*\)/g, ' ')
  const out: string[] = []
  for (const m of clean.match(/\b[A-Z][A-Z']*[A-Z]\b/g) ?? []) if (m.length >= 3 && !out.includes(m)) out.push(m)
  return out
}
