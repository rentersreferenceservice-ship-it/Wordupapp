import { MetadataRoute } from 'next'
import { getSupabase } from '@/lib/supabase'

export const revalidate = 3600 // rebuilt at most once an hour

// Google's map of the site: the main pages plus every public lesson and flip book.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = 'https://wordups2c.com'
  const now = new Date()
  const pages: MetadataRoute.Sitemap = [
    { url: base,                              lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: `${base}/lessons`,                 lastModified: now, changeFrequency: 'daily',  priority: 1 },
    { url: `${base}/generate`,                lastModified: now, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${base}/books`,                   lastModified: now, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/type-to-talk`,            lastModified: now, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${base}/ocular-motor-games`,      lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/calm`,                    lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/motor-planning`,          lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/about`,                   lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/our-practice`,            lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/practitioner-services`,   lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${base}/parent-resources`,        lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${base}/practice-tools`,          lastModified: now, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${base}/practitioner-minute`,     lastModified: now, changeFrequency: 'weekly',  priority: 0.6 },
    { url: `${base}/donate`,                  lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${base}/contact`,                 lastModified: now, changeFrequency: 'yearly',  priority: 0.6 },
  ]
  try {
    const supabase = getSupabase()
    const [{ data: lessons }, { data: books }] = await Promise.all([
      supabase.from('lessons').select('id, created_at').is('practitioner_id', null).order('created_at', { ascending: false }).limit(5000),
      supabase.from('books').select('id, updated_at').eq('visibility', 'public').limit(5000),
    ])
    for (const l of lessons ?? []) pages.push({ url: `${base}/lessons/${l.id}`, lastModified: new Date(l.created_at as string), changeFrequency: 'monthly', priority: 0.7 })
    for (const b of books ?? []) pages.push({ url: `${base}/books/${b.id}`, lastModified: new Date(b.updated_at as string), changeFrequency: 'monthly', priority: 0.6 })
  } catch { /* the main pages are still listed */ }
  return pages
}
