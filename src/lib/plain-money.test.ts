/*
  Money she can picture, never finance: everything she hears or sees is rupees in her hand, a
  month's instalment, a day's share, or a small amount on every ₹100. No percentages, no "APR".
  Lines outside Hindi and English are machine-drafted and need a native speaker's review.
*/
import { describe, expect, it } from "vitest"
import { chargePer, DEMO_LOAN, terms } from "./kfs"
import { LANGS, PACKS } from "./i18n"
import { answerFor } from "./ask"
import { CHECK_LINES } from "./checks-lines"
import { MEANING } from "./meaning"
import { rupees } from "./utils"

const t = terms(DEMO_LOAN) // early payoff: 2% within 6 months
const INTENTS = ["missPayment", "repayEarly", "totalCost", "fee", "complaint"] as const

describe("a percentage, turned into rupees", () => {
  it("says a whole percent on every ₹100, and smaller steps on every ₹1,000 or ₹10,000", () => {
    expect(chargePer(2)).toEqual({ amount: 2, per: 100 })
    expect(chargePer(2.5)).toEqual({ amount: 25, per: 1000 })
    expect(chargePer(1.25)).toEqual({ amount: 125, per: 10000 })
    expect(chargePer(0)).toEqual({ amount: 0, per: 100 })
  })
})

describe("the early-payoff charge, in every language", () => {
  it("is ₹2 on every ₹100 still owed, on the card, in the simpler retelling and on the picture", () => {
    for (const l of LANGS) {
      const f = PACKS[l].facts(t).earlyPayoff
      const before = f.re({ month: 3 })
      for (const line of [f.explain, before, PACKS[l].v.charge(2, 100)]) {
        expect(line, `${l}: ${line}`).toContain(rupees(2))
        expect(line, `${l}: ${line}`).toContain(rupees(100))
        expect(line, `${l}: ${line}`).not.toMatch(/%/)
      }
      expect(f.re({ month: 8 })).not.toMatch(/%/)
    }
  })

  it("a 2.5% charge is ₹25 on every ₹1,000", () => {
    const t25 = terms({ ...DEMO_LOAN, foreclosure: { pct: 2.5, withinMonths: 6 } })
    for (const l of LANGS) {
      const line = PACKS[l].facts(t25).earlyPayoff.explain
      expect(line, `${l}: ${line}`).toContain(rupees(25))
      expect(line, `${l}: ${line}`).toContain(rupees(1000))
    }
  })
})

describe("nothing she hears is a percentage", () => {
  it("Ask Sakhi answers in rupees, in every language", () => {
    for (const l of LANGS)
      for (const i of INTENTS) {
        const a = answerFor(i, l, t)
        expect(a, `${l} ${i}: ${a}`).not.toMatch(/%|APR/)
      }
  })

  it("a printed APR that doesn't match is raised without numbers she can't use", () => {
    for (const l of LANGS) {
      expect(CHECK_LINES[l].aprGap.length).toBeGreaterThan(20)
      expect(CHECK_LINES[l].aprGap).not.toMatch(/%|APR|\d/)
    }
  })

  it("the 'no' total question has no second negative to trip over", () => {
    expect(MEANING.hi.totalOnly(30000)).not.toMatch(/एक रुपया भी/)
    expect(MEANING.en.totalOnly(30000)).not.toMatch(/not a rupee/)
    for (const l of LANGS) expect(MEANING[l].totalOnly(30000)).toContain(rupees(30000))
  })
})

describe("a sum is done for her only when there is one to do", () => {
  const t = terms(DEMO_LOAN)
  const count = (text: string, part: string) => text.split(part).length - 1
  it("one late instalment: the fee, said once, with no 'one time ₹250, that is ₹250'", () => {
    for (const l of LANGS) {
      const re = PACKS[l].facts(t).lateFee.re({ n: 1 })
      expect(count(re, rupees(t.lateFee)), `${l}: ${re}`).toBe(1)
    }
  })
  it("two or more: the sum is still done for her", () => {
    for (const l of LANGS) expect(PACKS[l].facts(t).lateFee.re({ n: 3 })).toContain(rupees(t.lateFee * 3))
  })
})

describe("Hindi grammar in the late-fee question", () => {
  const t = terms(DEMO_LOAN)
  it("one instalment 'गई', more than one 'गईं'", () => {
    const ask = PACKS.hi.facts(t).lateFee.ask
    expect(ask({ n: 1 })[1]).toContain("1 किश्त देर से गई।")
    expect(ask({ n: 2 })[1]).toContain("2 किश्त देर से गईं।")
  })
})
