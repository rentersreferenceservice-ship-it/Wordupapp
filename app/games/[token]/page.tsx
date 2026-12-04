import type { Metadata } from 'next'
import { getGameResults, getStudentByGamesToken } from '@/lib/gameProgress'
import FamilyGames from './FamilyGames'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: 'Word Up Games', robots: { index: false, follow: false } }

// A speller's private family games page (no login): play the games at home
// and see progress. The link itself is the key — see lib/gameProgress.ts.
export default async function FamilyGamesPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const student = await getStudentByGamesToken(token)
  if (!student) {
    return (
      <main className="max-w-md mx-auto px-4 py-20 text-center bg-white rounded-2xl">
        <p className="text-4xl mb-3">🔒</p>
        <h1 className="text-xl font-bold text-gray-900">This games link is turned off</h1>
        <p className="text-gray-500 mt-2">Please ask your Word Up practitioner for a new link.</p>
      </main>
    )
  }
  const results = await getGameResults(student.id)
  const grown = !/young children|children|tween|6.8|9.11|12.14/i.test(student.ageGroup)
  return <FamilyGames token={token} name={student.name.split(' ')[0]} grownup={grown} results={results} />
}
