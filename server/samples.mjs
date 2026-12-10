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
    // the checks that cost her nothing: her first answer to the "no" question, "not sure"
    const u = r()
    const checks = stopped
      ? null
      : {
          trap: { fact: ["total", "earlyPayoff"][i % 2], agreed: coached ? r() < 0.5 : r() < 0.12 },
          notSure: r() < 0.3 ? 1 + Math.floor(r() * 2) : 0,
          aprGap: i === 5 || i === 23 ? { printed: 24, computed: 26.6 } : null,
          officerAway: !coached && r() < 0.92,
        }
    const started = now - Math.round((i * 9.3 + r() * 6) * 3600 * 1000)
    const minutes = coached ? 2.1 + r() : 3.6 + r() * 2.4
    const consentVoice = r() < 0.94
    const keepAudio = r() < 0.6
    // this draw once chose what she asked Sakhi, which is hers and never sent: kept so the samples stay the same
    r()
    out.push({
      id: `sample-${i + 1}`,
      loanId: `DHR-2026-${String(500 + i).padStart(4, "0")}`,
      lender: "Dhara Gramin Finance (demo)",
      officer,
      branch,
      borrower: NAMES[i % NAMES.length],
      lang: LANGS[officer],
      voice: "sarvam",
      consentVoice,
      keepAudio,
      consentAt: new Date(started + 20000).toISOString(),
      kfs: "sample",
      needsReview: outcome !== "sealed",
      outcome,
      started,
      ended: started + Math.round(minutes * 60000),
      facts,
      checks,
      // as the phone measures them (machine.ts metrics): the five questions have no profile, and a
      // check that stopped partway has no check time. Made up for the sample, not measured
      metrics: {
        profileMs: null,
        checkMs: stopped ? null : Math.round(minutes * 60000 * 0.8),
        repeats: facts.filter((f) => f.tries > 1).length,
        micFails: facts.reduce((a, f) => a + f.unclear, 0),
      },
      received: started,
      sample: true,
      voucher: outcome === "sealed" ? `RC20-SAMP-${String(i).padStart(4, "0")}` : undefined,
    })
  }
  return out
}

/** Sample support asks (Sarathi's red days, with her yes), marked sample: true like the sessions. */
export function sampleSupport() {
  const now = Date.now()
  const day = 86400000
  const rows = [
    ["DHR-2026-0291", "hi", "sarathi", 0.2, "open"],
    ["DHR-2026-0318", "mr", "sarathi", 0.6, "open"],
    ["DHR-2026-0144", "hi", "twoLate", 1.4, "open"],
    ["DHR-2026-0352", "ta", "noMoney", 2.1, "done"],
    ["DHR-2026-0207", "kn", "sarathi", 3.5, "done"],
  ]
  return rows.map(([loanId, lang, reason, ago, status], i) => ({ id: `sample-support-${i}`, loanId, sessionId: `sample-${i}`, lang, reason, at: now - ago * day, status, sample: true }))
}

/** Sample overrides: an officer stopped the check, with a reason in their own words. Marked sample. */
export function sampleOverrides() {
  const now = Date.now()
  const day = 86400000
  const rows = [
    ["M. Kumari", "Deoria", "DHR-2026-0233", "hi", "Borrower's husband wanted to leave, she said she understood already", "needsYou", ["total"], 0.4],
    ["R. Yadav", "Barhaj", "DHR-2026-0261", "hi", "Power cut, the tablet died halfway; will redo at her next visit", "inProgress", [], 2.2],
  ]
  return rows.map(([officer, branch, loanId, lang, reason, status, facts, ago], i) => ({ id: `sample-override-${i}`, code: "SAMPLE", loanId, officer, branch, lang, reason, at: now - ago * day, status, facts, sample: true }))
}

/** Sample running totals by kind of work, so the chart isn't empty on day one. */
export function sampleTally() {
  return { dairy: { sessions: 14, sealed: 11 }, vendor: { sessions: 9, sealed: 7 }, dailyWage: { sessions: 7, sealed: 4 }, tailoring: { sessions: 5, sealed: 4 }, farming: { sessions: 4, sealed: 2 } }
}

/*
  Sample sessions of the situation check (scenarios.ts), kept apart from sampleSessions() so the
  older samples don't change. Marked sample: true like the rest. Minutes are set longer than the
  five questions: what we expect, not a measured result (the README says so).
*/
// where each sample situation came from, as the phone records it: copies of scenarios.ts
// TEMPLATE_VERSION, scenario-lines.ts REVIEW_STATUS and coverage.ts (fair-dashboard.test.ts checks they match)
const TEMPLATE_V = 2
const REVIEW = { hi: "team", en: "team", mr: "drafted", ta: "drafted", kn: "drafted" }
const COVER = ["instalment", "lateFee", "grace", "contact", "total", "earlyPayoff"]
const CHOICE_TESTS = { green: "instalment", amber: "grace", red: "contact" }
function provenance(light, fact, ok, nth, lang) {
  // amber: late, but inside the grace days her paper states; otherwise past them
  const [rule, number] =
    fact === "lateFee" ? (light === "amber" ? ["inGrace", "grace"] : ["afterGrace", "lateFee"]) : fact === "monthly" ? ["instalment", "instalment"] : fact === "total" ? ["total", "total"] : [nth % 2 ? "payoffFree" : "payoffCharged", "earlyPayoff"]
  const tests = COVER.filter((f) => f === CHOICE_TESTS[light] || f === number)
  return { tests, shown: ok ? tests : [], rule, v: TEMPLATE_V, review: REVIEW[lang] ?? "drafted" }
}

const SCEN_OFFICERS = [
  ["R. Yadav", "Barhaj", "hi"],
  ["S. Patil", "Baramati", "mr"],
  ["K. Raman", "Madurai", "ta"],
  ["G. Hegde", "Mysuru", "kn"],
]
export function sampleScenarioSessions(count = 12) {
  const r = rng(1312)
  const now = Date.now()
  const out = []
  const CHOICE = { green: 0.86, amber: 0.58, red: 0.72 }
  const NUMBER_FACTS = ["monthly", "total", "lateFee", "earlyPayoff"]
  for (let i = 0; i < count; i++) {
    const [officer, branch, lang] = SCEN_OFFICERS[i % SCEN_OFFICERS.length]
    const scenarios = []
    let streak = 0
    while (scenarios.length < 3 && streak < 2) {
      const u = r()
      const light = u < 0.3 ? "green" : u < 0.65 ? "amber" : "red"
      const fact = NUMBER_FACTS[Math.floor(r() * NUMBER_FACTS.length)]
      const choiceOk = r() < CHOICE[light]
      const numberOk = choiceOk ? r() < 0.86 : null
      const ok = choiceOk && numberOk === true
      streak = ok ? streak + 1 : 0
      scenarios.push({ light, fact, choiceOk, numberOk, ok, ms: Math.round(3500 + r() * 7000), ...provenance(light, fact, ok, scenarios.length, lang) })
    }
    const sealed = streak >= 2
    // the late fee holds the choices; each situation's number is its own fact
    const choices = scenarios.map((x) => x.choiceOk)
    const facts = ["inHand", "monthly", "total", "lateFee", "earlyPayoff"].map((f) => {
      const nums = scenarios.filter((x) => x.fact === f && x.numberOk !== null).map((x) => x.numberOk)
      const answers = f === "lateFee" ? [...choices, ...nums] : nums
      const tries = answers.length
      const passed = tries > 0 && answers[answers.length - 1] === true && (f !== "lateFee" || choices[choices.length - 1])
      const ms = Array.from({ length: tries }, () => Math.round(2800 + r() * 6000))
      return { f, tries, firstTry: tries > 0 && answers[0] === true, passed: tries > 0 && (sealed || passed), grade: tries > 0 && (sealed || passed) ? "exact" : null, grades: answers.map((a) => (a ? "exact" : "incorrect")), disclosed: true, unclear: 0, askedOfficer: false, helped: false, ms, via: tries ? ["picture"] : [] }
    })
    const started = now - Math.round((i * 11.7 + r() * 5) * 3600 * 1000)
    const minutes = 4 + r() * 1.6
    // a returning borrower's profile is skipped; a new one takes about a minute or two
    const profileMs = i % 3 === 2 ? null : 50000 + ((i * 7919) % 60000)
    out.push({
      id: `sample-sc-${i + 1}`,
      loanId: `DHR-2026-${String(700 + i).padStart(4, "0")}`,
      lender: "Dhara Gramin Finance (demo)",
      officer,
      branch,
      borrower: NAMES[(i + 5) % NAMES.length],
      lang,
      voice: "sarvam",
      consentVoice: true,
      keepAudio: r() < 0.6,
      consentAt: new Date(started + 20000).toISOString(),
      kfs: "sample",
      needsReview: !sealed,
      outcome: sealed ? "sealed" : "handback",
      started,
      ended: started + Math.round(minutes * 60000),
      facts,
      checks: { trap: null, notSure: 0, aprGap: null, officerAway: r() < 0.9 },
      mode: "scenario",
      scenarios,
      // made up for the sample, not measured: each wrong situation is told again, more simply
      metrics: { profileMs, checkMs: Math.round(minutes * 60000) - (profileMs ?? 0) - 45000, repeats: scenarios.filter((x) => !x.ok).length, micFails: 0 },
      received: started,
      sample: true,
      voucher: sealed ? `RC20-SAMS-${String(i).padStart(4, "0")}` : undefined,
    })
  }
  return out
}
