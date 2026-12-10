/*
  The fact coverage engine: which loan facts a situation tests, what her answers actually showed,
  when the check may stop, and which situation comes next. Pure functions, real loan numbers.
*/
import { describe, expect, it } from "vitest"
import { DEMO_LOAN, terms } from "./kfs"
import { emptyProfile, type Profile } from "./profile"
import { seeded } from "@/app/harness"
import { addResult, CARD_OF, COVER_FACTS, emptyCoverage, MISS_LIMIT, nextMove, planNext, recapOf, requiredFacts, sealable, shownBy, testedBy, type Coverage } from "./coverage"
import { MAX_SCENARIOS, STREAK } from "./scenarios"

const t = terms({ ...DEMO_LOAN, graceDays: 5 }) // EMI ₹2,860, late fee ₹250, 5 grace days
const noGrace = terms(DEMO_LOAN)
const dairy: Profile = { ...emptyProfile(), archetype: "dairy", rhythm: "daily", good: 15000, bad: 9000 }
const salaried: Profile = { ...emptyProfile(), archetype: "salaried", rhythm: "monthly", good: 20000, bad: 20000 }

describe("the facts", () => {
  it("six facts, each explained on one of the loan's cards", () => {
    expect(COVER_FACTS).toEqual(["instalment", "lateFee", "grace", "contact", "total", "earlyPayoff"])
    expect(CARD_OF).toEqual({ instalment: "monthly", lateFee: "lateFee", grace: "lateFee", contact: "lateFee", total: "total", earlyPayoff: "earlyPayoff" })
  })

  it("required: the instalment, the late fee, the grace days if the loan has them, and who to call; the total too on a monthly wage", () => {
    expect(requiredFacts(t, dairy)).toEqual(["instalment", "lateFee", "grace", "contact"])
    expect(requiredFacts(noGrace, dairy)).toEqual(["instalment", "lateFee", "contact"])
    expect(requiredFacts(t, salaried)).toEqual(["instalment", "lateFee", "grace", "contact", "total"])
    expect(requiredFacts(t, null)).toEqual(["instalment", "lateFee", "grace", "contact"])
  })
})

describe("what a situation tests", () => {
  it("its choice tests what its light is about; its number tests its own fact", () => {
    expect(testedBy("green", "monthly", undefined, t)).toEqual({ choice: ["instalment"], number: ["instalment"] })
    expect(testedBy("amber", "total", undefined, t)).toEqual({ choice: ["grace"], number: ["total"] })
    expect(testedBy("red", "earlyPayoff", undefined, t)).toEqual({ choice: ["contact"], number: ["earlyPayoff"] })
  })

  it("days late inside the grace days test the grace days; past them, the late fee", () => {
    expect(testedBy("red", "lateFee", 3, t).number).toEqual(["grace"])
    expect(testedBy("red", "lateFee", 9, t).number).toEqual(["lateFee"])
    expect(testedBy("red", "lateFee", 1, noGrace).number).toEqual(["lateFee"])
  })
})

describe("what her answers showed", () => {
  const tested = testedBy("red", "lateFee", 9, t)

  it("both right: both facts", () => {
    expect(shownBy(tested, true, true)).toEqual(["contact", "lateFee"])
  })

  it("a right choice with a wrong number shows nothing: one in three is a guess", () => {
    expect(shownBy(tested, true, false)).toEqual([])
  })

  it("a wrong choice shows nothing, and the number isn't asked", () => {
    expect(shownBy(tested, false, null)).toEqual([])
  })
})

describe("adding up the situations", () => {
  const red = testedBy("red", "lateFee", 9, t)
  const amber = testedBy("amber", "monthly", undefined, t)

  it("counts a streak of right situations apart from the facts shown", () => {
    let c = addResult(emptyCoverage(), red, true, true)
    expect(c).toMatchObject({ asked: 1, streak: 1, shown: ["contact", "lateFee"], misses: {} })
    c = addResult(c, amber, true, false)
    expect(c).toMatchObject({ asked: 2, streak: 0, shown: ["contact", "lateFee"], misses: { instalment: 1 } })
  })

  it("a wrong choice is a miss on the choice's fact only; a wrong number, on the number's fact only", () => {
    expect(addResult(emptyCoverage(), red, false, null).misses).toEqual({ contact: 1 })
    expect(addResult(emptyCoverage(), red, true, false).misses).toEqual({ lateFee: 1 })
  })
})

describe("when the check stops", () => {
  const req = requiredFacts(t, dairy)
  const cov = (over: Partial<Coverage>): Coverage => ({ ...emptyCoverage(), ...over })

  it("two right in a row stop it only when every required fact has been shown", () => {
    expect(STREAK).toBe(2)
    expect(nextMove(cov({ asked: 2, streak: 2, shown: ["contact", "lateFee", "grace", "instalment"] }), req)).toBe("finish")
    expect(nextMove(cov({ asked: 2, streak: 2, shown: ["contact", "lateFee"] }), req)).toBe("next")
  })

  it("three situations at most", () => {
    expect(MAX_SCENARIOS).toBe(3)
    expect(nextMove(cov({ asked: 3, streak: 0, shown: [] }), req)).toBe("finish")
  })

  it("three misses on one fact go back to the officer at once", () => {
    expect(MISS_LIMIT).toBe(3)
    expect(nextMove(cov({ asked: 2, streak: 0, misses: { lateFee: 3 } }), req)).toBe("finish")
  })

  it("it seals only if every fact she missed she later showed; one shown fact at least", () => {
    expect(sealable(cov({ asked: 2, shown: ["contact", "lateFee"], misses: {} }))).toBe(true)
    expect(sealable(cov({ asked: 3, shown: ["contact", "lateFee", "instalment"], misses: { contact: 1 } }))).toBe(true)
    expect(sealable(cov({ asked: 3, shown: ["contact"], misses: { lateFee: 1 } }))).toBe(false)
    expect(sealable(cov({ asked: 0 }))).toBe(false)
  })

  it("required facts no situation showed go to the officer's recap, not counted as failed", () => {
    expect(recapOf(cov({ shown: ["contact", "lateFee"] }), req)).toEqual(["instalment", "grace"])
    expect(sealable(cov({ asked: 3, shown: ["contact", "lateFee"] }))).toBe(true)
  })
})

describe("the next situation", () => {
  const req = requiredFacts(t, dairy)

  it("covers the four required facts in two situations when both are right", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const rnd = seeded(seed)
      let c = emptyCoverage()
      let last: "green" | "amber" | "red" | undefined
      for (let i = 0; i < 2; i++) {
        const p = planNext(c, req, t, dairy, rnd, last)
        c = addResult(c, testedBy(p.light, p.fact, p.late === "inside" ? 1 : p.late === "after" ? t.grace + 1 : undefined, t), true, true)
        last = p.light
      }
      expect(req.filter((f) => !c.shown.includes(f)), `seed ${seed}`).toEqual([])
    }
  })

  it("never the same light twice in a row when another would do, so the right option keeps changing", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const rnd = seeded(seed)
      const p1 = planNext(emptyCoverage(), req, t, dairy, rnd)
      const c = addResult(emptyCoverage(), testedBy(p1.light, p1.fact, p1.late === "after" ? 9 : 1, t), false, null)
      const p2 = planNext(c, req, t, dairy, rnd, p1.light)
      expect(p2.light, `seed ${seed}`).not.toBe(p1.light)
    }
  })

  it("is drawn with the dice: different sessions start differently", () => {
    const firsts = new Set(Array.from({ length: 30 }, (_, i) => JSON.stringify(planNext(emptyCoverage(), req, t, dairy, seeded(i + 1)))))
    expect(firsts.size).toBeGreaterThan(3)
  })

  it("never waiting as the answer when the loan has no grace days", () => {
    for (let seed = 1; seed <= 30; seed++) expect(planNext(emptyCoverage(), requiredFacts(noGrace, dairy), noGrace, dairy, seeded(seed)).light).not.toBe("amber")
  })

  it("asks inside the grace days only on a loan that has them", () => {
    for (let seed = 1; seed <= 30; seed++) expect(planNext(emptyCoverage(), requiredFacts(noGrace, dairy), noGrace, dairy, seeded(seed)).late).not.toBe("inside")
  })

  it("a fact she missed comes back next, even one not required for her", () => {
    const missedPayoff = addResult(emptyCoverage(), testedBy("red", "earlyPayoff", undefined, t), true, false)
    for (let seed = 1; seed <= 20; seed++) {
      const p = planNext(missedPayoff, req, t, dairy, seeded(seed), "red")
      expect(testedBy(p.light, p.fact, p.late === "inside" ? 1 : 9, t).number, `seed ${seed}`).toEqual(["earlyPayoff"])
    }
  })

  it("on a monthly wage, the total is asked within the three", () => {
    const r = requiredFacts(t, salaried)
    let hits = 0
    for (let seed = 1; seed <= 30; seed++) {
      const rnd = seeded(seed)
      let c = emptyCoverage()
      let last: "green" | "amber" | "red" | undefined
      for (let i = 0; i < 3; i++) {
        const p = planNext(c, r, t, salaried, rnd, last)
        c = addResult(c, testedBy(p.light, p.fact, p.late === "inside" ? 1 : p.late === "after" ? 9 : undefined, t), true, true)
        last = p.light
      }
      if (c.shown.includes("total")) hits++
    }
    expect(hits).toBe(30)
  })
})
