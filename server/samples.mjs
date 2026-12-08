// Sample sessions so the lender dashboard isn't empty on day one. Every one is marked
// sample: true, shown as "sample" in the dashboard, and can be cleared with one click.
const NAMES = ["Sunita", "Rekha", "Kamala", "Lakshmi", "Meena", "Savita", "Anjali", "Pushpa", "Radha", "Geeta", "Usha", "Shanti"]
const OFFICERS = [
  ["R. Yadav", "Barhaj"],
  ["S. Patil", "Baramati"],
  ["M. Kumari", "Deoria"],
  ["K. Raman", "Madurai"],
]
const LANGS = { "R. Yadav": "hi", "S. Patil": "mr", "M. Kumari": "hi", "K. Raman": "ta" }
// how often each fact is understood on the first try, from easiest to hardest
const FIRST_TRY = { inHand: 0.88, monthly: 0.9, total: 0.71, lateFee: 0.56, earlyPayoff: 0.64 }

function rng(seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function sampleSessions(count = 36) {
  const r = rng(2026)
  const now = Date.now()
  const out = []
  for (let i = 0; i < count; i++) {
    const [officer, branch] = OFFICERS[i % OFFICERS.length]
    const coached = officer === "M. Kumari" && i % 3 === 0 // a pattern the dashboard should catch
    const facts = Object.entries(FIRST_TRY).map(([f, p]) => {
      const first = coached ? true : r() < p
      const tries = first ? 1 : r() < 0.75 ? 2 : 3
      const passed = first || tries < 3 || r() < 0.4
      const ms = Array.from({ length: tries }, () => (coached ? 700 + r() * 500 : 2600 + r() * 6000))
      return { f, tries, firstTry: first, passed, ms: ms.map(Math.round), via: [r() < 0.9 ? "voice" : "picture"] }
    })
    const outcome = facts.every((f) => f.passed) ? "sealed" : "handback"
    const started = now - Math.round((i * 9.3 + r() * 6) * 3600 * 1000)
    const minutes = coached ? 2.1 + r() : 3.6 + r() * 2.4
    out.push({
      id: `sample-${i + 1}`,
      loanId: `DHR-2026-${String(500 + i).padStart(4, "0")}`,
      lender: "Dhara Gramin Finance (demo)",
      officer,
      branch,
      borrower: NAMES[i % NAMES.length],
      lang: LANGS[officer],
      voice: "sarvam",
      consentVoice: r() < 0.94,
      outcome,
      started,
      ended: started + Math.round(minutes * 60000),
      facts,
      asked: r() < 0.4 ? ["missPayment"] : [],
      received: started,
      sample: true,
      voucher: outcome === "sealed" ? `RC20-SAMP-${String(i).padStart(4, "0")}` : undefined,
    })
  }
  return out
}
