import { NextRequest } from 'next/server'
import { hasFullAccess } from '@/lib/access'
import { auth } from '@clerk/nextjs/server'
import { drawLibraryColoringPage, listColoringPages, type ColoringAge } from '@/lib/coloringLibrary'
import { PictureError } from '@/lib/bookPictures'

export const dynamic = 'force-dynamic'
export const maxDuration = 120

const age = (v: unknown): ColoringAge => (v === 'older' ? 'older' : 'young')

// The coloring page collection for one age range.
export async function GET(req: NextRequest) {
  return Response.json({ pages: await listColoringPages(age(req.nextUrl.searchParams.get('age'))) })
}

// Draw a new page (optionally from a typed idea) and add it to the collection.
export async function POST(req: NextRequest) {
  // Drawing costs money per picture, so it needs an account (free).
  if (!(await auth()).userId) return Response.json({ error: 'Please create a free account (or log in) to draw new coloring pages.' }, { status: 401 })
  if (!(await hasFullAccess())) return Response.json({ error: 'Please sign in with a subscription to draw new coloring pages.' }, { status: 403 })
  const body = await req.json().catch(() => ({}))
  const idea = typeof body.idea === 'string' ? body.idea.slice(0, 80) : ''
  try {
    return Response.json({ imageUrl: await drawLibraryColoringPage(age(body.age), idea) })
  } catch (e) {
    console.error('library coloring page failed:', e)
    return Response.json({ error: e instanceof PictureError ? e.message : 'Could not draw a new page — please try again.' }, { status: 502 })
  }
}
