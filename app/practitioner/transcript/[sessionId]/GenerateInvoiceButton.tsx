'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function GenerateInvoiceButton({ sessionId, hasInvoice }: { sessionId: string; hasInvoice: boolean }) {
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  async function handleGenerate() {
    setLoading(true)
    const res = await fetch('/api/practitioner/invoice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    })
    const data = await res.json()
    if (data.invoiceId) {
      router.push(`/practitioner/invoice/${data.invoiceId}`)
    } else {
      alert(data.error ?? 'Failed to generate invoice')
      setLoading(false)
    }
  }

  return (
    <button
      onClick={handleGenerate}
      disabled={loading}
      className="bg-[#2a1f17] text-white border-2 border-[#a08060] px-4 py-2 rounded-lg text-sm font-medium hover:bg-[#5a4a3a] disabled:opacity-60 transition-colors"
    >
      {loading ? 'Creating…' : hasInvoice ? '+ New Invoice' : 'Generate Invoice'}
    </button>
  )
}
