// Sample sessions so the lender dashboard isn't empty on day one. Every one is marked
// sample: true, shown as "sample" in the dashboard, and can be cleared with one click.
const NAMES = ["Sunita", "Rekha", "Kamala", "Lakshmi", "Meena", "Savita", "Anjali", "Pushpa", "Radha", "Geeta", "Usha", "Shanti"]
const OFFICERS = [
  ["R. Yadav", "Barhaj"],
  ["S. Patil", "Baramati"],
  ["M. Kumari", "Deoria"],
  ["K. Raman", "Madurai"],
  ["P. Reddy", "Warangal"],
  ["G. Hegde", "Mysuru"],
]
const LANGS = { "R. Yadav": "hi", "S. Patil": "mr", "M. Kumari": "hi", "K. Raman": "ta", "P. Reddy": "te", "G. Hegde": "kn" }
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
    const coached = officer === "M. Kumari" && i % 12 === 2 // a pattern the dashboard should catch
    // one in twelve sessions stops partway (a call, a crowd at the branch): only some facts reached
    const stopped = !coached && i % 12 === 7
    const facts = Object.entries(FIRST_TRY).map(([f, p], k) => {
      if (stopped && k >= 3) return { f, tries: 0, firstTry: false, passed: false, grade: null, grades: [], disclosed: k < 4, unclear: 0, askedOfficer: false, helped: false, ms: [], via: [] }
      const first = coached ? true : r() < p
      const tries = first ? 1 : 2
      const passed = first || r() < 0.8
      const approx = passed && f !== "earlyPayoff" && f !== "total" && !coached && r() < 0.18
      const grades = [...Array(tries - 1).fill("incorrect"), passed ? (approx ? "approx" : "exact") : "incorrect"]
      const ms = Array.from({ length: tries }, () => (coached ? 700 + r() * 500 : 2600 + r() * 6000))
      const unclear = coached ? 0 : r() < 0.12 ? 1 + Math.floor(r() * 2) : 0
      return { f, tries, firstTry: first, passed, grade: passed ? (approx ? "approx" : "exact") : null, grades, disclosed: true, unclear, askedOfficer: !passed && r() < 0.3, helped: false, ms: ms.map(Math.round), via: [r() < 0.9 ? "voice" : "picture"] }
    })
    const outcome = stopped ? "incomplete" : facts.every((f) => f.passed) ? "sealed" : "handback"
    // the anti-pretending checks: a wrong statement to catch, meaning facts asked both ways, her own words, her money
    const pass = (f) => facts.find((x) => x.f === f)?.passed
    const u = r()
    const checks = stopped
      ? null
      : {
          afford: u < 0.08 ? { level: "unknown", share: null, otherLoans: null } : u < 0.16 ? { level: "over", share: 0.52 + Math.round(r() * 15) / 100, otherLoans: true } : u < 0.34 ? { level: "tight", share: 0.4 + Math.round(r() * 9) / 100, otherLoans: r() < 0.6 } : { level: "ok", share: 0.12 + Math.round(r() * 25) / 100, otherLoans: r() < 0.3 },
          trap: { fact: ["lateFee", "monthly", "inHand"][i % 3], agreed: coached ? r() < 0.5 : r() < 0.12 },
          recheck: ["total", "earlyPayoff"].filter(pass).map((f) => ({ fact: f, reason: "meaning", same: coached ? r() < 0.5 : r() < 0.92 })),
          own: pass("inHand") ? [{ fact: "inHand", credited: coached ? r() < 0.4 : r() < 0.8 }] : [],
          notSure: r() < 0.3 ? 1 + Math.floor(r() * 2) : 0,
          aprGap: i === 5 || i === 23 ? { printed: 24, computed: 26.6 } : null,
          officerAway: !coached && r() < 0.92,
        }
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
      keepAudio: r() < 0.6,
      consentAt: new Date(started + 20000).toISOString(),
      kfs: "sample",
      needsReview: outcome !== "sealed",
      outcome,
      started,
      ended: started + Math.round(minutes * 60000),
      facts,
      asked: r() < 0.4 ? ["missPayment"] : [],
      checks,
      received: started,
      sample: true,
      voucher: outcome === "sealed" ? `RC20-SAMP-${String(i).padStart(4, "0")}` : undefined,
    })
  }
  return out
}
