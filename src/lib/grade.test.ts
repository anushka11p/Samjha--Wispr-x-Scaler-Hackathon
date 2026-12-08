import { describe, expect, it } from "vitest"
import { gradeHeard, gradeNumber, gradeYesNo, tolerance, understood } from "./grade"
import { groupSum, totalSteps } from "./numeracy"
import { SAKHI } from "./sakhi"
import { LANGS } from "./i18n"

describe("answer grades", () => {
  it("₹1,500 for a ₹1,508 fee is approximate, ₹1,200 is not", () => {
    expect(gradeNumber("fee", 1508, 1500)).toBe("approx")
    expect(gradeNumber("fee", 1508, 1200)).toBe("incorrect")
    expect(gradeNumber("fee", 1508, 1508)).toBe("exact")
  })

  it("approximate is never recorded as exact", () => {
    expect(gradeNumber("monthly", 2860, 2850)).toBe("approx")
    expect(gradeNumber("monthly", 2860, 2860.4)).toBe("exact")
  })

  it("tolerance is per field, not one rule for everything", () => {
    expect(tolerance("monthly", 2860)).toBeCloseTo(57.2)
    expect(tolerance("lateFee", 250)).toBe(10)
    expect(tolerance("lateFee", 1000)).toBe(40)
    expect(tolerance("apr", 30)).toBe(0.5)
    expect(gradeNumber("lateFee", 250, 240)).toBe("approx")
    expect(gradeNumber("lateFee", 250, 200)).toBe("incorrect")
  })

  it("in-hand amount: the loan amount is never close, and missing half the fee isn't either", () => {
    const ctx = { fee: 600, confusers: [30000] }
    expect(gradeNumber("inHand", 29400, 30000, ctx)).toBe("incorrect")
    expect(gradeNumber("inHand", 29400, 29500, ctx)).toBe("approx")
    expect(gradeNumber("inHand", 29400, 29750, ctx)).toBe("incorrect")
  })

  it("lakhs and large totals", () => {
    expect(gradeNumber("total", 150000, 150000)).toBe("exact")
    expect(gradeNumber("total", 150000, 149000)).toBe("approx")
    expect(gradeNumber("total", 150000, 100000)).toBe("incorrect")
  })

  it("APR in percentage points, with decimals", () => {
    expect(gradeNumber("apr", 26.8, 26.8)).toBe("exact")
    expect(gradeNumber("apr", 26.8, 27)).toBe("approx")
    expect(gradeNumber("apr", 26.8, 30)).toBe("incorrect")
  })

  it("nothing heard is ambiguous, never incorrect", () => {
    expect(gradeNumber("monthly", 2860, null)).toBe("ambiguous")
    expect(gradeNumber("monthly", 2860, NaN)).toBe("ambiguous")
    expect(gradeYesNo(true, null)).toBe("ambiguous")
    expect(gradeHeard("monthly", 2860, [])).toBe("ambiguous")
    expect(understood("ambiguous")).toBe(false)
  })

  it("two numbers that disagree are ambiguous; exact among them wins", () => {
    expect(gradeHeard("monthly", 2860, [2860, 12])).toBe("exact")
    expect(gradeHeard("monthly", 2860, [2850, 5000])).toBe("ambiguous")
  })

  it("yes/no is exact or incorrect", () => {
    expect(gradeYesNo(true, true)).toBe("exact")
    expect(gradeYesNo(true, false)).toBe("incorrect")
  })
})

describe("assisted numeracy", () => {
  it("₹2,000 × 15 becomes three groups of five months of ₹10,000", () => {
    expect(groupSum(2000, 15)).toEqual([
      { months: 5, sum: 10000 },
      { months: 5, sum: 10000 },
      { months: 5, sum: 10000 },
    ])
  })

  it("groups always add up to the total", () => {
    for (const months of [2, 3, 7, 11, 12, 13, 18, 24, 36, 60, 97]) {
      const g = groupSum(2860, months)
      expect(g.reduce((a, x) => a + x.sum, 0)).toBe(2860 * months)
      expect(g.reduce((a, x) => a + x.months, 0)).toBe(months)
    }
  })

  it("12 months is two halves of six", () => {
    expect(groupSum(2860, 12).map((g) => g.months)).toEqual([6, 6])
  })

  it("every language speaks the breakdown with the real total", () => {
    for (const l of LANGS) {
      const lines = totalSteps(l, 2000, 15)
      expect(lines.length).toBe(5)
      expect(lines.at(-1)).toContain("30,000")
      expect(SAKHI[l].name.length).toBeGreaterThan(0)
    }
  })
})
