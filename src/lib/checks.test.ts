import { describe, expect, it } from "vitest"
import { aprGap, perDayOf } from "./checks"
import { CHECK_LINES, SKIP_WORDS } from "./checks-lines"
import { DEMO_LOAN, terms } from "./kfs"
import { LANGS } from "./i18n"
import { makeQuestion, meaningKeys, payoffMonths } from "./questions"
import { gradeQuestion } from "./grade"
import { cleanChecks, flagsOf, normalizeSession, stats } from "../../server/index.mjs"
import { sampleSessions } from "../../server/samples.mjs"

const t = terms(DEMO_LOAN) // ₹30,000, fee ₹600, EMI ₹2,860, late fee ₹250

describe("the instalment as a day's money", () => {
  it("is the loan's own arithmetic, rounded to ₹5: nothing of hers goes in", () => {
    expect(perDayOf(2860)).toBe(95)
    expect(perDayOf(100)).toBe(5)
  })
})

describe("printed APR against the loan's own numbers", () => {
  it("is quiet when nothing was printed, or it matches within a point", () => {
    expect(aprGap(undefined, t.apr)).toBeNull()
    expect(aprGap(t.apr + 0.5, t.apr)).toBeNull()
  })
  it("flags a printed APR that leaves out the fee", () => {
    expect(aprGap(24, t.apr)).toEqual({ printed: 24, computed: t.apr })
  })
})

describe("agreeing with everything is caught inside the five questions", () => {
  it("one yes-or-no question has 'yes' for its answer and the other 'no', whichever way the coin falls", () => {
    for (const r of [0.1, 0.9]) {
      const k = meaningKeys(t, () => r)
      expect([k.total, k.earlyPayoff].sort()).toEqual([false, true])
      expect(makeQuestion("total", t, () => r, undefined, k.total).expected).toBe(k.total)
      expect(makeQuestion("earlyPayoff", t, () => r, undefined, k.earlyPayoff).expected).toBe(k.earlyPayoff)
    }
  })
  it("with no early-payoff charge, that answer is always 'no', so the total is the 'yes'", () => {
    const free = terms({ ...DEMO_LOAN, foreclosure: { pct: 0, withinMonths: 0 } })
    for (const r of [0.1, 0.9]) expect(meaningKeys(free, () => r)).toEqual({ total: true, earlyPayoff: false })
  })
  it("a loan that costs nothing extra still gets one 'yes' and one 'no'", () => {
    const zero = terms({ ...DEMO_LOAN, processingFee: 0, emi: 2500, foreclosure: { pct: 0, withinMonths: 0 } })
    const k = meaningKeys(zero)
    const q = makeQuestion("total", zero, Math.random, undefined, k.total)
    expect(q.expected).toBe(true) // "only ₹30,000?" is right here
    expect(makeQuestion("earlyPayoff", zero, Math.random, undefined, k.earlyPayoff).expected).toBe(false)
  })
  it("a retry keeps the right answer, so a second 'yes' to the 'no' question is still wrong", () => {
    for (let i = 0; i < 30; i++) {
      for (const f of ["total", "earlyPayoff"] as const) {
        const first = makeQuestion(f, t, Math.random, undefined, false)
        const again = makeQuestion(f, t, Math.random, first)
        expect(again.expected).toBe(false)
        expect(gradeQuestion(again, true, t)).toBe("incorrect")
      }
    }
  })
  it("an early-payoff retry asks about another month on the same side of the line", () => {
    const { after } = payoffMonths(t)
    const first = makeQuestion("earlyPayoff", t, () => 0, undefined, false)
    const again = makeQuestion("earlyPayoff", t, () => 0, first)
    expect(after).toContain(again.month)
    expect(again.month).not.toBe(first.month)
  })
  it("a number question still changes its words on a retry", () => {
    const first = makeQuestion("monthly", t, () => 0)
    expect(makeQuestion("monthly", t, () => 0, first).variant).not.toBe(first.variant)
  })
})

describe("lines in every language", () => {
  it("has every line, with the amounts in it", () => {
    for (const l of LANGS) {
      const L = CHECK_LINES[l]
      expect(L.perDay(2860, 95)).toMatch(/95/)
      expect(L.skipped.length).toBeGreaterThan(5)
      expect(L.notSure.length).toBeGreaterThan(10)
      expect(Object.values(L.ui).every((v) => v.length > 0)).toBe(true)
    }
  })
  it("never asks what her home earns, and never says what is left or whether she can afford it", () => {
    for (const l of LANGS) expect(Object.keys(CHECK_LINES[l]).sort()).toEqual(["aprGap", "notSure", "perDay", "skipped", "ui"])
  })
  it("has skip words for the questions she'd rather not answer", () => {
    expect(SKIP_WORDS.length).toBeGreaterThan(10)
  })
})

describe("the lender's server", () => {
  const base = { id: "s1", loanId: "L1", outcome: "sealed", facts: [] }
  it("keeps no affordability, even if an older app sends it", () => {
    const c = cleanChecks({ afford: { level: "over", share: 0.61, income: 8000, otherLoans: true }, trap: { fact: "total", agreed: true }, notSure: 2, aprGap: null, officerAway: true })
    expect(JSON.stringify(c)).not.toMatch(/8000|afford|share|otherLoans/)
    expect(Object.keys(c).sort()).toEqual(["aprGap", "notSure", "officerAway", "trap"])
  })
  it("drops unknown facts and junk", () => {
    const c = cleanChecks({ trap: { fact: "x" }, recheck: [{ fact: "total" }], own: [{ fact: "inHand" }] })
    expect(c.trap).toBeNull()
    // fields an older app sent are not kept
    expect(Object.keys(c)).not.toContain("recheck")
    expect(Object.keys(c)).not.toContain("own")
  })
  it("flags a sealed session for review when she said yes where the answer was no; never for what she earns", () => {
    const e = normalizeSession({ ...base, checks: { afford: { level: "over", share: 0.6 }, trap: { fact: "earlyPayoff", agreed: true }, notSure: 0 } })
    expect(flagsOf(e)).toEqual(["agreed-to-wrong"])
    expect(e.needsReview).toBe(true)
  })
  it("adds the honesty block to the dashboard", () => {
    const h = stats(sampleSessions()).honesty
    expect(h.sessions).toBeGreaterThan(20)
    expect(h.trapCaught).toBeGreaterThan(0.5)
    expect(h).not.toHaveProperty("afford")
  })
})
