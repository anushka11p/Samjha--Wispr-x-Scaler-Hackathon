/*
  Checks that catch "yes, I understood" when she didn't, at no cost to her. Pure functions, no
  model, tested in checks.test.ts.

  - no affordability check. Samjha used to compare the instalment with the household income she
    gave and send the lender a level and a share. That is an affordability assessment made from her
    support data (domains.ts), so it is gone: she hears the instalment as a day's money, and the
    lender's own process does its own assessment, as it must.
  - aprGap: the APR printed on the paper against the APR its own numbers give. The officer and the
    lender see the numbers; she hears only that the paper needs checking before she signs.
  - trap: none of these add a question. One of her two yes-or-no questions always has "no" for its
    answer (questions.ts, meaningKeys); saying "yes" to it on the first try is recorded as agreeing
    when the answer was no.
*/
import type { FactId } from "./kfs"

const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5)

/** The instalment as a day's money, rounded to ₹5: the loan's own arithmetic, nothing of hers. */
export const perDayOf = (emi: number) => round5(emi / 30)

/** The printed APR and the one the loan's own numbers give, when they differ by a point or more. */
export function aprGap(printed: number | undefined, computed: number): { printed: number; computed: number } | null {
  if (!printed || !(printed > 0) || !(computed > 0)) return null
  return Math.abs(printed - computed) >= 1 ? { printed, computed } : null
}

/** What the lender's server receives: what catches a "yes" without understanding. Nothing about her money. */
export type ChecksPayload = {
  /** her first answer to the yes-or-no question whose answer was "no": agreed means she said yes */
  trap: { fact: FactId; agreed: boolean } | null
  notSure: number
  aprGap: { printed: number; computed: number } | null
  officerAway: boolean
}
