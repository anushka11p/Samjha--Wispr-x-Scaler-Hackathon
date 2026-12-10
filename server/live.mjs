/*
  Live sessions: the officer's console (/#/officer) and her kiosk (/#/b/CODE), linked only by a
  short code. Held in memory, never written to disk, and forgotten two hours after the last news.

  - The kiosk gets the loan to explain, and tells the server where she is: waiting, in progress,
    needs you (which facts), passed. Never what she answered: that goes, as today, only in the
    finished session the kiosk sends to /api/sessions, which the server signs.
  - The console sees that status only. It can say "I explained it in person" while a fact needs
    the officer (the kiosk then asks her just those again), or stop the check with a typed reason:
    an override, which the dashboard shows as a flag next to the coaching flag.
  - Nothing here can mark a fact understood: only her answers on the kiosk can.
*/

export const LIVE_TTL = 2 * 60 * 60 * 1000
/** no 0/O, 1/I/L, 2/Z, 5/S, 8/B: easy to read out and type */
export const CODE_CHARS = "ACDEFHJKMNPRTUVWXY34679"
export const LIVE_STATUSES = ["waiting", "inProgress", "needsYou", "passed", "stopped"]
const LANGS = ["hi", "mr", "ta", "kn", "bn", "te", "gu", "pa", "ml", "or", "en"]
const FACTS = ["inHand", "monthly", "total", "lateFee", "earlyPayoff"]
/** The facts a situation can test (src/lib/coverage.ts COVER_FACTS): at her seal, those to recap in person. */
const COVER = ["instalment", "lateFee", "grace", "contact", "total", "earlyPayoff"]

/** A six-character code that no live session has now. */
export function newCode(taken, rnd = Math.random) {
  for (;;) {
    let c = ""
    for (let i = 0; i < 6; i++) c += CODE_CHARS[Math.floor(rnd() * CODE_CHARS.length) % CODE_CHARS.length]
    if (!taken.has(c)) return c
  }
}

const str = (x, n) => (typeof x === "string" ? x.slice(0, n) : "")
const pos = (x) => Number.isFinite(x) && x > 0
const nonNeg = (x) => Number.isFinite(x) && x >= 0

/** The loan as the kiosk needs it, with only known fields; null if its numbers can't be explained. */
function cleanLoan(l) {
  if (!l || typeof l !== "object") return null
  if (!pos(l.amount) || !pos(l.emi) || !Number.isInteger(l.months) || l.months < 1 || l.months > 120) return null
  if (!nonNeg(l.processingFee) || !nonNeg(l.lateFee) || !l.foreclosure || !nonNeg(l.foreclosure.pct) || !nonNeg(l.foreclosure.withinMonths)) return null
  const loan = {
    id: str(l.id, 40),
    lender: str(l.lender, 80),
    product: str(l.product, 80),
    borrower: { name: str(l.borrower?.name, 80), place: str(l.borrower?.place, 80) },
    officer: str(l.officer, 80),
    amount: l.amount,
    processingFee: l.processingFee,
    months: l.months,
    emi: l.emi,
    lateFee: l.lateFee,
    foreclosure: { pct: l.foreclosure.pct, withinMonths: l.foreclosure.withinMonths },
    grievance: str(l.grievance, 200),
  }
  if (nonNeg(l.printedApr)) loan.printedApr = l.printedApr
  if (Number.isInteger(l.graceDays) && l.graceDays >= 0 && l.graceDays <= 30) loan.graceDays = l.graceDays
  if (Number.isInteger(l.dueDay) && l.dueDay >= 1 && l.dueDay <= 28) loan.dueDay = l.dueDay
  return loan.id ? loan : null
}

function cleanSettings(x = {}) {
  return {
    handsFree: x.handsFree !== false,
    fastVoice: !!x.fastVoice,
    voiceEngine: x.voiceEngine === "phone" ? "phone" : "natural",
    speaker: str(x.speaker, 20),
    recordAudio: !!x.recordAudio,
  }
}

export function createLive(body, code, now = Date.now()) {
  const loan = cleanLoan(body?.loan)
  if (!loan || !LANGS.includes(body?.lang)) return null
  return { code, loan, lang: body.lang, settings: cleanSettings(body.settings), status: "waiting", facts: [], recap: [], explained: 0, reason: null, created: now, updated: now }
}

/** What the kiosk gets: the loan to explain, how to say it, and the officer's two actions. */
export const liveForKiosk = (l) => ({ code: l.code, loan: l.loan, lang: l.lang, settings: l.settings, status: l.status, explained: l.explained })

/** What the officer's console gets: where she is, never what she said; at her seal, the facts never asked, to recap in person. */
export const liveForOfficer = (l) => ({ code: l.code, status: l.status, facts: l.facts, recap: l.recap ?? [], explained: l.explained, reason: l.reason, updated: l.updated })

/** The kiosk's news: a known status (never "stopped": only the officer stops) and known facts. */
export function applyStatus(l, b, now = Date.now()) {
  if (l.status === "stopped" || !LIVE_STATUSES.includes(b?.status) || b.status === "stopped") return l
  const facts = b.status === "needsYou" && Array.isArray(b.facts) ? FACTS.filter((f) => b.facts.includes(f)) : []
  const recap = b.status === "passed" && Array.isArray(b.recap) ? COVER.filter((f) => b.recap.includes(f)) : []
  return { ...l, status: b.status, facts, recap, updated: now }
}

/** The officer explained the facts in person: the kiosk asks her just those again. */
export const explained = (l, now = Date.now()) => (l.status === "needsYou" ? { ...l, explained: l.explained + 1, updated: now } : l)

/**
  The officer stops the check. It needs a reason in their own words (10 characters or more), and
  becomes a flag on the dashboard: who, which loan, when, where she was. Null if there's no reason,
  or nothing to stop.
*/
export function normalizeOverride(l, b, now = Date.now()) {
  const reason = typeof b?.reason === "string" ? b.reason.trim().replace(/\s+/g, " ").slice(0, 300) : ""
  if (reason.length < 10 || l.status === "stopped" || l.status === "passed") return null
  const flag = { id: `${l.code}-${now}`, code: l.code, loanId: l.loan.id, officer: l.loan.officer, lang: l.lang, reason, at: now, status: l.status, facts: l.facts }
  return { flag, stopped: { ...l, status: "stopped", reason, updated: now } }
}

/** Forget sessions with no news for two hours. */
export function pruneLive(m, now = Date.now()) {
  for (const [code, l] of m) if (now - l.updated > LIVE_TTL) m.delete(code)
  return m
}
