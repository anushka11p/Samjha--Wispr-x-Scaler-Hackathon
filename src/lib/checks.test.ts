import { describe, expect, it } from "vitest"
import { affordability, aprGap, ownFact, ownWords, pickTrap, trapFacts } from "./checks"
import { CHECK_LINES, SKIP_WORDS } from "./checks-lines"
import { DEMO_LOAN, terms } from "./kfs"
import { LANGS } from "./i18n"
import { makeOwn, makeQuestion, makeRecheck, makeTrap } from "./questions"
import { gradeQuestion } from "./grade"
import { cleanChecks, flagsOf, normalizeSession, stats } from "../../server/index.mjs"
import { sampleSessions } from "../../server/samples.mjs"

const t = terms(DEMO_LOAN) // ₹30,000, fee ₹600, EMI ₹2,860, late fee ₹250

describe("affordability, in her own money", () => {
  it("turns the instalment into a day's money", () => {
    expect(affordability(2860, null, null)).toEqual({ perDay: 95, left: null, share: null, level: "unknown" })
  })
  it("says what is left and stays ok under 40%", () => {
    const a = affordability(2860, 12000, 0)
    expect(a.left).toBe(9140)
    expect(a.level).toBe("ok")
  })
  it("counts her other instalments too, and flags over half of income (RBI microfinance rule)", () => {
    expect(affordability(2860, 12000, 2000).level).toBe("tight") // 40.5%
    expect(affordability(2860, 8000, 2000).level).toBe("over") // 60.8%
    expect(affordability(2860, 5000, 3000).left).toBeLessThan(0)
  })
  it("never divides by a missing income", () => {
    expect(affordability(2860, 0, 1000).level).toBe("unknown")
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

describe("the wrong statement", () => {
  it("is always answered no, and agreeing is graded incorrect", () => {
    for (const f of trapFacts(t)) {
      const q = makeTrap(f)
      expect(q.expected).toBe(false)
      expect(gradeQuestion(q, true, t)).toBe("incorrect")
      expect(gradeQuestion(q, false, t)).toBe("exact")
    }
  })
  it("never claims the full amount reaches her hand when there is no fee", () => {
    const noFee = terms({ ...DEMO_LOAN, processingFee: 0 })
    expect(trapFacts(noFee)).not.toContain("inHand")
    for (let i = 0; i < 20; i++) expect(pickTrap(noFee)).not.toBe("inHand")
  })
})

describe("asked again another way", () => {
  it("flips the meaning question, so a guess has to be right twice", () => {
    const first = makeQuestion("total", t, () => 0)
    const again = makeRecheck(first, t, "meaning")
    expect(again.role).toBe("recheck")
    expect(again.variant).not.toBe(first.variant)
    expect(again.expected).toBe(!first.expected)
  })
  it("asks early payoff about the other side of the window", () => {
    const first = makeQuestion("earlyPayoff", t, () => 0)
    const again = makeRecheck(first, t, "meaning")
    expect(again.expected).toBe(!first.expected)
  })
})

describe("her own words", () => {
  const own = (lang: Parameters<typeof ownWords>[1], text: string, fact = ownFact(t)) => ownWords(fact, lang, [text], t).credited
  it("asks why less reaches her hand when there is a fee, otherwise about paying late", () => {
    expect(ownFact(t)).toBe("inHand")
    expect(ownFact(terms({ ...DEMO_LOAN, processingFee: 0 }))).toBe("lateFee")
    expect(makeOwn("inHand").kind).toBe("words")
  })
  it("credits the idea in her words, in several languages", () => {
    expect(own("hi", "लोन बनाने की फीस कट जाती है")).toBe(true)
    expect(own("hi", "छह सौ रुपये काट लेते हैं")).toBe(true)
    expect(own("ta", "ப்ராசஸிங் கட்டணம் பிடிச்சுக்குவாங்க")).toBe(true)
    expect(own("kn", "ಶುಲ್ಕ ಕಡಿತ ಆಗುತ್ತೆ")).toBe(true)
    expect(own("en", "they keep a fee")).toBe(true)
  })
  it("credits the amount itself", () => {
    expect(own("hi", "छह सौ")).toBe(true)
    expect(own("hi", "दो सौ पचास रुपये ज़्यादा", "lateFee")).toBe(true)
  })
  it("does not credit a denial, a wrong idea or a guess (trap answers)", () => {
    expect(own("hi", "कोई जुर्माना नहीं लगता", "lateFee")).toBe(false)
    expect(own("hi", "पता नहीं")).toBe(false)
    expect(own("hi", "बैंक वाले अच्छे हैं")).toBe(false)
    expect(own("en", "nothing extra", "lateFee")).toBe(false)
    expect(own("hi", "पाँच सौ")).toBe(false)
  })
})

describe("lines in every language", () => {
  it("has every line, with the amounts in it", () => {
    for (const l of LANGS) {
      const L = CHECK_LINES[l]
      expect(L.incomeAsk.length).toBeGreaterThan(20)
      expect(L.perDay(2860, 95)).toMatch(/95/)
      expect(L.left(9140)).toMatch(/9,140/)
      expect(L.trap.monthly(2860)).toMatch(/2,860/)
      expect(L.aprGap("24", "26.6")).toMatch(/26\.6/)
      expect(Object.values(L.ui).every((v) => v.length > 0)).toBe(true)
    }
  })
  it("has a skip word for the income question", () => {
    expect(SKIP_WORDS.length).toBeGreaterThan(10)
  })
})

describe("the lender's server", () => {
  const base = { id: "s1", loanId: "L1", outcome: "sealed", facts: [] }
  it("keeps the share and level, never an income", () => {
    const c = cleanChecks({ afford: { level: "over", share: 0.61, income: 8000, otherLoans: true }, trap: { fact: "lateFee", agreed: true }, recheck: [{ fact: "total", reason: "meaning", same: false }], own: [], notSure: 2, aprGap: null, officerAway: true })
    expect(JSON.stringify(c)).not.toMatch(/8000/)
    expect(c.afford).toEqual({ level: "over", share: 0.61, otherLoans: true })
  })
  it("drops unknown facts and junk", () => {
    const c = cleanChecks({ afford: { level: "rich" }, trap: { fact: "x" }, recheck: [{ fact: "nope" }], own: "x" })
    expect(c.afford.level).toBe("unknown")
    expect(c.trap).toBeNull()
    expect(c.recheck).toEqual([])
    expect(c.own).toEqual([])
  })
  it("flags a sealed session for review when she agreed to a wrong statement or can't afford it", () => {
    const e = normalizeSession({ ...base, checks: { afford: { level: "over", share: 0.6 }, trap: { fact: "monthly", agreed: true }, recheck: [], own: [], notSure: 0 } })
    expect(flagsOf(e)).toEqual(["over-half-income", "agreed-to-wrong"])
    expect(e.needsReview).toBe(true)
  })
  it("adds the honesty block to the dashboard", () => {
    const h = stats(sampleSessions()).honesty
    expect(h.sessions).toBeGreaterThan(20)
    expect(h.trapCaught).toBeGreaterThan(0.5)
    expect(h.afford.over).toBeGreaterThan(0)
  })
})
