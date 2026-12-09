/*
  Checks that catch "yes, I understood" when she didn't, at no cost to her. Pure functions, no
  model, tested in checks.test.ts.

  - affordability: the instalment in her household's own money (per day, what is left each month),
    and the RBI microfinance rule that all loan repayments stay within half of monthly household
    income (Master Direction on microfinance loans, 2022). Samjha never refuses a loan; it flags.
  - aprGap: the APR printed on the paper against the APR its own numbers give. The officer and the
    lender see the numbers; she hears only that the paper needs checking before she signs.
  - trap: none of these add a question. One of her two yes-or-no questions always has "no" for its
    answer (questions.ts, meaningKeys); saying "yes" to it on the first try is recorded as agreeing
    when the answer was no.
*/
import type { FactId } from "./kfs"

/** Over this share of monthly household income, all loan repayments together are flagged (RBI microfinance rule). */
export const RBI_SHARE = 0.5
/** From this share the instalment is "tight": she hears what is left, and the officer sees it. */
export const TIGHT_SHARE = 0.4

export type AffordLevel = "ok" | "tight" | "over" | "unknown"
export type Affordability = {
  /** the instalment as a day's money, rounded to ₹5 */
  perDay: number
  /** what stays each month after this instalment and her other ones, or null if income wasn't given */
  left: number | null
  /** all instalments as a share of household income, or null */
  share: number | null
  level: AffordLevel
}

const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5)

export function affordability(emi: number, income: number | null, otherEmi: number | null): Affordability {
  const perDay = round5(emi / 30)
  if (income === null || !(income > 0)) return { perDay, left: null, share: null, level: "unknown" }
  const all = emi + Math.max(0, otherEmi ?? 0)
  const share = all / income
  const level: AffordLevel = share > RBI_SHARE ? "over" : share >= TIGHT_SHARE ? "tight" : "ok"
  return { perDay, left: Math.round(income - all), share: Math.round(share * 100) / 100, level }
}

/** The printed APR and the one the loan's own numbers give, when they differ by a point or more. */
export function aprGap(printed: number | undefined, computed: number): { printed: number; computed: number } | null {
  if (!printed || !(printed > 0) || !(computed > 0)) return null
  return Math.abs(printed - computed) >= 1 ? { printed, computed } : null
}

/** The household-income choices shown as pictures, and the other-instalment ones. */
export const INCOME_CHOICES = [5000, 8000, 10000, 15000, 20000, 30000]
export const OTHER_EMI_CHOICES = [0, 1000, 2000, 3000, 5000]

/** What the lender's server receives: shares and levels only, never her income itself. */
export type ChecksPayload = {
  afford: { level: AffordLevel; share: number | null; otherLoans: boolean | null }
  /** her first answer to the yes-or-no question whose answer was "no": agreed means she said yes */
  trap: { fact: FactId; agreed: boolean } | null
  notSure: number
  aprGap: { printed: number; computed: number } | null
  officerAway: boolean
}
