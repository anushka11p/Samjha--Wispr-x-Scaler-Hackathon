import { describe, expect, it } from "vitest"
import { DEMO_LOAN, terms } from "./kfs"
import { daysOf, daysToDueDay, decide, sarathiNext, snapOf, sureOf, type Draft, type Snapshot } from "./sarathi"
import { againOf, needsOf } from "./needs"
import type { FactRecord } from "./record"
import { asksToPay } from "./intent"
import { matchIntent } from "./ask"
import { SCENARIO_LINES, sarathiLine, otherLine } from "./scenario-lines"
import type { ScenarioLang } from "./scenarios"
import { rupees } from "./utils"

/** Mohana's loan: ₹2,860 a month, ₹250 if late; with 7 days of grace unless a test says otherwise */
const t = terms({ ...DEMO_LOAN, graceDays: 7 })
const noGrace = terms(DEMO_LOAN)
/** stated as none on her paper, not left out */
const stated0 = terms({ ...DEMO_LOAN, graceDays: 0 })
/** she is sure of the money she expects, unless a test says otherwise */
const snap = (s: Partial<Snapshot>): Snapshot => ({ cash: 0, incoming: 0, incomingDaysAway: 0, sure: true, mustSpend: 0, daysToDue: 3, ...s })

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
    expect(decide(stated0, snap({ cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 4, daysToDue: 3 })).light).toBe("red")
  })

  it("essentials always come first: ₹3,000 in hand covers a ₹2,900 kisht, but not with ₹1,500 of medicine", () => {
    const spec = terms({ ...DEMO_LOAN, emi: 2900 })
    expect(decide(spec, snap({ cash: 3000 })).light).toBe("green")
    expect(decide(spec, snap({ cash: 3000, mustSpend: 1500 })).light).toBe("red")
  })

  it("what she has for the due date: cash, plus money sure to come by then, minus essentials; later money isn't counted", () => {
    const late = decide(t, snap({ cash: 3000, mustSpend: 1500, incoming: 1000, incomingDaysAway: 20 }))
    expect(late).toMatchObject({ free: 1500, gap: 1360, notCounted: 1000 }) // 3,000 − 1,500; the ₹1,000 comes 17 days late
    const soon = decide(t, snap({ cash: 3000, mustSpend: 1500, incoming: 1000, incomingDaysAway: 2 }))
    expect(soon).toMatchObject({ free: 2500, gap: 360, notCounted: 0 }) // 3,000 + 1,000 − 1,500
  })

  it("essentials bigger than the cash in hand are still essentials", () => {
    const d = decide(t, snap({ cash: 500, mustSpend: 2000, incoming: 6000, incomingDaysAway: 2 }))
    expect(d).toMatchObject({ light: "green", left: 1640 })
  })

  it("never pay out of her essentials today because money comes later: green only from what's left after them", () => {
    // ₹3,000 in hand, ₹1,500 of it for medicine: paying ₹2,860 now would take the medicine money
    const inGrace = decide(t, snap({ cash: 3000, mustSpend: 1500, incoming: 5000, incomingDaysAway: 6, daysToDue: 3 }))
    expect(inGrace).toMatchObject({ light: "amber", payOnDay: 6 })
    expect(decide(t, snap({ cash: 3000, mustSpend: 1500, incoming: 5000, incomingDaysAway: 30, daysToDue: 3 })).light).toBe("red")
  })
})

describe("careful: what Sarathi can't confirm, it says, instead of a confident light", () => {
  const AMBER = { cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 6, daysToDue: 3 }
  it("money she expects counts only if she is sure of it; if it would have changed the answer, Sarathi says it didn't count it", () => {
    expect(decide(t, snap({ ...AMBER, sure: false }))).toMatchObject({ light: "red", unsure: ["income"], notCounted: 3000, callOfficer: true })
    expect(decide(t, snap({ ...AMBER, incomingDaysAway: 2, sure: false }))).toMatchObject({ light: "red", unsure: ["income"] })
    // enough in hand already, or not enough even with it: the doubt changes nothing, so it isn't mentioned
    expect(decide(t, snap({ cash: 5000, incoming: 3000, incomingDaysAway: 2, sure: false }))).toMatchObject({ light: "green", unsure: [] })
    expect(decide(t, snap({ cash: 500, incoming: 1000, incomingDaysAway: 2, sure: false }))).toMatchObject({ light: "red", unsure: [] })
  })

  it("grace days her loan paper doesn't state are never a free delay: Sarathi can't tell whether paying late costs the fee", () => {
    expect(decide(noGrace, snap({ ...AMBER, incomingDaysAway: 4 }))).toMatchObject({ light: "red", unsure: ["grace"], lateCost: 250, callOfficer: true })
    // stated as none: the fee applies, nothing to confirm
    expect(decide(stated0, snap({ ...AMBER, incomingDaysAway: 4 }))).toMatchObject({ light: "red", unsure: [] })
    // no delay in question: nothing coming, or it comes by the due date
    expect(decide(noGrace, snap({ cash: 1500, mustSpend: 1000 })).unsure).toEqual([])
    expect(decide(noGrace, snap({ ...AMBER, incomingDaysAway: 3 }))).toMatchObject({ light: "green", unsure: [] })
  })

  it("a number that can't be right gets no light, only a request to change it", () => {
    for (const bad of [{ cash: -100 }, { mustSpend: Number.NaN }, { incoming: Number.POSITIVE_INFINITY, incomingDaysAway: 2 }, { daysToDue: 90 }, { daysToDue: 2.5 }, { incoming: 500, incomingDaysAway: -1 }, { incoming: 500, incomingDaysAway: 400 }])
      expect(decide(t, snap(bad)), JSON.stringify(bad)).toMatchObject({ light: null, unsure: ["input"], callOfficer: false })
  })

  it("a loan paper without an instalment gets no light; without a late fee, red can't say what paying late costs", () => {
    expect(decide({ ...t, emi: 0 }, snap({ cash: 5000 }))).toMatchObject({ light: null, unsure: ["emi"] })
    expect(decide({ ...t, lateFee: 0 }, snap({ cash: 1500, mustSpend: 1000 }))).toMatchObject({ light: "red", unsure: ["lateFee"], lateCost: 0, callOfficer: true })
  })
})

describe("is the money sure to come? in her words", () => {
  const cases: Array<[ScenarioLang, string, boolean | null]> = [
    ["hi", "हाँ पक्का आएगा", true],
    ["hi", "पक्का नहीं", false],
    ["hi", "पता नहीं", false],
    ["hi", "नहीं", false],
    ["en", "yes, for sure", true],
    ["en", "not sure", false],
    ["mr", "नक्की येईल", true],
    ["ta", "நிச்சயமா வரும்", true],
    ["kn", "ಖಂಡಿತ ಬರುತ್ತೆ", true],
    ["hi", "दूध वाला", null],
  ]
  for (const [lang, text, want] of cases)
    it(`${lang}: "${text}" is ${want === null ? "no answer" : want ? "sure" : "not sure"}`, () => {
      expect(sureOf(text)).toBe(want)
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
  const empty: Draft = { cash: null, mustSpend: null, incoming: null, incomingDaysAway: null, sure: null, daysToDue: null }
  it("cash, essentials, money coming, when it comes, whether it's sure, then the due date when the officer didn't enter one", () => {
    expect(sarathiNext(empty)).toBe("cash")
    expect(sarathiNext({ ...empty, cash: 2000 })).toBe("must")
    expect(sarathiNext({ ...empty, cash: 2000, mustSpend: 500 })).toBe("incoming")
    expect(sarathiNext({ ...empty, cash: 2000, mustSpend: 500, incoming: 3000 })).toBe("inDays")
    expect(sarathiNext({ ...empty, cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 6 })).toBe("sure")
    expect(sarathiNext({ ...empty, cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 6, sure: false })).toBe("due")
    expect(sarathiNext({ cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 6, sure: true, daysToDue: 3 })).toBe(null)
  })
  it("nothing coming: no 'when', and nothing to be sure of", () => {
    const d: Draft = { cash: 2000, mustSpend: 500, incoming: 0, incomingDaysAway: null, sure: null, daysToDue: 3 }
    expect(sarathiNext(d)).toBe(null)
    expect(snapOf(d)).toEqual({ cash: 2000, mustSpend: 500, incoming: 0, incomingDaysAway: 0, sure: false, daysToDue: 3 })
    expect(snapOf({ ...d, daysToDue: null })).toBe(null)
  })
})

describe("what she tripped on comes back in Sarathi's reminders", () => {
  it("a fact she got wrong at least once, or needed the officer for, is weak; one she got right, or was never asked, is not", () => {
    // the facts as the session holds them (needs.ts reads them for Sarathi and for her reminders)
    const tries = (...oks: boolean[]) => oks.map((ok) => ({ q: "q", heard: "", value: null, ok, via: "picture" as const, at: 0, ms: 0 }))
    const r = (fact: FactRecord["fact"], o: Partial<FactRecord>): FactRecord => ({ fact, status: "passed", tries: 1, attempts: tries(true), ...o })
    const w = againOf(
      needsOf({
        lateFee: r("lateFee", { attempts: tries(false, false, true) }),
        monthly: r("monthly", {}),
        total: r("total", { status: "help" }),
        inHand: r("inHand", {}),
        earlyPayoff: r("earlyPayoff", { attempts: tries(false, true) }),
      }),
    )
    expect(w).toEqual(["total", "lateFee", "earlyPayoff"])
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

  it("red: what the other lender would take, next to her late fee; only arithmetic, no advice, and said as hers", () => {
    expect(otherLine(250, 600, "hi")).toContain(rupees(600))
    expect(otherLine(250, 600, "hi")).toContain(rupees(250))
    expect(otherLine(250, 600, "hi")).toContain("आपने")
    expect(otherLine(250, 600, "en")).toMatch(/costs more/)
    expect(otherLine(250, 600, "en")).toMatch(/^You said/)
    expect(otherLine(250, 200, "en")).not.toMatch(/costs more/)
    // a cheaper loan elsewhere is never a reason to take it: the line only drops "the loan costs more",
    // and ends with the same "talk to the officer first"
    for (const l of LANGS) {
      const cheap = otherLine(250, 200, l)
      const dear = otherLine(250, 600, l).replace(rupees(600), rupees(200))
      expect(dear.length, l).toBeGreaterThan(cheap.length)
      expect(dear.endsWith(cheap.slice(-15)), l).toBe(true)
    }
    for (const l of LANGS) expect(SCENARIO_LINES[l].sarathi.ask.cash.length).toBeGreaterThan(5)
  })

  const AMBER = { cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 6, daysToDue: 3 }
  it("amber doesn't just say wait: it says the grace days are on her loan paper, and what to do if the money doesn't come", () => {
    expect(sarathiLine(amber, t, "hi")).not.toMatch(/^रुकिए/)
    expect(sarathiLine(amber, t, "hi")).toContain("काग़ज़")
    expect(sarathiLine(amber, t, "en")).not.toMatch(/^Wait/)
    expect(sarathiLine(amber, t, "en")).toContain("loan paper")
    expect(sarathiLine(amber, t, "en")).toContain("officer")
  })

  for (const l of LANGS)
    it(`${l}: what it can't confirm, it says: money she isn't sure of, grace days not on her paper, a number that can't be right`, () => {
      const plain = sarathiLine(red, t, l)
      const notSure = sarathiLine(decide(t, snap({ ...AMBER, sure: false })), t, l)
      expect(notSure).toContain(rupees(3000))
      expect(notSure).not.toBe(plain)
      const noGraceLine = sarathiLine(decide(noGrace, snap({ ...AMBER, incomingDaysAway: 4 })), noGrace, l)
      expect(noGraceLine).toContain(rupees(250))
      expect(noGraceLine).not.toBe(sarathiLine(decide(stated0, snap({ ...AMBER, incomingDaysAway: 4 })), stated0, l))
      expect(sarathiLine(decide(t, snap({ cash: -1 })), t, l)).toBe(SCENARIO_LINES[l].sarathi.cantTell.input)
      expect(sarathiLine(decide({ ...t, emi: 0 }, snap({ cash: 1 })), t, l)).toBe(SCENARIO_LINES[l].sarathi.cantTell.emi)
      expect(sarathiLine(decide({ ...t, lateFee: 0 }, snap({ cash: 1 })), { ...t, lateFee: 0 }, l)).not.toContain(rupees(0))
      for (const line of [notSure, noGraceLine]) expect(line.length).toBeLessThan(300)
    })
})
