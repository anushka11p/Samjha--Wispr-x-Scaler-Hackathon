import { describe, expect, it } from "vitest"
import { DEMO_LOAN, terms } from "./kfs"
import { daysOf, daysToDueDay, decide, sarathiNext, snapOf, weakFacts, type Draft, type Snapshot } from "./sarathi"
import { asksToPay } from "./intent"
import { matchIntent } from "./ask"
import { SCENARIO_LINES, sarathiLine, otherLine } from "./scenario-lines"
import type { ScenarioLang } from "./scenarios"
import { rupees } from "./utils"

/** Sunita's loan: ₹2,860 a month, ₹250 if late; with 7 days of grace unless a test says otherwise */
const t = terms({ ...DEMO_LOAN, graceDays: 7 })
const noGrace = terms(DEMO_LOAN)
const snap = (s: Partial<Snapshot>): Snapshot => ({ cash: 0, incoming: 0, incomingDaysAway: 0, mustSpend: 0, daysToDue: 3, ...s })

describe("decide: pay, wait, or call the officer", () => {
  it("green: what is in hand after essentials covers the instalment; says what is left", () => {
    const d = decide(t, snap({ cash: 5000, mustSpend: 1000 }))
    expect(d).toMatchObject({ light: "green", left: 1140, lateCost: 0, callOfficer: false })
  })

  it("green: money arriving by the due date covers it", () => {
    const d = decide(t, snap({ cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 2, daysToDue: 3 }))
    expect(d).toMatchObject({ light: "green", left: 1640, payOnDay: 2 })
  })

  it("amber: short on the due date, but the money comes inside the grace days: wait, no late fee", () => {
    const d = decide(t, snap({ cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 6, daysToDue: 3 }))
    expect(d).toMatchObject({ light: "amber", payOnDay: 6, afterDue: 3, lateCost: 0, callOfficer: false })
  })

  it("red: nothing coming: the late fee from her KFS, and call the officer before the due date", () => {
    const d = decide(t, snap({ cash: 1500, mustSpend: 1000 }))
    expect(d).toMatchObject({ light: "red", lateCost: 250, callOfficer: true, left: null, payOnDay: null })
  })

  it("red: the money comes, but after the grace days", () => {
    expect(decide(t, snap({ cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 11, daysToDue: 3 })).light).toBe("red")
    // the last day of grace still counts
    expect(decide(t, snap({ cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 10, daysToDue: 3 })).light).toBe("amber")
  })

  it("red: the money that comes isn't enough", () => {
    expect(decide(t, snap({ cash: 1000, incoming: 1000, incomingDaysAway: 2 })).light).toBe("red")
  })

  it("with no grace days entered, amber never shows", () => {
    expect(decide(noGrace, snap({ cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 4, daysToDue: 3 })).light).toBe("red")
    expect(decide(noGrace, snap({ cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 3, daysToDue: 3 })).light).toBe("green")
  })

  it("essentials always come first: ₹3,000 in hand covers a ₹2,900 kisht, but not with ₹1,500 of medicine", () => {
    const spec = terms({ ...DEMO_LOAN, emi: 2900 })
    expect(decide(spec, snap({ cash: 3000 })).light).toBe("green")
    expect(decide(spec, snap({ cash: 3000, mustSpend: 1500 })).light).toBe("red")
  })

  it("reports free money and the gap the way the rule is written", () => {
    const d = decide(t, snap({ cash: 3000, mustSpend: 1500, incoming: 1000, incomingDaysAway: 20 }))
    expect(d.free).toBe(2500) // 3,000 + 1,000 − 1,500
    expect(d.gap).toBe(360) // 2,860 − 2,500
  })

  it("essentials bigger than the cash in hand are still essentials", () => {
    const d = decide(t, snap({ cash: 500, mustSpend: 2000, incoming: 6000, incomingDaysAway: 2 }))
    expect(d).toMatchObject({ light: "green", left: 1640 })
  })
})

describe("'paisa de doon?': she asks whether to pay, in her own words", () => {
  const ASKS: Record<ScenarioLang, string[]> = {
    hi: ["क्या मैं किश्त दे दूँ?", "पैसा दूं क्या", "paisa de doon?", "अभी किश्त भर दूँ?"],
    mr: ["हप्ता भरू का?", "पैसे देऊ का?"],
    ta: ["தவணை கட்டலாமா?", "பணம் கட்டட்டுமா?"],
    kn: ["ಕಂತು ಕಟ್ಟಲಾ?", "ಹಣ ಕಟ್ಟಬಹುದಾ?"],
    en: ["Should I pay now?", "can I pay the instalment"],
  }
  for (const [lang, list] of Object.entries(ASKS))
    it(`${lang}: heard as "should I pay?"`, () => {
      for (const q of list) expect(asksToPay(q), q).toBe(true)
    })

  it("her other questions still get their own answers", () => {
    expect(asksToPay("किश्त नहीं दे पाऊँगी तो क्या होगा?")).toBe(false)
    expect(matchIntent("किश्त नहीं दे पाऊँगी तो क्या होगा?")).toBe("missPayment")
    // "can't pay" in Kannada holds the same letters as "shall I pay?"
    expect(asksToPay("ಕಂತು ಕಟ್ಟಲಾಗುವುದಿಲ್ಲ")).toBe(false)
    for (const q of ["शिकायत कहाँ करूँ?", "कुल कितना देना है", "can I repay early?", "जल्दी चुका दूँ तो?", "पैसा निकल जाएगा"]) expect(asksToPay(q), q).toBe(false)
  })
})

describe("the days she names", () => {
  const DAYS: Array<[ScenarioLang, string, number | null]> = [
    ["hi", "दो दिन में", 2], ["hi", "कल", 1], ["hi", "परसों", 2], ["hi", "आज ही", 0], ["hi", "एक हफ़्ते में", 7], ["hi", "दस दिन", 10], ["hi", "अगले महीने", 30],
    ["hi", "पता नहीं", null], ["hi", "कुछ दिन में", null],
    // her amount said with the days is not a number of days
    ["hi", "10 दिन में 3000 आएँगे", 10],
    ["mr", "दोन दिवसांनी", 2], ["mr", "उद्या", 1], ["mr", "परवा", 2], ["mr", "आठवड्याने", 7],
    ["ta", "இரண்டு நாள்ல", 2], ["ta", "நாளைக்கு", 1], ["ta", "நாளை மறுநாள்", 2], ["ta", "ஒரு வாரத்துல", 7],
    ["kn", "ಎರಡು ದಿನದಲ್ಲಿ", 2], ["kn", "ನಾಳೆ", 1], ["kn", "ನಾಡಿದ್ದು", 2], ["kn", "ಒಂದು ವಾರದಲ್ಲಿ", 7],
    ["en", "in 3 days", 3], ["en", "tomorrow", 1], ["en", "the day after tomorrow", 2], ["en", "next week", 7], ["en", "two weeks", 14], ["en", "today", 0],
  ]
  for (const [lang, text, want] of DAYS)
    it(`${lang}: "${text}" is ${want === null ? "no answer" : want + " days"}`, () => {
      expect(daysOf(text, lang)).toBe(want)
    })
})

describe("days to her instalment, from the due day the officer entered", () => {
  it("counts from today to the day this month, or next month once it has passed", () => {
    expect(daysToDueDay(10, new Date(2027, 0, 7, 12).getTime())).toBe(3)
    expect(daysToDueDay(10, new Date(2027, 0, 10, 12).getTime())).toBe(0)
    expect(daysToDueDay(10, new Date(2027, 0, 12, 12).getTime())).toBe(29) // 10 Feb
    expect(daysToDueDay(5, new Date(2026, 11, 20, 12).getTime())).toBe(16) // 5 Jan, over the year's end
  })
})

describe("Sarathi asks only what it needs, one number at a time", () => {
  const empty: Draft = { cash: null, mustSpend: null, incoming: null, incomingDaysAway: null, daysToDue: null }
  it("cash, essentials, money coming, when it comes, then the due date when the officer didn't enter one", () => {
    expect(sarathiNext(empty)).toBe("cash")
    expect(sarathiNext({ ...empty, cash: 2000 })).toBe("must")
    expect(sarathiNext({ ...empty, cash: 2000, mustSpend: 500 })).toBe("incoming")
    expect(sarathiNext({ ...empty, cash: 2000, mustSpend: 500, incoming: 3000 })).toBe("inDays")
    expect(sarathiNext({ ...empty, cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 6 })).toBe("due")
    expect(sarathiNext({ cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 6, daysToDue: 3 })).toBe(null)
  })
  it("nothing coming: no 'when'", () => {
    const d: Draft = { cash: 2000, mustSpend: 500, incoming: 0, incomingDaysAway: null, daysToDue: 3 }
    expect(sarathiNext(d)).toBe(null)
    expect(snapOf(d)).toEqual({ cash: 2000, mustSpend: 500, incoming: 0, incomingDaysAway: 0, daysToDue: 3 })
    expect(snapOf({ ...d, daysToDue: null })).toBe(null)
  })
})

describe("what she tripped on comes back in Sarathi's reminders", () => {
  it("a fact she got wrong at least once, or needed the officer for, is weak; one she got right, or was never asked, is not", () => {
    const w = weakFacts([
      { fact: "lateFee", misses: 2 },
      { fact: "monthly", misses: 0 },
      { fact: "total", misses: 0, help: true },
      { fact: "inHand", misses: 0 },
      { fact: "earlyPayoff", misses: 1 },
    ])
    expect(w).toEqual(["lateFee", "total", "earlyPayoff"])
  })
})

describe("what Sarathi says: one light and one short answer, in five languages", () => {
  const LANGS: ScenarioLang[] = ["hi", "mr", "ta", "kn", "en"]
  const amber = decide(t, snap({ cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 6, daysToDue: 3 }))
  const green = decide(t, snap({ cash: 5000, mustSpend: 1000 }))
  const red = decide(t, snap({ cash: 1500, mustSpend: 1000 }))

  for (const l of LANGS)
    it(`${l}: green says what is left, amber the grace days, red the late fee`, () => {
      const g = sarathiLine(green, t, l)
      expect(g).toContain(rupees(1140))
      const a = sarathiLine(amber, t, l)
      // in 6 days: 3 days after the due date, inside the 7 days of grace
      expect(a).toContain("7")
      expect(a).toContain("3")
      expect(a).not.toContain(rupees(250))
      const r = sarathiLine(red, t, l)
      expect(r).toContain(rupees(250))
      expect(new Set([g, a, r]).size).toBe(3)
      for (const line of [g, a, r]) expect(line.length).toBeLessThan(260)
    })

  it("she missed the late fee: Sarathi says its rule again, even on a green day", () => {
    expect(sarathiLine(green, t, "hi")).not.toContain(rupees(250))
    expect(sarathiLine(green, t, "hi", ["lateFee"])).toContain(rupees(250))
    expect(sarathiLine(green, t, "hi", ["monthly"])).toContain(rupees(2860))
  })

  it("red: what the other lender would take, next to her late fee; only arithmetic, no advice", () => {
    expect(otherLine(250, 600, "hi")).toContain(rupees(600))
    expect(otherLine(250, 600, "hi")).toContain(rupees(250))
    expect(otherLine(250, 600, "en")).toMatch(/costs more/)
    expect(otherLine(250, 200, "en")).not.toMatch(/costs more/)
    for (const l of LANGS) expect(SCENARIO_LINES[l].sarathi.ask.cash.length).toBeGreaterThan(5)
  })
})
