'use client'

export default function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      className="bg-[#2a1f17] text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-[#5a4a3a] transition-colors"
    >
      Download / Print PDF
    </button>
  )
}
