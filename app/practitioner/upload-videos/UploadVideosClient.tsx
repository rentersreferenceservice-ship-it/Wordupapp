'use client'

import { useState } from 'react'

// Bulk session-video uploader:
// 1. choose clips (the tablet's own file screen) → each is matched to a
//    session by when it was recorded (closest session started, else calendar)
// 2. check list: student, session, invoice (ticked when the session has none)
// 3. Upload: each clip goes straight from this device to YouTube as unlisted,
//    is attached to the session transcript, then (if ticked) the invoice is
//    generated and emailed — the same steps as Generate Invoice / Email Invoice.

type Student = { id: string; name: string; rate: number | null; funderEmail: string | null }
type SessionOpt = { id: string; day: string; lessonTitle: string | null; invoiced: boolean }
type Row = {
  file: File
  recordedAt: number
  /** Start time guessed (clip length unreadable) — worth a closer look. */
  estimated?: boolean
  studentId: string | null
  sessionId: string | null
  invoice: boolean
  /** Paid on the spot — the new invoice is marked paid in full. */
  paid: boolean
  /** The session already has its video (an earlier, interrupted batch) — skipped unless asked. */
  skip: boolean
  status: 'ready' | 'uploading' | 'attaching' | 'invoicing' | 'done' | 'error'
  progress: number
  message?: string
  videoUrl?: string
  invoiceId?: string
}

// When was the clip recorded? Phones hand the browser the time a clip was
// PICKED (not recorded), so the real time is read from the clip itself:
// 1. the camera's file name (Pixel "PXL_20261227_141205123.mp4" is UTC;
//    other Android phones use local time: "VID_20261227_091205.mp4"),
// 2. the creation time stored inside MP4/MOV files (phones, iPhones),
// 3. camcorders: the time stamp is when it STOPPED, so subtract the clip's
//    length (or a typical session if the length can't be read).
const TYPICAL_MINUTES = 45
const plausible = (ms: number) => ms > Date.UTC(2015, 0, 1) && ms < Date.now() + 86_400_000

function timeFromName(name: string): number | null {
  const m = /(PXL_|VID_|IMG_|^)(\d{4})(\d{2})(\d{2})[_-](\d{2})(\d{2})(\d{2})/.exec(name)
  if (!m) return null
  const [, prefix, y, mo, d, h, mi, se] = m
  const t = prefix === 'PXL_'
    ? Date.UTC(+y, +mo - 1, +d, +h, +mi, +se)
    : new Date(+y, +mo - 1, +d, +h, +mi, +se).getTime()
  return plausible(t) ? t : null
}

// MP4/MOV: walk the top-level boxes to "moov", then read "mvhd" creation time.
async function timeFromMp4(file: File): Promise<number | null> {
  try {
    const read = async (at: number, len: number) => new DataView(await file.slice(at, Math.min(file.size, at + len)).arrayBuffer())
    let at = 0
    for (let n = 0; n < 50 && at + 8 <= file.size; n++) {
      const h = await read(at, 16)
      let size = h.getUint32(0)
      const type = String.fromCharCode(h.getUint8(4), h.getUint8(5), h.getUint8(6), h.getUint8(7))
      let header = 8
      if (size === 1) { size = Number(h.getBigUint64(8)); header = 16 } else if (size === 0) size = file.size - at
      if (size < header) return null
      if (type === 'moov') {
        const box = await read(at + header, Math.min(size - header, 1 << 20))
        for (let p = 0; p + 8 <= box.byteLength;) {
          const s = box.getUint32(p)
          const t = String.fromCharCode(box.getUint8(p + 4), box.getUint8(p + 5), box.getUint8(p + 6), box.getUint8(p + 7))
          if (t === 'mvhd') {
            const version = box.getUint8(p + 8)
            const secs = version === 1 ? Number(box.getBigUint64(p + 12)) : box.getUint32(p + 12)
            const ms = (secs - 2_082_844_800) * 1000 // seconds since 1904 → since 1970
            return plausible(ms) ? ms : null
          }
          if (s < 8) return null
          p += s
        }
        return null
      }
      at += size
    }
  } catch { /* not an MP4/MOV, or unreadable */ }
  return null
}

function clipLengthSeconds(file: File): Promise<number | null> {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file)
    const v = document.createElement('video')
    let done = false
    const finish = (d: number | null) => { if (done) return; done = true; URL.revokeObjectURL(url); v.removeAttribute('src'); resolve(d) }
    v.preload = 'metadata'
    v.onloadedmetadata = () => finish(Number.isFinite(v.duration) && v.duration > 0 ? v.duration : null)
    v.onerror = () => finish(null)
    setTimeout(() => finish(null), 8000)
    v.src = url
  })
}
async function recordingStart(file: File): Promise<{ start: number; measured: boolean }> {
  const named = timeFromName(file.name)
  if (named) return { start: named, measured: true }
  const inside = await timeFromMp4(file)
  if (inside) return { start: inside, measured: true }
  const secs = await clipLengthSeconds(file)
  return secs != null
    ? { start: file.lastModified - secs * 1000, measured: true }
    : { start: file.lastModified - TYPICAL_MINUTES * 60_000, measured: false }
}

const when = (ms: number) => new Date(ms).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const localDay = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
const dayLabel = (ms: number) => new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

export default function UploadVideosClient() {
  const [rows, setRows] = useState<Row[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [sessionsByStudent, setSessionsByStudent] = useState<Record<string, SessionOpt[]>>({})
  const [matching, setMatching] = useState(false)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')

  const studentOf = (id: string | null) => students.find(s => s.id === id)
  const sessionOf = (sid: string | null, sess: string | null) => (sid ? sessionsByStudent[sid] ?? [] : []).find(x => x.id === sess)
  const update = (i: number, patch: Partial<Row>) => setRows(prev => prev.map((r, k) => (k === i ? { ...r, ...patch } : r)))

  async function choose(files: FileList | null) {
    if (!files?.length) return
    // Keep only videos (the Files screen lets any file be picked). Camcorder
    // clips (.MTS/.M2TS) often have no video type set, so check the name too.
    const isVideo = (f: File) => f.type.startsWith('video/') || /\.(mp4|mov|m4v|mts|m2ts|avi|mkv|3gp|webm)$/i.test(f.name)
    const picked = [...files].filter(isVideo)
    if (!picked.length) { setError('None of those were video files — please choose the video clips.'); return }
    setError(''); setMatching(true)
    // Listed in the order they were recorded.
    const found = await Promise.all(picked.map(recordingStart))
    const order = picked.map((_, i) => i).sort((x, y) => found[x].start - found[y].start)
    const list = order.map(i => picked[i])
    const starts = order.map(i => found[i])
    try {
      const res = await fetch('/api/practitioner/video-uploads/match', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videos: list.map((f, i) => ({ name: f.name, recordedAt: starts[i].start })), tzOffsetMinutes: new Date().getTimezoneOffset() }),
      })
      const d = await res.json()
      if (!res.ok) throw new Error(d.error || 'Could not match the videos.')
      setStudents(d.students ?? [])
      setSessionsByStudent(d.sessionsByStudent ?? {})
      setRows(list.map((f, i) => {
        const m = d.results[i] ?? {}
        return {
          file: f, recordedAt: starts[i].start, estimated: !starts[i].measured, studentId: m.studentId ?? null, sessionId: m.sessionId ?? null,
          invoice: !!m.sessionId && !m.invoiced, paid: false, skip: !!m.hasVideo, status: 'ready', progress: 0,
        }
      }))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setMatching(false)
    }
  }

  async function uploadToYouTube(row: Row, i: number, title: string): Promise<string> {
    const t = await fetch('/api/practitioner/youtube/upload-token').then(r => r.json())
    if (!t.accessToken) throw new Error(t.error || 'YouTube is not connected.')
    const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${t.accessToken}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(row.file.size),
        'X-Upload-Content-Type': row.file.type || 'video/mp4',
      },
      body: JSON.stringify({
        snippet: { title, description: 'Word Up session video', categoryId: '27' },
        status: { privacyStatus: 'unlisted', selfDeclaredMadeForKids: false },
      }),
    })
    const uploadUrl = init.headers.get('Location')
    if (!init.ok || !uploadUrl) {
      const msg = await init.json().catch(() => ({}))
      throw new Error(msg?.error?.message ? `YouTube: ${msg.error.message}` : 'YouTube did not accept the upload.')
    }
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('PUT', uploadUrl)
      xhr.setRequestHeader('Content-Type', row.file.type || 'video/mp4')
      xhr.upload.onprogress = e => { if (e.lengthComputable) update(i, { progress: Math.round((e.loaded / e.total) * 100) }) }
      xhr.onload = () => {
        try {
          const v = JSON.parse(xhr.responseText)
          if (xhr.status >= 200 && xhr.status < 300 && v.id) resolve(`https://youtu.be/${v.id}`)
          else reject(new Error(v?.error?.message ? `YouTube: ${v.error.message}` : `Upload failed (${xhr.status}).`))
        } catch { reject(new Error(`Upload failed (${xhr.status}).`)) }
      }
      xhr.onerror = () => reject(new Error('The upload was interrupted — check the internet connection and try again.'))
      xhr.send(row.file)
    })
  }

  async function run() {
    setRunning(true); setError('')
    // Keep the screen on while uploading — a sleeping tablet pauses the browser
    // and can stop the upload. Re-asked if the page is hidden and shown again.
    type Lock = { release: () => Promise<void> }
    const wl = (navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<Lock> } }).wakeLock
    let lock: Lock | null = null
    const grab = async () => { try { lock = wl ? await wl.request('screen') : null } catch { lock = null } }
    const onVisible = () => { if (document.visibilityState === 'visible') grab() }
    await grab()
    document.addEventListener('visibilitychange', onVisible)
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]
      if (row.status === 'done' || row.skip) continue
      const st = studentOf(row.studentId)
      const title = `${st?.name ?? 'Session'} — ${dayLabel(row.recordedAt)}`
      try {
        update(i, { status: 'uploading', progress: 0, message: undefined })
        const videoUrl = await uploadToYouTube(row, i, title)
        update(i, { videoUrl })
        if (row.sessionId) {
          update(i, { status: 'attaching' })
          const a = await fetch('/api/practitioner/video-uploads/attach', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: row.sessionId, videoUrl }),
          })
          if (!a.ok) throw new Error('Uploaded, but could not attach it to the transcript.')
        }
        if (row.sessionId && row.invoice) {
          update(i, { status: 'invoicing' })
          const inv = await fetch('/api/practitioner/invoice', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: row.sessionId }),
          }).then(r => r.json())
          if (!inv.invoiceId) throw new Error(`Uploaded and attached, but the invoice wasn't created: ${inv.error ?? 'unknown problem'}`)
          update(i, { invoiceId: inv.invoiceId })
          if (row.paid) {
            // Same as ticking "Paid" on the invoice page: paid in full.
            const d = await fetch(`/api/practitioner/invoice/${inv.invoiceId}`).then(r => r.json()).catch(() => null)
            const amount = Number(d?.invoice?.amount)
            const p = await fetch(`/api/practitioner/invoice/${inv.invoiceId}`, {
              method: 'PATCH', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ isPaid: true, ...(Number.isFinite(amount) ? { amountPaid: amount } : {}) }),
            })
            if (!p.ok) throw new Error('Uploaded and invoiced, but the invoice couldn’t be marked paid. Open the invoice to mark it.')
          }
          if (st?.funderEmail) {
            const em = await fetch(`/api/practitioner/invoice/${inv.invoiceId}/email`, {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}),
            })
            if (!em.ok) throw new Error('Uploaded, attached and invoice created — but the invoice email didn’t send. Open the invoice to send it.')
          }
        }
        update(i, { status: 'done', progress: 100 })
      } catch (e) {
        update(i, { status: 'error', message: (e as Error).message })
      }
    }
    document.removeEventListener('visibilitychange', onVisible)
    try { await (lock as Lock | null)?.release() } catch {}
    setRunning(false)
  }

  const pending = rows.filter(r => r.status !== 'done' && !r.skip).length
  return (
    <div className="space-y-4">
      {/* Two ways in, because practitioners keep videos in different places:
          - the phone/tablet gallery (videos filmed on the device)
          - the Files screen (card readers, camcorders, downloads). Asking for
            "any file" is the only way Android tablets show Files instead of the
            gallery; non-video files picked there are simply ignored. */}
      <div className={`flex gap-2 flex-wrap ${running ? 'opacity-50 pointer-events-none' : ''}`}>
        <label className="inline-flex items-center gap-2 bg-[#2a1f17] text-[#fdf9f4] px-5 py-3 rounded-xl font-semibold cursor-pointer hover:bg-[#5a4a3a]">
          💾 Files or card reader
          <input type="file" multiple className="hidden" onChange={e => choose(e.target.files)} />
        </label>
        <label className="inline-flex items-center gap-2 bg-[#fdf9f4] text-[#2a1f17] border-2 border-[#a08060] px-5 py-3 rounded-xl font-semibold cursor-pointer hover:bg-[#f0ede8]">
          📱 Phone or tablet videos
          <input type="file" accept="video/*" multiple className="hidden" onChange={e => choose(e.target.files)} />
        </label>
      </div>
      {rows.length > 0 && !running && <p className="text-xs text-gray-400">Choosing again replaces the list below.</p>}
      {matching && <p className="text-sm text-[#5a4a3a]">Matching the videos to your sessions…</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {rows.length > 0 && (
        <>
          <ul className="space-y-3">
            {rows.map((r, i) => {
              const st = studentOf(r.studentId)
              const sessions = r.studentId ? sessionsByStudent[r.studentId] ?? [] : []
              const sess = sessionOf(r.studentId, r.sessionId)
              const locked = running || r.status === 'done'
              return (
                <li key={i} className={`border-2 rounded-2xl p-4 bg-white ${r.status === 'error' ? 'border-red-300' : r.status === 'done' ? 'border-[#C9A435]' : 'border-[#e8d79f]'}`}>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <p className="font-semibold text-gray-900">🎬 Started {r.estimated ? 'about ' : ''}{when(r.recordedAt)}</p>
                    <p className="text-xs text-gray-400">{r.file.name} · {(r.file.size / 1e6).toFixed(0)} MB</p>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2 mt-2">
                    <label className="text-sm">
                      <span className="block text-xs font-semibold text-gray-500 mb-0.5">Student</span>
                      <select disabled={locked} value={r.studentId ?? ''} className="w-full border border-gray-300 rounded-lg px-2 py-2 bg-white"
                        onChange={e => {
                          const sid = e.target.value || null
                          const first = sid ? (sessionsByStudent[sid] ?? []).find(x => x.day === localDay(r.recordedAt)) ?? null : null
                          update(i, { studentId: sid, sessionId: first?.id ?? null, invoice: !!first && !first.invoiced, skip: false })
                        }}>
                        <option value="">— Choose the student —</option>
                        {students.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </select>
                    </label>
                    <label className="text-sm">
                      <span className="block text-xs font-semibold text-gray-500 mb-0.5">Session</span>
                      <select disabled={locked || !r.studentId} value={r.sessionId ?? ''} className="w-full border border-gray-300 rounded-lg px-2 py-2 bg-white"
                        onChange={e => { const id = e.target.value || null; const s2 = sessions.find(x => x.id === id); update(i, { sessionId: id, invoice: !!s2 && !s2.invoiced, skip: false }) }}>
                        <option value="">No session — just upload the video</option>
                        {sessions.map(s => <option key={s.id} value={s.id}>{s.day} · {s.lessonTitle ?? 'Session'}{s.invoiced ? ' (invoiced)' : ''}</option>)}
                      </select>
                    </label>
                  </div>
                  {r.sessionId && (
                    sess?.invoiced
                      ? <p className="text-sm text-gray-500 mt-2">✓ Already invoiced — no new invoice.</p>
                      : (
                        <>
                        <label className="flex items-start gap-2 mt-2 text-sm cursor-pointer">
                          <input type="checkbox" disabled={locked} checked={r.invoice} onChange={e => update(i, { invoice: e.target.checked, ...(e.target.checked ? {} : { paid: false }) })} className="mt-0.5 w-5 h-5 accent-[#2a1f17]" />
                          <span>
                            {st?.funderEmail
                              ? <>Create the invoice{st.rate != null ? <> (<b>${Number(st.rate).toFixed(2)}</b>)</> : null} and email it to <b>{st.funderEmail}</b></>
                              : <>Create the invoice{st?.rate != null ? <> (<b>${Number(st.rate).toFixed(2)}</b>)</> : null} — <span className="text-[#8a7060]">no funder email on file, so it won&apos;t be emailed</span></>}
                          </span>
                        </label>
                        {r.invoice && (
                          <label className="flex items-center gap-2 mt-1 ml-7 text-sm cursor-pointer">
                            <input type="checkbox" disabled={locked} checked={r.paid} onChange={e => update(i, { paid: e.target.checked })} className="w-5 h-5 accent-[#C9A435]" />
                            <span>💵 Already paid — mark it paid</span>
                          </label>
                        )}
                        </>
                      )
                  )}
                  {r.skip && r.status === 'ready' && (
                    <p className="text-sm text-[#5a4a3a] mt-2">✓ This session already has its video, so it won&apos;t be uploaded again.{' '}
                      <button type="button" disabled={locked} onClick={() => update(i, { skip: false })} className="underline">Upload anyway</button></p>
                  )}
                  {!r.studentId && <p className="text-sm text-[#8a7060] mt-2">Couldn&apos;t tell who this is — choose the student (or leave it to just upload the video).</p>}

                  {r.status !== 'ready' && (
                    <div className="mt-2 text-sm">
                      {r.status === 'uploading' && (
                        <div>
                          <div className="h-2 rounded-full bg-[#f0ede8] overflow-hidden"><div className="h-full bg-[#C9A435] transition-all" style={{ width: `${r.progress}%` }} /></div>
                          <p className="text-xs text-gray-500 mt-1">Uploading to YouTube… {r.progress}%</p>
                        </div>
                      )}
                      {r.status === 'attaching' && <p className="text-[#5a4a3a]">Attaching to the transcript…</p>}
                      {r.status === 'invoicing' && <p className="text-[#5a4a3a]">Creating{st?.funderEmail ? ' and emailing' : ''} the invoice…</p>}
                      {r.status === 'done' && (
                        <p className="text-[#2a1f17]">✓ Done —
                          {r.videoUrl && <> <a href={r.videoUrl} target="_blank" rel="noopener noreferrer" className="underline">video</a></>}
                          {r.sessionId && <> · <a href={`/practitioner/transcript/${r.sessionId}`} className="underline">transcript</a></>}
                          {r.invoiceId && <> · <a href={`/practitioner/invoice/${r.invoiceId}`} className="underline">invoice{r.paid ? ' (paid' : ''}{st?.funderEmail ? (r.paid ? ', emailed)' : ' (emailed)') : (r.paid ? ')' : '')}</a></>}
                        </p>
                      )}
                      {r.status === 'error' && <p className="text-red-600">{r.message}</p>}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          {pending > 0 && (
            <div className="sticky bottom-3">
              <button type="button" onClick={run} disabled={running}
                className="w-full bg-[#C9A435] text-[#2a1f17] border-2 border-[#ab8b2d] py-3 rounded-xl text-lg font-bold shadow-lg disabled:opacity-70">
                {running ? 'Uploading… keep this page open (the screen stays on)' : `⬆️ Upload ${pending} video${pending === 1 ? '' : 's'}`}
              </button>
            </div>
          )}
          {!running && pending === 0 && <p className="text-center text-lg font-semibold text-[#2a1f17]">🎉 All done!</p>}
        </>
      )}
    </div>
  )
}
