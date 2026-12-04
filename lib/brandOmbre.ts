// Word Up website colors, darkest to lightest: espresso → warm browns →
// taupe → gold. ombre(i, n) gives button i of n its shade, so a row of
// buttons flows smoothly from espresso (first) to gold (last).
const STOPS = ['#2a1f17', '#5a4a3a', '#8a7060', '#a08060', '#C9A435']

const hex = (h: string) => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16))
function luminance(rgb: number[]): number {
  const [r, g, b] = rgb.map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const toHex = (rgb: number[]) => '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')

export function ombre(i: number, n: number): { backgroundColor: string; color: string; borderColor: string } {
  const t = n <= 1 ? 0 : i / (n - 1)
  const pos = t * (STOPS.length - 1)
  const k = Math.min(STOPS.length - 2, Math.floor(pos))
  const f = pos - k
  const a = hex(STOPS[k]), b = hex(STOPS[k + 1])
  const rgb = a.map((v, j) => v + (b[j] - v) * f)
  // Text is whichever of cream or espresso reads more clearly on this shade.
  const bg = luminance(rgb)
  const contrast = (t: string) => { const l = luminance(hex(t)); return (Math.max(l, bg) + 0.05) / (Math.min(l, bg) + 0.05) }
  const text = contrast('#2a1f17') > contrast('#fdf9f4') ? '#2a1f17' : '#fdf9f4'
  return { backgroundColor: toHex(rgb), color: text, borderColor: toHex(rgb.map(v => v * 0.85)) }
}
