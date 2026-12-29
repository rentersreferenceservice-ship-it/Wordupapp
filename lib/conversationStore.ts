import { getSupabase } from './supabase'

// Tablet to Tablet conversations, saved automatically while a signed-in
// practitioner is in one — so a conversation is never lost if a tablet resets
// or "Save to a speller's record" doesn't go through. Kept in a PRIVATE
// storage bucket, one JSON file per conversation:
//   tt-conversations/<practitionerId>/<code>.json

const BUCKET = 'tt-conversations'

export type ConvMessage = { id?: string; name: string; text: string; at: number }
export type Conversation = {
  code: string
  messages: ConvMessage[]
  startedAt: number
  updatedAt: number
  /** Words typed on a tablet but never sent (latest per person). */
  drafts?: ConvMessage[]
  /** Set once it's saved to a speller's record. */
  sessionId?: string
  studentId?: string
  studentName?: string
}

let bucketReady: Promise<unknown> | null = null
function store() {
  const s = getSupabase()
  bucketReady ??= s.storage.createBucket(BUCKET, { public: false }).catch(() => {})
  return { s, bucket: () => s.storage.from(BUCKET) }
}
const path = (practitionerId: string, code: string) => `${practitionerId}/${code.replace(/[^A-Za-z0-9]/g, '')}.json`

export async function getConversation(practitionerId: string, code: string): Promise<Conversation | null> {
  const { bucket } = store(); await bucketReady
  const { data } = await bucket().download(path(practitionerId, code))
  if (!data) return null
  try { return JSON.parse(await data.text()) as Conversation } catch { return null }
}

async function put(practitionerId: string, c: Conversation) {
  const { bucket } = store(); await bucketReady
  const { error } = await bucket().upload(path(practitionerId, c.code), new Blob([JSON.stringify(c)], { type: 'application/json' }), { upsert: true, contentType: 'application/json' })
  if (error) throw new Error(error.message)
}

/** Merges new messages into the saved conversation (never loses any). */
export async function saveConversation(practitionerId: string, code: string, messages: ConvMessage[], drafts?: ConvMessage[]): Promise<Conversation> {
  const old = await getConversation(practitionerId, code)
  const key = (m: ConvMessage) => m.id ?? `${m.at}|${m.name}|${m.text}`
  const byKey = new Map<string, ConvMessage>()
  for (const m of [...(old?.messages ?? []), ...messages]) {
    if (typeof m?.text !== 'string' || !m.text.trim()) continue
    byKey.set(key(m), { id: m.id, name: String(m.name ?? '').slice(0, 60), text: m.text.slice(0, 5000), at: Number(m.at) || Date.now() })
  }
  const all = [...byKey.values()].sort((a, b) => a.at - b.at).slice(-3000)
  const cleanDrafts = drafts === undefined ? old?.drafts
    : drafts.filter(d => typeof d?.text === 'string' && d.text.trim()).slice(0, 10).map(d => ({ name: String(d.name ?? '').slice(0, 60), text: d.text.slice(0, 5000), at: Number(d.at) || Date.now() }))
  const first = all[0]?.at ?? cleanDrafts?.[0]?.at
  const c: Conversation = { ...(old ?? {}), code, messages: all, drafts: cleanDrafts, startedAt: old?.startedAt ?? first ?? Date.now(), updatedAt: Date.now() }
  await put(practitionerId, c)
  return c
}

export async function markConversationSaved(practitionerId: string, code: string, info: { sessionId: string; studentId: string; studentName: string }) {
  const c = await getConversation(practitionerId, code)
  if (c) await put(practitionerId, { ...c, ...info })
}

/** Newest first, without the messages (just a preview). */
export async function listConversations(practitionerId: string): Promise<(Omit<Conversation, 'messages'> & { count: number; names: string[]; preview: string })[]> {
  const { bucket } = store(); await bucketReady
  const { data: files } = await bucket().list(practitionerId, { limit: 200, sortBy: { column: 'updated_at', order: 'desc' } })
  const out = await Promise.all((files ?? []).filter(f => f.name.endsWith('.json')).map(async f => {
    const c = await getConversation(practitionerId, f.name.replace(/\.json$/, ''))
    if (!c) return null
    const { messages, ...rest } = c
    const every = [...messages, ...(c.drafts ?? [])]
    return { ...rest, count: messages.length, names: [...new Set(every.map(m => m.name).filter(Boolean))], preview: every[0]?.text.slice(0, 80) ?? '' }
  }))
  return out.filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => b.updatedAt - a.updatedAt)
}
