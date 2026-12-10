/*
  "क्या आप अकेली हैं?": before Samjha says her loan's amounts out loud, it asks whether she is on
  her own. If she isn't, the amounts are said as "the amount on the screen" and she taps instead.
*/
import { describe, expect, it } from "vitest"
import { ALONE_LINES, hasAlone, NATIVE_REVIEW_ALONE, quietAmounts } from "./alone"

const FIVE = ["hi", "mr", "ta", "kn", "en"] as const

describe("the lines", () => {
  it("are there in the five languages, and say no amount themselves", () => {
    for (const l of FIVE) {
      const L = ALONE_LINES[l]
      for (const line of [L.title, L.ask, L.no, L.quiet, L.yesTile, L.noTile, L.wait]) {
        expect(line.trim().length).toBeGreaterThan(2)
        expect(line).not.toMatch(/₹|\d/)
      }
    }
  })

  it("are asked only where the lines exist: the other six languages go on as before", () => {
    for (const l of FIVE) expect(hasAlone(l)).toBe(true)
    for (const l of ["bn", "te", "gu", "pa", "ml", "or"] as const) expect(hasAlone(l)).toBe(false)
  })

  it("Marathi, Tamil and Kannada are machine-drafted and flagged for review", () => {
    expect([...NATIVE_REVIEW_ALONE].sort()).toEqual(["kn", "mr", "ta"])
  })
})

describe("quietAmounts", () => {
  it("says every rupee amount as 'the amount on the screen', in her language", () => {
    expect(quietAmounts("आपकी किश्त ₹2,860 है।", "hi")).toBe(`आपकी किश्त ${ALONE_LINES.hi.quiet} है।`)
    expect(quietAmounts("Late by a day: ₹250. In all you pay ₹29,400.", "en")).toBe(`Late by a day: ${ALONE_LINES.en.quiet}. In all you pay ${ALONE_LINES.en.quiet}.`)
    expect(quietAmounts("दरमहा ₹ 2,860 भरायचे.", "mr")).toBe(`दरमहा ${ALONE_LINES.mr.quiet} भरायचे.`)
    expect(quietAmounts("மாசம் ₹2,860 கட்டணும்.", "ta")).toBe(`மாசம் ${ALONE_LINES.ta.quiet} கட்டணும்.`)
    expect(quietAmounts("ತಿಂಗಳಿಗೆ ₹2,860 ಕಟ್ಟಬೇಕು.", "kn")).toBe(`ತಿಂಗಳಿಗೆ ${ALONE_LINES.kn.quiet} ಕಟ್ಟಬೇಕು.`)
  })

  it("also catches an amount written without the rupee sign, and decimals", () => {
    expect(quietAmounts("कुल 29,400 देने हैं", "hi")).toBe(`कुल ${ALONE_LINES.hi.quiet} देने हैं`)
    expect(quietAmounts("₹1,508.50 fee", "en")).toBe(`${ALONE_LINES.en.quiet} fee`)
  })

  it("leaves months, days and counts as they are: those aren't her money", () => {
    for (const s of ["12 महीने", "5 दिन बाद", "3 किश्तें", "पहली 6 महीने में"]) expect(quietAmounts(s, "hi")).toBe(s)
  })
})
