import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import Link from 'next/link'
import { getSupabase } from '@/lib/supabase'
import { nhDay } from '@/lib/siteEvents'

export const dynamic = 'force-dynamic'

type Row = { day: string; event: string; visitor: string | null; path: string | null; detail: string | null; referrer: string | null }

const DAYS = 14

// Owner-only: who's coming, and what they do (anonymous counts).
export default async function TrafficPage() {
  const { userId } = await auth()
  if (userId !== 'user_3CDvdqpvQ2gtVYzPEzJZuleRX9p') redirect('/practitioner/dashboard')

  const since = nhDay(new Date(Date.now() - (DAYS - 1) * 86400000))
  const rows: Row[] = []
  let tableMissing = false
  for (let from = 0; from < 50000; from += 1000) {
    const { data, error } = await getSupabase().from('site_events')
      .select('day, event, visitor, path, detail, referrer').gte('day', since)
      .order('id', { ascending: true }).range(from, from + 999)
    if (error) { tableMissing = true; break }
    rows.push(...(data as Row[]))
    if (!data || data.length < 1000) break
  }

  // Your own devices are marked "me"; everything else is someone else.
  const isMe = (r: Row) => r.detail === 'me' || !!r.detail?.startsWith('me · ')
  const mine = rows.filter(isMe)
  const others = rows.filter(r => !isMe(r))
  rows.length = 0
  rows.push(...others)
  const days: string[] = []
  for (let i = 0; i < DAYS; i++) days.push(nhDay(new Date(Date.now() - i * 86400000)))
  const people = (day: string | null, event: string) =>
    new Set(rows.filter(r => (!day || r.day === day) && r.event === event).map(r => r.visitor)).size
  const times = (day: string | null, event: string) => rows.filter(r => (!day || r.day === day) && r.event === event).length

  const cols: { label: string; value: (d: string | null) => number }[] = [
    { label: 'Me: pages opened', value: d => mine.filter(r => (!d || r.day === d) && r.event === 'page').length },
    { label: 'Other visitors', value: d => people(d, 'page') },
    { label: 'Pages viewed', value: d => times(d, 'page') },
    { label: 'Lessons made', value: d => times(d, 'free_lesson') },
    { label: 'Hit lesson limit', value: d => people(d, 'lesson_limit') },
    { label: 'Tapped Subscribe', value: d => people(d, 'subscribe_tap') },
    { label: 'Reached checkout', value: d => people(d, 'checkout_open') },
    { label: 'Checkout problem', value: d => times(d, 'checkout_problem') },
    { label: 'Paid', value: d => times(d, 'paid') },
    { label: 'Tapped Donate', value: d => people(d, 'donate_tap') },
    { label: 'Donated', value: d => times(d, 'donated') },
    { label: 'Read a flip book', value: d => people(d, 'book_open') },
    { label: 'Played a game', value: d => people(d, 'game') },
    { label: 'Colored', value: d => people(d, 'coloring') },
  ]

  const last7 = new Set(days.slice(0, 7))
  const top = (pick: (r: Row) => string | null, event: string, n = 12) => {
    const m = new Map<string, Set<string>>()
    for (const r of rows) {
      if (r.event !== event || !last7.has(r.day)) continue
      const k = pick(r); if (!k) continue
      if (!m.has(k)) m.set(k, new Set())
      m.get(k)!.add(r.visitor ?? '')
    }
    return [...m.entries()].map(([k, v]) => [k, v.size] as const).sort((a, b) => b[1] - a[1]).slice(0, n)
  }
  const problems = rows.filter(r => r.event === 'checkout_problem').slice(-10).reverse()
  const fmtDay = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })

  const List = ({ title, items, note }: { title: string; items: (readonly [string, number])[]; note: string }) => (
    <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
      <h2 className="font-bold text-[#5a4a3a]">{title}</h2>
      <p className="text-xs text-gray-500 mb-2">{note}</p>
      {items.length === 0 ? <p className="text-sm text-gray-400">Nothing yet.</p> : (
        <ul className="text-sm space-y-1">
          {items.map(([k, n]) => <li key={k} className="flex justify-between gap-3"><span className="truncate">{k}</span><b>{n}</b></li>)}
        </ul>
      )}
    </section>
  )

  return (
    <main className="min-h-screen px-4 sm:px-6 py-8 max-w-6xl mx-auto">
      <Link href="/practitioner/dashboard" className="text-sm text-[#8a7060] hover:underline mb-1 block">← Dashboard</Link>
      <h1 className="text-2xl font-bold text-gray-900">📈 Traffic</h1>
      <p className="text-sm text-gray-500 mb-5">Anonymous counts (no names). &quot;Me&quot; = your own devices (any phone, tablet or computer you&apos;ve signed in on once). &quot;Other visitors&quot; = everyone else, counted by device.</p>

      {tableMissing && <p className="mb-5 p-3 rounded-xl bg-red-50 text-red-700 text-sm">The tracking table isn&apos;t set up yet. Run the SQL from sql/2026-12-18_site_events.sql in Supabase.</p>}

      <div className="overflow-x-auto bg-white rounded-2xl border border-gray-100 shadow-sm mb-6">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-[#2a1f17] text-[#fdf9f4]">
              <th className="text-left px-3 py-2">Day</th>
              {cols.map(c => <th key={c.label} className="px-2 py-2 font-semibold text-xs">{c.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {days.map(d => (
              <tr key={d} className="border-t border-gray-100">
                <td className="px-3 py-2 whitespace-nowrap font-medium">{fmtDay(d)}</td>
                {cols.map(c => { const v = c.value(d); return <td key={c.label} className={`text-center px-2 py-2 ${v ? 'font-bold text-gray-900' : 'text-gray-300'}`}>{v}</td> })}
              </tr>
            ))}
            <tr className="border-t-2 border-[#a08060] bg-[#fbf5e3]">
              <td className="px-3 py-2 font-bold">{DAYS} days</td>
              {cols.map(c => <td key={c.label} className="text-center px-2 py-2 font-bold">{c.value(null)}</td>)}
            </tr>
          </tbody>
        </table>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <List title="My most opened pages" note="Last 7 days, times opened" items={(() => { const m = new Map<string, number>(); for (const r of mine) if (r.event === 'page' && last7.has(r.day) && r.path) m.set(r.path, (m.get(r.path) ?? 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12) })()} />
        <List title="Donations" note="Last 7 days, amounts" items={top(r => r.detail, 'donated')} />
        <List title="Where they came from" note="Last 7 days, visitors" items={top(r => r.referrer, 'page')} />
        <List title="Most visited pages" note="Last 7 days, visitors" items={top(r => r.path, 'page')} />
        <List title="Flip books read" note="Last 7 days, readers" items={top(r => r.detail?.replace(/^(me · )?(signed-in · )?/, '') ?? null, 'book_open')} />
        <List title="Games played" note="Last 7 days, players" items={top(r => r.detail?.replace(/^(me · )?(signed-in · )?/, '') ?? null, 'game')} />
        <List title="Coloring pages" note="Last 7 days, people" items={top(r => r.detail?.replace(/^(me · )?(signed-in · )?/, '') ?? null, 'coloring')} />
        <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <h2 className="font-bold text-[#5a4a3a]">Checkout problems</h2>
          <p className="text-xs text-gray-500 mb-2">Errors people saw after tapping Subscribe</p>
          {problems.length === 0 ? <p className="text-sm text-gray-400">None 🎉</p> : (
            <ul className="text-sm space-y-1">{problems.map((p, i) => <li key={i}><span className="text-gray-500">{fmtDay(p.day)}:</span> {p.detail}</li>)}</ul>
          )}
        </section>
      </div>
    </main>
  )
}
