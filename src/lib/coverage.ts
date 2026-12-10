/*
  The fact coverage engine for the situation check (scenarios.ts). Fixed rules, no model.

  Six facts from her Key Facts Statement, each explained on one of the loan's cards:

    instalment   the instalment, due on its date            (monthly card)
    lateFee      what paying late costs                     (late-fee card)
    grace        the grace days, if the loan has any        (late-fee card)
    contact      tell the officer before the due date       (late-fee card)
    total        all she pays back                          (total card)
    earlyPayoff  the charge for paying it all off early     (early-payoff card)

  A situation tests facts in two parts: its CHOICE tests what its light is about (pay now: she
  compared what she has with the instalment; wait: the grace days; tell the officer: who to call),
  and its NUMBER tests its own fact (days late inside the grace days test the grace days; past them,
  the late fee). A fact counts as shown only when the answer that tests it is right, and a choice
  only together with a right number after it: one in three is a guess.

  Required (high-risk for her): the instalment, the late fee, the grace days when the loan has
  them, and who to call, for everyone; the total cost too on a monthly wage. Two right in a row
  stop the check only once every required fact has been shown; three situations at most; three
  misses on one fact go back to the officer. A required fact no situation showed is the officer's
  to recap in person, never counted as failed. Nothing here is ever a score of her, or of whether
  she will repay: it decides which situation to tell next, and what to explain again.
*/
import type { FactId, Terms } from "./kfs"
import type { Light } from "./sarathi"
import type { Profile } from "./profile"
import { factWeights, MAX_SCENARIOS, STREAK, type ScenarioFact } from "./scenarios"

export type CoverFact = "instalment" | "lateFee" | "grace" | "contact" | "total" | "earlyPayoff"
export const COVER_FACTS: CoverFact[] = ["instalment", "lateFee", "grace", "contact", "total", "earlyPayoff"]

/** The card each fact is explained on (kfs.ts FACTS). */
export const CARD_OF: Record<CoverFact, FactId> = { instalment: "monthly", lateFee: "lateFee", grace: "lateFee", contact: "lateFee", total: "total", earlyPayoff: "earlyPayoff" }

/** Three misses on one fact and the officer explains it in person. */
export const MISS_LIMIT = 3

/** What she must have shown before two right in a row can end the check. */
export function requiredFacts(t: Pick<Terms, "grace">, p: Profile | null): CoverFact[] {
  const out: CoverFact[] = ["instalment", "lateFee"]
  if (t.grace > 0) out.push("grace")
  out.push("contact")
  if (p?.archetype === "salaried" || p?.rhythm === "monthly") out.push("total")
  return out
}

export type Tested = { choice: CoverFact[]; number: CoverFact[] }

const BY_LIGHT: Record<Light, CoverFact> = { green: "instalment", amber: "grace", red: "contact" }

/** What a situation tests: its choice by its light, its number by its fact (and, for the late fee, which side of the grace days). */
export function testedBy(light: Light, fact: ScenarioFact, late: number | undefined, t: Pick<Terms, "grace">): Tested {
  const number: CoverFact = fact === "lateFee" ? (t.grace > 0 && late !== undefined && late <= t.grace ? "grace" : "lateFee") : fact === "monthly" ? "instalment" : fact
  return { choice: [BY_LIGHT[light]], number: [number] }
}

/** What her answers actually showed: nothing from a wrong choice, nothing from a right choice with a wrong number. */
export function shownBy(tested: Tested, choiceOk: boolean, numberOk: boolean | null): CoverFact[] {
  if (!choiceOk || numberOk !== true) return []
  return [...new Set([...tested.choice, ...tested.number])]
}

export type Coverage = {
  /** facts she has shown, in the order she showed them */
  shown: CoverFact[]
  /** misses on each fact: the choice's fact for a wrong choice, the number's for a wrong number */
  misses: Partial<Record<CoverFact, number>>
  /** right situations in a row: kept apart from the facts shown */
  streak: number
  /** situations told so far */
  asked: number
}

export const emptyCoverage = (): Coverage => ({ shown: [], misses: {}, streak: 0, asked: 0 })

export function addResult(c: Coverage, tested: Tested, choiceOk: boolean, numberOk: boolean | null): Coverage {
  const ok = choiceOk && numberOk === true
  const missed = !choiceOk ? tested.choice : numberOk === false ? tested.number : []
  const misses = { ...c.misses }
  for (const f of missed) misses[f] = (misses[f] ?? 0) + 1
  const shown = [...c.shown]
  for (const f of shownBy(tested, choiceOk, numberOk)) if (!shown.includes(f)) shown.push(f)
  return { shown, misses, streak: ok ? c.streak + 1 : 0, asked: c.asked + 1 }
}

/** After a situation: another one, or the end of the check. */
export function nextMove(c: Coverage, required: CoverFact[]): "next" | "finish" {
  if (Object.values(c.misses).some((n) => (n ?? 0) >= MISS_LIMIT)) return "finish"
  if (c.asked >= MAX_SCENARIOS) return "finish"
  if (c.streak >= STREAK && required.every((f) => c.shown.includes(f))) return "finish"
  return "next"
}

/** Every fact she missed she later showed, and she showed one at least: the check seals. */
export function sealable(c: Coverage): boolean {
  if (!c.asked || !c.shown.length) return false
  return (Object.entries(c.misses) as Array<[CoverFact, number]>).every(([f, n]) => !n || c.shown.includes(f))
}

/** Required, never missed, never shown: the officer's twenty-second recap, not a failure. */
export function recapOf(c: Coverage, required: CoverFact[]): CoverFact[] {
  return required.filter((f) => !c.shown.includes(f) && !c.misses[f])
}

export type Plan = { light: Light; fact: ScenarioFact; late?: "inside" | "after" }

const NUMBERS: Array<{ fact: ScenarioFact; late?: "inside" | "after" }> = [{ fact: "lateFee", late: "after" }, { fact: "lateFee", late: "inside" }, { fact: "monthly" }, { fact: "total" }, { fact: "earlyPayoff" }]

/**
  The next situation's light and number: the one that would show the most facts not yet shown (a
  missed one counts double, then the required ones), a light other than the last one's (so the right option keeps
  changing, and after a miss the story is new), her life's weights and the session's dice to break
  ties. Never waiting as the answer, or days inside the grace, on a loan with no grace days.
*/
export function planNext(c: Coverage, required: CoverFact[], t: Pick<Terms, "grace">, p: Profile | null, rnd: () => number, lastLight?: Light): Plan {
  const lights: Light[] = t.grace > 0 ? ["green", "amber", "red"] : ["green", "red"]
  const numbers = NUMBERS.filter((n) => n.late !== "inside" || t.grace > 0)
  const w = factWeights(p)
  // a missed fact comes back first (required or not: it must be shown, or the officer explains it); then the required ones
  const value = (f: CoverFact) => (c.shown.includes(f) ? 0 : c.misses[f] ? 4 : required.includes(f) ? 2 : 0.5)
  let best: Plan = { light: lights[0], fact: "lateFee", late: "after" }
  let bestScore = -Infinity
  for (const light of lights)
    for (const n of numbers) {
      const tested = testedBy(light, n.fact, n.late === "inside" ? 1 : n.late === "after" ? t.grace + 1 : undefined, t)
      const facts = [...new Set([...tested.choice, ...tested.number])]
      const score = facts.reduce((a, f) => a + value(f), 0) - (light === lastLight ? 3 : 0) + w[n.fact] / 10 + rnd() / 100
      if (score > bestScore) {
        bestScore = score
        best = { light, fact: n.fact, ...(n.late ? { late: n.late } : {}) }
      }
    }
  return best
}
