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

  Who may do what. The console gets a key of its own when it starts the session (officerKey), and
  only that key reads her status, says "explained" or stops the check. Her screen opens the code
  once (claimKiosk) and gets its own key (kioskKey): only that screen gets the loan, and only it
  sends where she is. A second screen with the same code is refused. A code no screen opened
  closes after fifteen minutes. Opening a code is the one step a guess can take: twenty refused
  opens from one address, and it can't open a code for ten minutes (limited). Every other step
  needs a key, which can't be guessed; without it the code looks closed, and that isn't counted,
  so a screen still asking after a closed code can't lock its branch out. Her seal and the
  officer's stop are final.
*/
import crypto from "node:crypto"

export const LIVE_TTL = 2 * 60 * 60 * 1000
/** a code no screen has opened closes sooner: it was read out, and may have been overheard */
export const CLAIM_TTL = 15 * 60 * 1000
/** wrong codes or keys from one address before it is refused, and for how long */
export const LIMIT = 20
export const LIMIT_WINDOW = 10 * 60 * 1000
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

const newKey = () => crypto.randomBytes(16).toString("hex")

/** A key compared whole, in constant time: a wrong, short or missing one is refused. */
export function keyOk(want, given) {
  if (typeof want !== "string" || !want || typeof given !== "string") return false
  const a = Buffer.from(want)
  const b = Buffer.from(given)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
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
  return { code, loan, lang: body.lang, settings: cleanSettings(body.settings), status: "waiting", facts: [], recap: [], explained: 0, reason: null, created: now, updated: now, officerKey: newKey(), kioskKey: null, claimedAt: null }
}

const KEY_RE = /^[0-9a-f]{32}$/

/**
  Her screen opens the code: the first screen's key is bound to the session (one it brings, so two
  opens from the same screen at once agree; or a new one); the same screen, with that key, opens
  it again after a reload. Any other screen: null.
*/
export function claimKiosk(l, given, now = Date.now()) {
  if (!l.kioskKey) {
    const key = typeof given === "string" && KEY_RE.test(given) ? given : newKey()
    return { l: { ...l, kioskKey: key, claimedAt: now, updated: now }, key }
  }
  return keyOk(l.kioskKey, given) ? { l, key: given } : null
}

/** Counts wrong codes and keys from one address; true once it has had too many in the window. */
export function limited(m, key, now = Date.now(), miss = false) {
  let e = m.get(key)
  if (!e || now - e.since >= LIMIT_WINDOW) {
    if (!miss) {
      m.delete(key)
      return false
    }
    e = { n: 0, since: now }
  }
  if (miss) {
    e = { n: e.n + 1, since: e.since }
    m.set(key, e)
    // forget old entries now and then, so the table stays small
    if (m.size > 5000) for (const [k, v] of m) if (now - v.since >= LIMIT_WINDOW) m.delete(k)
  }
  return e.n >= LIMIT
}

/** What the kiosk gets: the loan to explain, how to say it, and the officer's two actions. */
export const liveForKiosk = (l) => ({ code: l.code, loan: l.loan, lang: l.lang, settings: l.settings, status: l.status, explained: l.explained })

/**
  What the officer's console gets: where she is, never what she said; at her seal, the facts never
  asked, to recap in person; whether her screen has opened the code, and whether her callback did
  (phone-line.mjs), so the console doesn't tell the officer to hand over a screen she isn't at.
*/
export const liveForOfficer = (l) => ({ code: l.code, status: l.status, facts: l.facts, recap: l.recap ?? [], opened: l.claimedAt != null, byPhone: l.phone?.used != null, explained: l.explained, reason: l.reason, updated: l.updated })

/** The kiosk's news: a known status (never "stopped": only the officer stops) and known facts. Her seal and the officer's stop are final. */
export function applyStatus(l, b, now = Date.now()) {
  if (l.status === "stopped" || l.status === "passed" || !LIVE_STATUSES.includes(b?.status) || b.status === "stopped") return l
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

/** Forget sessions with no news for two hours, and codes no screen opened within fifteen minutes. */
export function pruneLive(m, now = Date.now()) {
  for (const [code, l] of m) if (now - l.updated > LIVE_TTL || (l.claimedAt == null && now - l.created > CLAIM_TTL)) m.delete(code)
  return m
}
