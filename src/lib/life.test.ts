/*
  "Use it in her life": the money in hand is asked as a choice she would really face, not a sum.
  "Say you want to buy something for ₹30,000 with this loan: will the full ₹30,000 come to your
  hand, or a little less?" Asked once the situations are done, before her seal.
*/
import { describe, expect, it } from "vitest"
import { DEMO_LOAN, terms } from "@/lib/kfs"
import { seeded, saidIn, heard } from "@/app/harness"
import { PERSONAS, runPersona } from "@/app/personas.test"
import { LIFE_LANGS, lifeAsk, lifeQuestion, lifeTile, lifeWord } from "./life"

const t = terms({ ...DEMO_LOAN, graceDays: 5 })
const U = PERSONAS[0]
/** the understander, except for the money-in-hand question */
const sayingOnLife = (lines: string[]) => {
  let i = 0
  return { ...U, number: (c: Parameters<typeof U.number>[0], q: Parameters<typeof U.number>[1]) => (q.life ? heard(lines[Math.min(i++, lines.length - 1)]) : U.number(c, q)) }
}

describe("full ₹30,000, or a little less?", () => {
  it("two choices, the full loan or what comes to her hand; a retry asks it the other way round", () => {
    const q = lifeQuestion(t, seeded(1), undefined, "inHand-1")
    expect(q.life).toBe(true)
    expect(q.fact).toBe("inHand")
    expect(q.expected).toBe(29400)
    expect([...q.choices].sort()).toEqual([29400, 30000])
    expect(lifeQuestion(t, seeded(1), q, "inHand-2").variant).toBe((q.variant + 1) % 2)
  })

  it("asked in five languages, both ways round, with the loan amount and never a percentage", () => {
    expect(LIFE_LANGS).toEqual(["hi", "mr", "ta", "kn", "en"])
    for (const lang of LIFE_LANGS)
      for (const v of [0, 1]) {
        const line = lifeAsk(lang, t, v)
        expect(line, lang).toContain("₹30,000")
        expect(line, lang).not.toMatch(/%|APR|₹29,400/)
      }
  })

  it("her words: a little less, the full amount, or both said at once (a question repeated back is not an answer)", () => {
    expect(lifeWord("hi", "थोड़े कम")).toBe("less")
    expect(lifeWord("hi", "कम आएँगे")).toBe("less")
    expect(lifeWord("hi", "पूरे आएँगे")).toBe("full")
    expect(lifeWord("hi", "पूरे आएँगे, या थोड़े कम?")).toBe("both")
    expect(lifeWord("hi", "पूरे ₹30,000")).toBe("full")
    expect(lifeWord("hi", "मेरी कमाई से")).toBeNull()
    expect(lifeWord("en", "a little less")).toBe("less")
    expect(lifeWord("en", "the full amount")).toBe("full")
    expect(lifeWord("mr", "थोडे कमी")).toBe("less")
    expect(lifeWord("ta", "கொஞ்சம் குறைவா")).toBe("less")
    expect(lifeWord("kn", "ಪೂರ್ತಿ")).toBe("full")
  })

  it("the picture tiles say it in words: the full amount, or a little less (no amount to copy)", () => {
    expect(lifeTile("hi", t, 30000)).toBe("पूरे ₹30,000")
    expect(lifeTile("hi", t, 29400)).toBe("थोड़े कम")
  })

  it("in a session: asked after the situations, right is told the exact amount, and she is sealed", () => {
    for (let seed = 1000; seed < 1010; seed++) {
      const { outcome, s, log } = runPersona(U, seed)
      expect(outcome).toBe("understood")
      expect(s.facts.inHand.tries).toBe(1)
      expect(s.facts.inHand.status).toBe("passed")
      const said = saidIn(log)
      expect(said.some((x) => x.includes("₹30,000 का सामान"))).toBe(true)
      expect(said.some((x) => x.includes("₹600") && x.includes("₹29,400") && x.startsWith("सही"))).toBe(true)
    }
  })

  it("the full amount, then a little less once the fee is explained: sealed", () => {
    const { outcome, s, log } = runPersona(sayingOnLife(["पूरे आएँगे", "थोड़े कम"]), 1003)
    expect(outcome).toBe("understood")
    expect(s.facts.inHand.tries).toBe(2)
    expect(saidIn(log).some((x) => x.includes("₹600 फीस पहले कट जाती है"))).toBe(true)
  })

  it("the full amount twice: the officer explains it in person, never sealed", () => {
    const { outcome, s } = runPersona(sayingOnLife(["पूरे आएँगे"]), 1003)
    expect(outcome).toBe("officer")
    expect(s.facts.inHand.status).toBe("help")
  })

  it("the end of the question said back is asked again, never taken as her answer", () => {
    const { s } = runPersona(sayingOnLife(["₹30,000 आएँगे, या थोड़े कम?", "थोड़े कम"]), 1003)
    const words = s.facts.inHand.attempts.map((a) => a.heard)
    expect(words).toEqual(["थोड़े कम"])
    expect(s.facts.inHand.unclear).toBe(1)
  })

  it("a loan with no fee: nothing to ask, the full amount comes to her hand", () => {
    const free = terms({ ...DEMO_LOAN, processingFee: 0 })
    expect(free.inHand).toBe(free.amount)
    const { outcome, s } = runPersona(U, 1003, undefined, { ...DEMO_LOAN, graceDays: 5, processingFee: 0 })
    expect(outcome).toBe("understood")
    expect(s.facts.inHand.tries).toBe(0)
  })
})
