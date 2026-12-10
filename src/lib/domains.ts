/*
  The three domains of Samjha's data, kept apart by the software, not by a promise.

  A. Loan disclosure: what the lender's records may hold. The KFS and its terms, what was explained
     and what she showed she understood (the facts and the situations), the signed record,
     unresolved facts, and audit events such as an officer stopping the check, with the reason.
  B. Borrower support: hers. Her life profile, her units, Sarathi's sums, reminders, which facts she
     wants explained again, what she asked Sakhi, her consents and preferences. Never in A; in C
     only as counts across many borrowers. What to explain again is kept only with her yes, in a
     store of its own that only her phone's key opens (needs.ts, server/learning.mjs).
  C. Operational analytics: counts across many sessions, every group at least MIN_COHORT big, so
     no group is one borrower.

  None of A, B or C is ever an input to underwriting, eligibility, pricing, collections or approval:
  Samjha has no such input, and no score is made from anything she says.

  What goes from the phone to the lender passes lenderSession(), an allowlist: a field not named
  here is dropped, at every level. The lender's server copies by name too (normalizeSession), a
  second allowlist. domains.test.ts drives a whole session with her profile and Sarathi and checks
  that none of SUPPORT_FIELDS, and none of her amounts, is in what the lender gets.
*/
import type { ScenarioPayload, SessionFact, SessionMetrics, SessionPayload } from "./sync"

/** A: the session, as the lender's server is sent it. */
export const LENDER_SESSION_FIELDS = [
  "id",
  "loanId",
  "lender",
  "officer",
  "branch",
  "borrower",
  "lang",
  "voice",
  "consentVoice",
  "keepAudio",
  "consentAt",
  "kfs",
  "outcome",
  "started",
  "ended",
  "facts",
  "checks",
  "mode",
  "scenarios",
  "metrics",
  "record",
  "hash",
] as const

/** A: one fact, as explained and checked. */
export const LENDER_FACT_FIELDS = ["f", "tries", "firstTry", "passed", "grade", "grades", "disclosed", "unclear", "askedOfficer", "helped", "ms", "via"] as const

/** A: the checks that catch a "yes" without understanding. No affordability: that is her money. */
export const LENDER_CHECKS_FIELDS = ["trap", "notSure", "aprGap", "officerAway"] as const

/** A: one situation: its light, the fact it asked, and how she did. Never the story, the trouble or her work. */
export const LENDER_SCENARIO_FIELDS = ["light", "fact", "choiceOk", "numberOk", "ok", "ms", "tests", "shown", "rule", "v", "review"] as const

/** A: time and effort, as counts and durations. When each clock started stays on the phone. */
export const LENDER_METRICS_FIELDS = ["profileMs", "checkMs", "repeats", "micFails"] as const

/** B: names of her fields, so tests can prove none of them reaches the lender at any depth. */
export const SUPPORT_FIELDS = [
  "profile",
  "pdraft",
  "units",
  "money",
  "income",
  "otherEmi",
  "afford",
  "share",
  "otherLoans",
  "archetype",
  "rhythm",
  "good",
  "bad",
  "lowMonths",
  "sarathi",
  "cash",
  "mustSpend",
  "incoming",
  "incomingDaysAway",
  "needs",
  "prefs",
  "asked",
  "clips",
] as const

/** C: no count is shown for a group smaller than this. */
export const MIN_COHORT = 5

const pick = <T extends object>(o: T, keys: readonly string[]): T => Object.fromEntries(Object.entries(o).filter(([k]) => keys.includes(k))) as T

/** The session with only the fields the lender may have. The signed record is copied whole: it is built from A alone (record.ts). */
export function lenderSession(p: SessionPayload): SessionPayload {
  const out = pick(p, LENDER_SESSION_FIELDS)
  out.facts = (p.facts ?? []).map((f: SessionFact) => pick(f, LENDER_FACT_FIELDS))
  if (p.checks) out.checks = pick(p.checks, LENDER_CHECKS_FIELDS)
  if (p.scenarios) out.scenarios = p.scenarios.map((x: ScenarioPayload) => pick(x, LENDER_SCENARIO_FIELDS))
  if (p.metrics) out.metrics = pick(p.metrics as SessionMetrics, LENDER_METRICS_FIELDS)
  return out
}

/** Every key at every depth of a value: what tests search for her fields. */
export function keysIn(v: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(v)) v.forEach((x) => keysIn(x, out))
  else if (v && typeof v === "object")
    for (const [k, x] of Object.entries(v)) {
      out.add(k)
      keysIn(x, out)
    }
  return out
}

/** C: the groups big enough to show, and how many were held back. */
export function cohortSafe<T extends { n: number }>(rows: T[], min = MIN_COHORT): { shown: T[]; hidden: number } {
  const shown = rows.filter((r) => r.n >= min)
  return { shown, hidden: rows.length - shown.length }
}
