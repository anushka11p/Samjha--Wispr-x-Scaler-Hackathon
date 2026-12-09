/*
  The meaning check for the total, the fee line, the split of understanding into
  "remembers the amounts" and "understands the terms", unresolved facts by language, data
  retention and the masked loan number on her copy.
*/
import { describe, expect, it } from "vitest"
import { CHECK, DEMO_LOAN, FACTS, terms } from "./kfs"
import { gradeQuestion } from "./grade"
import { makeQuestion } from "./questions"
import { MEANING } from "./meaning"
import { LANGS } from "./i18n"
import { maskId, rupees } from "./utils"
import { yesNo } from "./intent"
import { pickFromAlternatives, type Lang } from "./numbers"

process.env.DATA_DIR = (process.env.TMPDIR || "/tmp") + "/samjha-meaning-" + Date.now()
process.env.SEED_SAMPLES = "0"
const server = await import("../../server/index.mjs")

const t = terms(DEMO_LOAN)

describe("the total is checked for meaning, not memory", () => {
  it("can be asked either way, and a retry keeps its answer, so agreeing again doesn't pass", () => {
    const yes = makeQuestion("total", t, () => 0, undefined, true)
    const no = makeQuestion("total", t, () => 0, undefined, false)
    expect([yes.expected, no.expected]).toEqual([true, false])
    expect(makeQuestion("total", t, () => 0, no).expected).toBe(false)
    expect(gradeQuestion(no, false, t)).toBe("exact")
    expect(gradeQuestion(no, true, t)).toBe("incorrect")
  })

  it("every language has the fee reason and both total questions, with her numbers", () => {
    for (const l of LANGS) {
      const m = MEANING[l]
      const fee = m.feeWhy(t.processingFee, t.amount, t.inHand)
      for (const x of [t.processingFee, t.amount, t.inHand]) expect(fee).toContain(rupees(x))
      expect(m.totalMore(t.amount)).not.toBe(m.totalOnly(t.amount))
    }
  })
})

describe("Tamil, Kannada and Telugu answers to the total question", () => {
  it("their yes and no words are read as yes and no", () => {
    const words: Array<[string, boolean]> = [["ஆமா", true], ["இல்ல", false], ["ಹೌದು", true], ["ಇಲ್ಲ", false], ["అవును", true], ["లేదు", false]]
    for (const [w, want] of words) expect(yesNo(w)).toBe(want)
  })
})

describe("Indian numbering and mixed speech", () => {
  it("crores and lakhs in every language, and English number words inside an Indian-language answer", () => {
    const cases: Array<[Lang, string, number]> = [
      ["hi", "दो करोड़ पचास लाख", 2.5e7], ["hi", "1,00,00,000", 1e7], ["en", "1.5 crore", 1.5e7], ["mr", "एक कोटी", 1e7],
      ["ta", "ஒரு கோடி", 1e7], ["kn", "ಒಂದು ಕೋಟಿ", 1e7], ["te", "ఒక కోటి", 1e7], ["bn", "এক কোটি", 1e7], ["gu", "એક કરોડ", 1e7],
      ["pa", "ਇੱਕ ਕਰੋੜ", 1e7], ["ml", "ഒരു കോടി", 1e7], ["or", "ଏକ କୋଟି", 1e7], ["hi", "ढाई लाख", 2.5e5], ["te", "2 లక్షలు", 2e5],
      ["hi", "two thousand आठ सौ साठ", 2860], ["te", "రెండు thousand eight hundred sixty", 2860], ["ta", "two thousand எண்ணூற்று அறுபது", 2860],
      ["kn", "ಎರಡು thousand eight hundred sixty", 2860],
    ]
    for (const [l, s, want] of cases) expect(pickFromAlternatives([s], l)?.value, `${l} ${s}`).toBe(want)
  })
  it("spoken Tamil forms of hundreds and tens", () => {
    const cases: Array<[string, number]> = [["ரெண்டாயிரத்து எண்ணூத்தி அறுபது ரூபாய்", 2860], ["எரநூத்தி அம்பது", 250], ["அஞ்சூறு", 500], ["நானூத்தி நாப்பது", 440]]
    for (const [s, want] of cases) expect(pickFromAlternatives([s], "ta")?.value, s).toBe(want)
  })
})

describe("understanding, split", () => {
  it("the server and the app agree on what each fact checks", () => {
    for (const f of FACTS) expect(server.CHECK[f]).toBe(CHECK[f])
    expect(Object.values(CHECK)).toContain("meaning")
    expect(Object.values(CHECK)).toContain("recall")
  })

  it("stats report recall and meaning apart, and unresolved facts per language", () => {
    const fact = (f: string, passed: boolean, firstTry: boolean) => ({ f, passed, firstTry, tries: firstTry ? 1 : 2 })
    const s1 = { id: "a", lang: "ta", outcome: "handback", started: 1, ended: 2, facts: [fact("inHand", true, true), fact("monthly", true, true), fact("total", false, false), fact("lateFee", true, true), fact("earlyPayoff", true, false)] }
    const s2 = { id: "b", lang: "hi", outcome: "sealed", started: 1, ended: 2, facts: FACTS.map((f) => fact(f, true, true)) }
    const st = server.stats([s1, s2])
    expect(st.understanding.recall.firstTry).toBe(1)
    expect(st.understanding.meaning.firstTry).toBe(0.5)
    expect(st.understanding.meaning.understood).toBe(0.75)
    expect(st.languages.find((l: { lang: string }) => l.lang === "ta").unresolved).toBe(1)
    expect(st.languages.find((l: { lang: string }) => l.lang === "hi").unresolved).toBe(0)
  })
})

describe("data retention", () => {
  const day = 86400000
  const now = 100 * day
  const list = [
    { id: "old", ended: now - 40 * day },
    { id: "new", ended: now - 5 * day },
    { id: "sample", ended: now - 400 * day, sample: true },
  ]
  it("removes only real sessions older than the setting", () => {
    expect(server.expired(list, 30, now).map((s: { id: string }) => s.id)).toEqual(["old"])
  })
  it("keeps everything when unset", () => {
    expect(server.expired(list, 0, now)).toEqual([])
  })
})

describe("her copy", () => {
  it("shows only the last four characters of the loan number", () => {
    expect(maskId("SFB-2026-48213")).toBe("•••8213")
    expect(maskId("123")).toBe("123")
  })
})
