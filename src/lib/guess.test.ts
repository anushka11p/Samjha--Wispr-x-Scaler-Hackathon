/*
  How strong the evidence is: the chance that someone tapping at random would have been sealed by
  the same check, worked out from the check's own rules and held against a simulation of random
  tappers through the real machine. Shown to the lender, never said to her.
*/
import { describe, expect, it } from "vitest"
import { DEMO_LOAN } from "@/lib/kfs"
import type { Profile } from "@/lib/profile"
import { drive, fresh, makeEnv, seeded } from "@/app/harness"
import type { Event } from "@/app/machine"
import { FIVE_QUESTIONS_FLOOR, LIFE_TAP, SITUATIONS_FLOOR, guessOf } from "./guess"

const sunita: Profile = { v: 1, archetype: "dairy", rhythm: "daily", good: 15000, bad: 9000, other: { kinds: ["chit"], monthly: 1000 }, lowMonths: [4, 5, 6] }

/** random tappers through the real check: pictures only (she said no to listening) */
function tapperRate(profile: Profile | null, n: number) {
  let sealed = 0
  for (let i = 0; i < n; i++) {
    const env = makeEnv({ rnd: seeded(5000 + i), canListen: false })
    const tap = seeded(77 + i * 13)
    let s = fresh(env)
    const go = (e: Event) => (s = drive(s, e, env))
    go({ type: "setLoan", loan: { ...DEMO_LOAN, graceDays: 5 } })
    go({ type: "setLang", lang: "hi" })
    go({ type: "begin", profile })
    go({ type: "officerStepsAway" })
    go({ type: "borrowerStart" })
    go({ type: "consent", yes: false })
    go({ type: "alone", yes: true })
    if (s.phase === "profile") go({ type: "profileSkip" })
    for (let k = 0; k < 60; k++) {
      if (s.phase === "explain") go({ type: "nextCard" })
      else if (s.phase === "choose") go({ type: "choose", option: Math.floor(tap() * 3) })
      else if (s.phase === "pictures" && s.q) go({ type: "picture", choice: s.q.choices[Math.floor(tap() * s.q.choices.length)] })
      else break
    }
    if (s.phase === "sealed") sealed++
  }
  return sealed / n
}

describe("the chance of passing by guessing", () => {
  it("situations: about 1 in 29 (25 in 729); with the money-in-hand choice after them (3 in 4 by tapping, two tries), about 1 in 39, and random tappers through the real check agree", () => {
    expect(Math.round(1 / SITUATIONS_FLOOR)).toBe(29)
    expect(LIFE_TAP).toBe(0.75)
    expect(Math.round(1 / (SITUATIONS_FLOOR * LIFE_TAP))).toBe(39)
    // the demo loan has a fee, so the choice is asked
    expect(Math.abs(tapperRate(sunita, 3000) - SITUATIONS_FLOOR * LIFE_TAP)).toBeLessThan(0.008)
  })

  it("the five quick questions: about 1 in 10 (two are yes or no, and each gets a second try), and the simulation agrees", () => {
    expect(Math.round(1 / FIVE_QUESTIONS_FLOOR)).toBe(10)
    expect(Math.abs(tapperRate(null, 3000) - FIVE_QUESTIONS_FLOOR)).toBeLessThan(0.015)
  })

  it("a record says which check it was, the odds, and how many of her right answers she said in her own words", () => {
    const facts = [
      { f: "inHand", ok: 1, via: "voice" },
      { f: "monthly", ok: 1, via: "picture" },
      { f: "total", ok: 1, via: "voice" },
      { f: "lateFee", ok: 0, via: "voice" },
      { f: "earlyPayoff", ok: 1, via: "typed" },
    ] as const
    expect(guessOf({ facts: [...facts] })).toEqual({ check: "five", oneIn: 10, spoken: 2, right: 4 })
    // n: tries; the money in hand asked (n > 0) after situations is the choice from her life
    const asked = facts.map((x) => ({ ...x, n: x.f === "inHand" ? 1 : 0 }))
    expect(guessOf({ facts: asked, sc: [{ ok: 1 }, { ok: 1 }] })).toEqual({ check: "situations", oneIn: 39, spoken: 2, right: 4 })
    const notAsked = facts.map((x) => ({ ...x, n: 0 }))
    expect(guessOf({ facts: notAsked, sc: [{ ok: 1 }, { ok: 1 }] }).oneIn).toBe(29)
  })
})
