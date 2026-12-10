/*
  How close was her answer? Four grades, decided by fixed rules, never by a model:

    exact      what the Key Facts Statement says (within half a rupee)
    approx     near enough to show she understood the amount; Sakhi still says the exact one
    incorrect  a different amount, or closer to a number she might be confusing it with
    ambiguous  nothing clear was heard; she is asked again and it never counts against her

  Tolerance is set per field, never one rule for everything: a few rupees on a ₹1,508 fee is
  close, a few hundred is not. Approximate is recorded as approximate, never as exact.
*/

import type { Question } from "./questions"
import type { Terms } from "./kfs"

export type Grade = "exact" | "approx" | "incorrect" | "ambiguous"

/** The amounts a borrower can be asked to say back. */
export type GradeField = "inHand" | "monthly" | "total" | "lateFee" | "fee" | "amount" | "apr"

/** Relative tolerance per field, with an absolute floor in rupees. */
const RULE: Record<Exclude<GradeField, "apr">, { rel: number; floor: number }> = {
  inHand: { rel: 0.02, floor: 10 },
  monthly: { rel: 0.02, floor: 10 },
  total: { rel: 0.02, floor: 10 },
  fee: { rel: 0.02, floor: 10 },
  amount: { rel: 0.02, floor: 10 },
  // a late fee is small, so a slightly wider share of it is still "about right"
  lateFee: { rel: 0.04, floor: 10 },
}

/** APR is a percentage: within half a percentage point is close. */
const APR_POINTS = 0.5

export type GradeContext = {
  /** amounts she might mix this one up with (the loan amount, when asked what reaches her hand) */
  confusers?: number[]
  /** the processing fee: what reaches her hand is only "close" if she's off by less than half of it */
  fee?: number
}

/** How far from the exact amount still counts as approximate, for this field and amount. */
export function tolerance(field: GradeField, expected: number, ctx: GradeContext = {}): number {
  if (field === "apr") return APR_POINTS
  const { rel, floor } = RULE[field]
  let tol = Math.max(floor, Math.abs(expected) * rel)
  // "what reaches your hand" is about the fee being cut: forgetting half of it isn't understanding
  if (field === "inHand" && ctx.fee && ctx.fee > 0) tol = Math.min(tol, ctx.fee / 2)
  return tol
}

export function gradeNumber(field: GradeField, expected: number, said: number | null | undefined, ctx: GradeContext = {}): Grade {
  if (said === null || said === undefined || !Number.isFinite(said)) return "ambiguous"
  const diff = Math.abs(said - expected)
  if (diff < (field === "apr" ? 0.05 : 0.5)) return "exact"
  // closer to something else she might be thinking of: not her loan's number
  for (const c of ctx.confusers ?? []) {
    if (Math.abs(c - expected) >= 0.5 && Math.abs(said - c) < diff) return "incorrect"
  }
  return diff <= tolerance(field, expected, ctx) ? "approx" : "incorrect"
}

export function gradeYesNo(expected: boolean, said: boolean | null | undefined): Grade {
  if (said === null || said === undefined) return "ambiguous"
  return said === expected ? "exact" : "incorrect"
}

/** Several numbers were heard and they don't agree on a grade: ask her again rather than guess. */
export function gradeHeard(field: GradeField, expected: number, heard: number[], ctx: GradeContext = {}): Grade {
  const nums = [...new Set(heard.filter((n) => Number.isFinite(n)))]
  if (!nums.length) return "ambiguous"
  const grades = new Set(nums.map((n) => gradeNumber(field, expected, n, ctx)))
  if (grades.size === 1) return [...grades][0]
  // one of them is exactly right and the rest are e.g. the instalment count she repeated
  if (grades.has("exact")) return "exact"
  return "ambiguous"
}

/** Counts as understood: exact or approximate. */
export const understood = (g: Grade) => g === "exact" || g === "approx"

/** Grade her answer to one teach-back question, with the confusers that fact invites. */
export function gradeQuestion(q: Question, value: number | boolean | null | undefined, t: Terms): Grade {
  if (q.kind === "yesno") return gradeYesNo(q.expected as boolean, typeof value === "boolean" ? value : null)
  const said = typeof value === "number" ? value : null
  const expected = q.expected as number
  // a scenario's "how much extra?": nothing, or the charge. Exact or wrong: ₹0 is never "close" to ₹2, or to a small fee
  if (q.scenario && (q.fact === "earlyPayoff" || expected === 0 || said === 0)) return said === null ? "ambiguous" : Math.abs(said - expected) < 0.5 ? "exact" : "incorrect"
  switch (q.fact) {
    case "inHand":
      return gradeNumber("inHand", expected, said, { fee: t.processingFee, confusers: [t.amount] })
    case "monthly":
      return gradeNumber("monthly", expected, said, { confusers: [t.total] })
    case "total":
      return gradeNumber("total", expected, said, { confusers: [t.amount, t.inHand] })
    case "lateFee":
      return gradeNumber("lateFee", expected, said, { confusers: [t.emi] })
    default:
      return gradeNumber("amount", expected, said)
  }
}

/** Tries per round before the officer explains in person: no endless loop. */
export const TRIES_PER_ROUND = 2

/** Where a fact stands after a graded answer. Ambiguous never moves it. */
export function factStatus(grade: Grade, roundTries: number): "passed" | "help" | "pending" {
  if (understood(grade)) return "passed"
  if (grade === "ambiguous") return "pending"
  return roundTries >= TRIES_PER_ROUND ? "help" : "pending"
}
