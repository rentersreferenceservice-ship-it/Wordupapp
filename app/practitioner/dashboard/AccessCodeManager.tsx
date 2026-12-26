'use client'

import { useState, useEffect } from 'react'

interface CodeData {
  id: string
  code: string
  is_active: boolean
}

interface Redemption {
  userId: string
  email: string
  joinedAt: string | null
  active: boolean
}

interface RedemptionResponse {
  redemptions: Redemption[]
}

export default function AccessCodeManager() {
  const [codeData, setCodeData] = useState<CodeData | null>(null)
  const [redemptions, setRedemptions] = useState<Redemption[]>([])

  const [loading, setLoading] = useState(true)
  const [working, setWorking] = useState(false)
  const [toggling, setToggling] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  async function loadData() {
    const [codeRes, redemptionRes]: [{ code: CodeData | null }, RedemptionResponse] = await Promise.all([
      fetch('/api/practitioner/codes').then(r => r.json()),
      fetch('/api/practitioner/codes/redemptions').then(r => r.json()),
    ])
    setCodeData(codeRes.code ?? null)
    setRedemptions(redemptionRes.redemptions ?? [])

    setLoading(false)
  }

  useEffect(() => { loadData() }, [])

  async function generateCode() {
    if (!confirm(codeData ? 'This will deactivate your current code. All clients will need to use the new link. Continue?' : 'Generate a client access code?')) return
    setWorking(true)
    await fetch('/api/practitioner/codes', { method: 'POST' })
    await loadData()
    setWorking(false)
  }

  async function toggleCode() {
    if (!codeData) return
    setWorking(true)
    await fetch('/api/practitioner/codes', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ codeId: codeData.id, isActive: !codeData.is_active }),
    })
    setCodeData({ ...codeData, is_active: !codeData.is_active })
    setWorking(false)
  }

  async function toggleFamily(familyUserId: string, isActive: boolean) {
    setToggling(familyUserId)
    await fetch('/api/practitioner/codes/redemptions', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ familyUserId, isActive }),
    })
    setRedemptions(prev => prev.map(r => r.userId === familyUserId ? { ...r, active: isActive } : r))
    setToggling(null)
  }

  function copyLink() {
    if (!codeData) return
    navigator.clipboard.writeText(`${window.location.origin}/join/${codeData.code}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (loading) return null

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
      <h2 className="text-lg font-semibold text-gray-900 mb-1">Client Access Code</h2>
      <p className="text-xs text-gray-400 mb-4">Share this link with families so they can create a free account linked to your practice.</p>

      {!codeData ? (
        <button
          onClick={generateCode}
          disabled={working}
          className="bg-[#2a1f17] text-[#fdf9f4] hover:bg-[#5a4a3a] px-4 py-2 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50"
        >
          Generate Access Code
        </button>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${codeData.is_active ? 'bg-[#C9A435] text-[#2a1f17]' : 'bg-[#f0ede8] text-[#7a6a5a]'}`}>
              {codeData.is_active ? 'Active' : 'Inactive'}
            </span>
            <span className="font-mono font-bold text-gray-800 tracking-widest text-lg">{codeData.code}</span>
          </div>

          <div className="bg-[#fdf9f4] border border-[#a08060] rounded-lg px-3 py-2 flex items-center gap-2">
            <span className="text-xs text-gray-500 truncate flex-1">
              {window.location.origin}/join/{codeData.code}
            </span>
            <button onClick={copyLink} className="text-xs font-medium text-[#8a7060] hover:text-[#2a1f17] font-semibold shrink-0">
              {copied ? '✓ Copied' : 'Copy link'}
            </button>
          </div>

          <div className="flex gap-2 flex-wrap">
            <button
              onClick={toggleCode}
              disabled={working}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 ${codeData.is_active ? 'bg-[#fdf9f4] text-[#2a1f17] border border-[#a08060] hover:bg-[#f0ede8]' : 'bg-[#2a1f17] text-[#fdf9f4] hover:bg-[#5a4a3a]'}`}
            >
              {codeData.is_active ? 'Deactivate' : 'Reactivate'}
            </button>
            <button
              onClick={generateCode}
              disabled={working}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#fdf9f4] text-[#2a1f17] border border-[#a08060] hover:bg-[#f0ede8] transition-colors disabled:opacity-50"
            >
              Generate new code
            </button>
          </div>
        </div>
      )}

      {/* Families with access */}
      <div className="mt-5 border-t border-gray-100 pt-4">
        <h3 className="text-sm font-semibold text-gray-700 mb-2">
          Families with Access
          {redemptions.length > 0 && (
            <span className="ml-1.5 text-xs font-normal text-gray-400">({redemptions.length})</span>
          )}
        </h3>

        {redemptions.length === 0 ? (
          <p className="text-xs text-gray-400">No families have joined yet.</p>
        ) : (
          <ul className="space-y-2">
            {redemptions.map(r => (
              <li key={r.userId} className="flex items-center justify-between gap-2">
                <span className={`text-xs truncate ${r.active ? 'text-gray-700' : 'text-gray-400 line-through'}`}>
                  {r.email}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${r.active ? 'bg-[#C9A435] text-[#2a1f17]' : 'bg-[#f0ede8] text-[#7a6a5a]'}`}>
                    {r.active ? 'Active' : 'Inactive'}
                  </span>
                  <button
                    onClick={() => toggleFamily(r.userId, !r.active)}
                    disabled={toggling === r.userId}
                    className={`text-xs px-2 py-0.5 rounded font-medium transition-colors disabled:opacity-50 ${r.active ? 'text-[#8a7060] hover:text-[#2a1f17]' : 'text-[#2a1f17] hover:text-[#8a7060]'}`}
                  >
                    {toggling === r.userId ? '…' : r.active ? 'Deactivate' : 'Reactivate'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
