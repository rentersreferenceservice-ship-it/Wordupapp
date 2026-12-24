'use client'

// Anonymous activity counts for the Traffic page. A random id per device
// (no names or emails). Once the owner signs in on a device, that device's
// visits are counted as "me" (even when signed out, e.g. with a speller).
function visitorId(): string {
  try {
    let id = localStorage.getItem('wu-vid')
    if (!id) { id = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('wu-vid', id) }
    return id
  } catch { return 'unknown' }
}

export function track(event: string, detail?: string) {
  try {
    if (typeof window === 'undefined') return
    const me = !!(localStorage.getItem('wu-me') || localStorage.getItem('wu-no-track'))
    let referrer: string | undefined
    // Where they came from: only on the first page of a visit.
    if (event === 'page' && !sessionStorage.getItem('wu-ref')) {
      sessionStorage.setItem('wu-ref', '1')
      const utm = new URLSearchParams(location.search).get('utm_source')
      let host = ''
      try { host = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : '' } catch {}
      if (host && host.includes(location.hostname.replace(/^www\./, ''))) host = ''
      referrer = utm ? `utm:${utm}` : host || 'direct'
    }
    fetch('/api/track', {
      method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event, detail, visitor: visitorId(), path: location.pathname, referrer, me }),
    }).then(r => r.json()).then(d => { if (d?.owner) localStorage.setItem('wu-me', '1') }).catch(() => {})
  } catch {}
}
