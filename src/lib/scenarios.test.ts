import { describe, expect, it } from "vitest"
import { DEMO_LOAN, terms, type Loan } from "./kfs"
import { ARCHETYPES, emptyProfile, type Archetype, type Profile } from "./profile"
import { decide } from "./sarathi"
import {
  ACTION_FOR,
  ACTIONS,
  SCENARIO_FACTS,
  SHOCKS,
  choiceOf,
  factWeights,
  hasScenarios,
  makeScenario,
  pickFact,
  scenarioQuestion,
  type Action,
  type Scenario,
  type ScenarioFact,
  sealUsesHeadline,
  situationOf,
  SITUATIONAL,
} from "./scenarios"
import { NATIVE_REVIEW_SCENARIOS, SCENARIO_LANGS, SCENARIO_LINES, numberHelp, numberWhy, storyOf } from "./scenario-lines"
import { gradeQuestion } from "./grade"
import { PACKS } from "./i18n"

const seeded = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 2 ** 32
}

const withGrace = terms({ ...DEMO_LOAN, graceDays: 7 })
const noGrace = terms(DEMO_LOAN)
const loans: Loan[] = [DEMO_LOAN, { ...DEMO_LOAN, graceDays: 7 }, { ...DEMO_LOAN, emi: 1250, lateFee: 100, graceDays: 3 }, { ...DEMO_LOAN, emi: 9800, months: 24, amount: 200000, processingFee: 2000, lateFee: 500, graceDays: 10 }, { ...DEMO_LOAN, foreclosure: { pct: 0, withinMonths: 0 } }]
const profileOf = (archetype: Archetype, over: Partial<Profile> = {}): Profile => ({ ...emptyProfile(), archetype, ...over })

/** Many scenarios across loans, kinds of work, facts and seeds. */
function* many(n = 40) {
  for (const loan of loans)
    for (const a of ARCHETYPES)
      for (const fact of SCENARIO_FACTS)
        for (let i = 0; i < n / 10; i++) {
          const t = terms(loan)
          yield { t, sc: makeScenario(t, profileOf(a), seeded(i * 977 + a.length * 31 + fact.length), { id: `s${i}`, fact }) }
        }
}

describe("a scenario's right answer comes from the same rule as Sarathi", () => {
  it("its light is decide()'s, its right option is that light's action, and the three options are pay, wait and call", () => {
    let count = 0
    for (const { t, sc } of many()) {
      count++
      expect(sc.light).toBe(decide(t, sc.snap).light)
      expect(sc.options[sc.answer]).toBe(ACTION_FOR[sc.light])
      expect([...sc.options].sort()).toEqual([...ACTIONS].sort())
    }
    expect(count).toBeGreaterThan(600)
  })

  it("only one tile is ever right: green means she can pay now, not 'short today, enough by the due date'", () => {
    // "pay now" and "pay when the money comes" would both be true if the money arrived before the due date
    let greens = 0
    for (const { t, sc } of many()) {
      if (sc.light !== "green") continue
      greens++
      expect(sc.snap.cash - sc.snap.mustSpend, JSON.stringify(sc.snap)).toBeGreaterThanOrEqual(t.emi)
    }
    expect(greens).toBeGreaterThan(50)
  })

  it("with no grace days on the loan, waiting is never the right answer", () => {
    for (const { t, sc } of many()) if (t.grace === 0) expect(sc.light).not.toBe("amber")
  })

  it("every light shows up, so the right option isn't always the same one", () => {
    const lights = new Set<string>()
    const positions = new Set<number>()
    for (const { t, sc } of many()) {
      if (t.grace > 0) lights.add(sc.light)
      positions.add(sc.answer)
    }
    expect([...lights].sort()).toEqual(["amber", "green", "red"])
    expect([...positions].sort()).toEqual([0, 1, 2])
  })

  it("amounts are round hundreds she can picture, and essentials never exceed what's in her hand", () => {
    for (const { sc } of many()) {
      const s = sc.snap
      for (const v of [s.cash, s.mustSpend, s.incoming]) expect(v % 100, JSON.stringify(s)).toBe(0)
      expect(s.cash).toBeGreaterThan(0)
      expect(s.mustSpend).toBeLessThanOrEqual(s.cash)
      expect(s.daysToDue).toBeGreaterThanOrEqual(1)
      expect(s.daysToDue).toBeLessThanOrEqual(5)
      if (s.incoming > 0) expect(s.incomingDaysAway).toBeGreaterThanOrEqual(1)
    }
  })

  it("each kind of work gets its own troubles: a sick buffalo for dairy, a failed monsoon for farming", () => {
    expect(SHOCKS.dairy).toContain("animalSick")
    expect(SHOCKS.farming).toContain("monsoon")
    for (const { sc } of many()) expect(SHOCKS[sc.archetype]).toContain(sc.shock)
  })

  it("no profile means the general troubles: illness, school fees", () => {
    const sc = makeScenario(withGrace, null, seeded(3), { id: "s1", fact: "lateFee" })
    expect(sc.archetype).toBe("other")
    expect(SHOCKS.other).toContain(sc.shock)
  })
})

describe("re-randomized every session and after every miss", () => {
  const key = (sc: Scenario) => JSON.stringify([sc.shock, sc.snap, sc.options, sc.late, sc.month])

  it("different sessions get different situations", () => {
    const seen = new Set<string>()
    for (let i = 0; i < 20; i++) seen.add(key(makeScenario(withGrace, profileOf("dairy"), seeded(i + 1), { id: "s1", fact: "lateFee" })))
    expect(seen.size).toBeGreaterThan(15)
  })

  it("after a miss, the next one is a different trouble and a different light, when there is another", () => {
    for (let i = 0; i < 50; i++) {
      const rnd = seeded(i + 100)
      const first = makeScenario(withGrace, profileOf("vendor"), rnd, { id: "s1", fact: "total" })
      const next = makeScenario(withGrace, profileOf("vendor"), rnd, { id: "s2", fact: "total", shocks: [first.shock], light: first.light })
      expect(next.shock).not.toBe(first.shock)
      expect(next.light).not.toBe(first.light)
    }
  })
})

describe("weighted by her life", () => {
  it("a seasonal earner is tested most on the late fee and grace; a salaried one on the total cost", () => {
    const seasonal = factWeights(profileOf("farming", { rhythm: "seasonal" }))
    const salaried = factWeights(profileOf("salaried", { rhythm: "monthly" }))
    const top = (w: Record<ScenarioFact, number>) => (Object.entries(w) as Array<[ScenarioFact, number]>).sort((a, b) => b[1] - a[1])[0][0]
    expect(top(seasonal)).toBe("lateFee")
    expect(top(salaried)).toBe("total")
    // the rhythm she gave wins over the kind of work: a farmer on a monthly wage is weighted like a salaried one
    expect(top(factWeights(profileOf("farming", { rhythm: "monthly" })))).toBe("total")
  })

  it("draws follow the weights, and a fact already passed isn't drawn again while others are left", () => {
    const count = (p: Profile) => {
      const n: Record<string, number> = {}
      const rnd = seeded(9)
      for (let i = 0; i < 3000; i++) {
        const f = pickFact(p, rnd, [])
        n[f] = (n[f] ?? 0) + 1
      }
      return n
    }
    const seasonal = count(profileOf("farming", { rhythm: "seasonal" }))
    expect(seasonal.lateFee).toBeGreaterThan(seasonal.total * 2)
    const salaried = count(profileOf("salaried", { rhythm: "monthly" }))
    expect(salaried.total).toBeGreaterThan(salaried.lateFee * 2)
    for (let i = 0; i < 50; i++) expect(pickFact(profileOf("farming"), seeded(i), ["lateFee", "monthly", "earlyPayoff"])).toBe("total")
  })
})

describe("the number she must get right", () => {
  const q = (fact: ScenarioFact, t = withGrace, seed = 1) => {
    const sc = makeScenario(t, profileOf("dairy"), seeded(seed), { id: "s1", fact })
    return { sc, q: scenarioQuestion(sc, t, seeded(seed), "s1-n") }
  }

  it("late by days inside the grace: nothing extra; after it: the KFS late fee", () => {
    const sides = new Set<number>()
    for (let i = 1; i < 60; i++) {
      const { sc, q: qq } = q("lateFee", withGrace, i)
      expect(qq.expected).toBe(sc.late! > 7 ? 250 : 0)
      sides.add(qq.expected as number)
    }
    expect([...sides].sort()).toEqual([0, 250])
    for (let i = 1; i < 20; i++) expect(q("lateFee", noGrace, i).q.expected).toBe(250)
  })

  it("paying it all off early: the charge on every ₹100 inside the window, nothing after it", () => {
    for (let i = 1; i < 60; i++) {
      const { sc, q: qq } = q("earlyPayoff", withGrace, i)
      expect(qq.expected).toBe(sc.month! < 6 ? 2 : 0)
    }
    const free = terms({ ...DEMO_LOAN, foreclosure: { pct: 0, withinMonths: 0 } })
    for (let i = 1; i < 20; i++) expect(q("earlyPayoff", free, i).q.expected).toBe(0)
  })

  it("'not sure' on a number: the rule again, both sides of it, so she still works out this one herself", () => {
    for (const lang of SCENARIO_LANGS) {
      const L = SCENARIO_LINES[lang]
      const late = q("lateFee", withGrace).sc
      const help = numberHelp(late, q("lateFee", withGrace).q, withGrace, lang)
      expect(help).toContain(L.graceCard(7))
      expect(help).toContain(L.late.after("₹250", 7))
      const early = q("earlyPayoff", withGrace)
      expect(numberHelp(early.sc, early.q, withGrace, lang)).toBe(L.payoff.charged(6, "₹100", "₹2"))
      expect(numberHelp(q("lateFee", noGrace).sc, q("lateFee", noGrace).q, noGrace, lang)).toBe(L.late.after("₹250", 0))
    }
  })

  it("'nothing extra' and the charge are exact or wrong: ₹0 is never close to ₹2, or to a small fee", () => {
    const early = q("earlyPayoff", withGrace, 3).q
    expect(gradeQuestion({ ...early, expected: 2 }, 0, withGrace)).toBe("incorrect")
    expect(gradeQuestion({ ...early, expected: 0 }, 2, withGrace)).toBe("incorrect")
    expect(gradeQuestion({ ...early, expected: 2 }, 2, withGrace)).toBe("exact")
    const small = terms({ ...DEMO_LOAN, lateFee: 10, graceDays: 3 })
    const late = q("lateFee", small, 2).q
    expect(gradeQuestion({ ...late, expected: 10 }, 0, small)).toBe("incorrect")
    expect(gradeQuestion({ ...late, expected: 0 }, 10, small)).toBe("incorrect")
    expect(gradeQuestion({ ...late, expected: 0 }, 0, small)).toBe("exact")
  })

  it("the instalment and the total are her loan's own", () => {
    expect(q("monthly").q.expected).toBe(2860)
    expect(q("total").q.expected).toBe(34320)
  })

  it("three different pictures, the right one among them, never a number from the question", () => {
    for (const fact of SCENARIO_FACTS)
      for (let i = 1; i < 30; i++) {
        const { q: qq } = q(fact, withGrace, i)
        expect(qq.kind).toBe("number")
        expect(new Set(qq.choices).size).toBe(3)
        expect(qq.choices).toContain(qq.expected)
        if (qq.expected !== 0) expect(qq.exclude).not.toContain(qq.expected)
      }
  })
})

describe("hearing her choice", () => {
  const opts: [Action, Action, Action] = ["call", "pay", "wait"]

  it("first, second, third in every language", () => {
    const cases: Array<[string, Parameters<typeof choiceOf>[1], number]> = [
      ["पहला", "hi", 0],
      ["दूसरा वाला", "hi", 1],
      ["तीसरा", "hi", 2],
      ["teesra", "hi", 2],
      ["पहिला", "mr", 0],
      ["दुसरा", "mr", 1],
      ["तिसरा पर्याय", "mr", 2],
      ["முதலாவது", "ta", 0],
      ["இரண்டாவது", "ta", 1],
      ["மூன்றாவது", "ta", 2],
      ["ಮೊದಲನೆಯದು", "kn", 0],
      ["ಎರಡನೆಯದು", "kn", 1],
      ["ಮೂರನೆಯದು", "kn", 2],
      ["the first one", "en", 0],
      ["second", "en", 1],
      ["option three", "en", 2],
    ]
    for (const [text, lang, want] of cases) expect(choiceOf(text, lang, opts), `${lang}: ${text}`).toBe(want)
  })

  it("a number said on its own is the option's number", () => {
    expect(choiceOf("दो", "hi", opts)).toBe(1)
    expect(choiceOf("नंबर तीन", "hi", opts)).toBe(2)
    expect(choiceOf("ரெண்டு", "ta", opts)).toBe(1)
    expect(choiceOf("ಮೂರು", "kn", opts)).toBe(2)
    expect(choiceOf("two", "en", opts)).toBe(1)
  })

  it("what she'd do, said in her words, picks that option wherever it is", () => {
    const cases: Array<[string, Parameters<typeof choiceOf>[1], Action]> = [
      ["अफ़सर को बताऊँगी", "hi", "call"],
      ["दवाई दूँगी, किश्त बाद में", "hi", "wait"],
      ["पहले दवाई, फिर पैसा आने पर किश्त", "hi", "wait"],
      ["किश्त दे दूँगी", "hi", "pay"],
      ["अधिकाऱ्यांना सांगेन", "mr", "call"],
      ["पैसे आल्यावर हप्ता भरेन", "mr", "wait"],
      ["அதிகாரியிடம் சொல்வேன்", "ta", "call"],
      ["பணம் வந்ததும் கட்டுவேன்", "ta", "wait"],
      ["ಅಧಿಕಾರಿಗೆ ಹೇಳುತ್ತೇನೆ", "kn", "call"],
      ["ಹಣ ಬಂದ ಮೇಲೆ ಕಟ್ಟುತ್ತೇನೆ", "kn", "wait"],
      ["I'll tell the officer", "en", "call"],
      ["wait until the money comes", "en", "wait"],
      ["pay it now", "en", "pay"],
    ]
    for (const [text, lang, act] of cases) expect(choiceOf(text, lang, opts), `${lang}: ${text}`).toBe(opts.indexOf(act))
  })

  it("'दो' inside 'give the medicine' is not option two, and 'पहले' (first, before) is not option one", () => {
    expect(choiceOf("दवाई दो", "hi", opts)).toBeNull()
    expect(choiceOf("पहले दवाई", "hi", opts)).toBeNull()
  })

  it("an option's number and different words: not guessed, she is asked again", () => {
    expect(choiceOf("पहला, किश्त दे दूँगी", "hi", opts)).toBeNull()
    expect(choiceOf("दूसरा, किश्त दे दूँगी", "hi", opts)).toBe(1)
    expect(choiceOf("अभी कुछ नहीं पता", "hi", opts)).toBeNull()
  })
})

describe("lines in five languages", () => {
  it("every scenario language has every line, and Marathi, Tamil and Kannada are flagged for native review", () => {
    expect(SCENARIO_LANGS).toEqual(["hi", "mr", "ta", "kn", "en"])
    expect(NATIVE_REVIEW_SCENARIOS).toEqual(["mr", "ta", "kn"])
    for (const l of SCENARIO_LANGS) expect(hasScenarios(l)).toBe(true)
    for (const l of ["bn", "te", "gu", "pa", "ml", "or"] as const) expect(hasScenarios(l)).toBe(false)
  })

  it("after the situations, her sealed screen doesn't claim she said all five: it says what she did", () => {
    for (const l of SCENARIO_LANGS) {
      const sub = SCENARIO_LINES[l].ui.sealedSub
      expect(typeof sub, l).toBe("string")
      expect(sub.length, l).toBeGreaterThan(10)
      expect(sub, l).not.toBe(PACKS[l].ui.understoodSub)
    }
  })

  it("a story says her money in rupees, the three options in order, and never a percentage", () => {
    for (const l of SCENARIO_LANGS)
      for (const { t, sc } of many(10)) {
        const text = storyOf(sc, t, l)
        expect(text).toContain(`₹${sc.snap.cash.toLocaleString("en-IN")}`)
        expect(text).not.toMatch(/%|APR/)
        const L = SCENARIO_LINES[l]
        const at = sc.options.map((o) => text.indexOf(L.action[o]))
        expect(at.every((i) => i > 0), `${l}: ${text}`).toBe(true)
        expect([...at].sort((a, b) => a - b)).toEqual(at)
      }
  })

  it("the explanation after a miss names the right amount", () => {
    for (const l of SCENARIO_LANGS)
      for (const fact of SCENARIO_FACTS) {
        const sc = makeScenario(withGrace, profileOf("dairy"), seeded(5), { id: "s1", fact })
        const qq = scenarioQuestion(sc, withGrace, seeded(5), "s1-n")
        const why = numberWhy(sc, qq, withGrace, l)
        if (fact === "monthly") expect(why).toContain("₹2,860")
        if (fact === "total") expect(why).toContain("₹34,320")
        if (fact === "lateFee" && qq.expected === 250) expect(why).toContain("₹250")
      }
  })
})

describe("showing what she did, after the situations", () => {
  const at = (q: string, value: number | boolean | null, grade: "exact" | "approx" = "exact") => ({ q, heard: String(value), value, ok: true, via: "picture" as const, at: 0, ms: 1000, grade })

  it("her seal shows the loan's own figure after situations: a situation's ₹0 is not her loan's charge", () => {
    expect(sealUsesHeadline("earlyPayoff", at("sc-2:earlyPayoff", 0), "scenario")).toBe(true)
    expect(sealUsesHeadline("lateFee", at("sc-3:lateFee", 0), "scenario")).toBe(true)
    expect(sealUsesHeadline("monthly", at("sc-1:monthly", 2860), "scenario")).toBe(true)
    // the five questions: her own figure when it is exact, the loan's when it was close, or a yes/no, or nothing
    expect(sealUsesHeadline("monthly", at("monthly-2", 2860), "recall")).toBe(false)
    expect(sealUsesHeadline("monthly", at("monthly-2", 2900, "approx"), "recall")).toBe(true)
    expect(sealUsesHeadline("total", at("total-3", false), "recall")).toBe(true)
    expect(sealUsesHeadline("inHand", undefined, "recall")).toBe(true)
  })

  it("only the late fee and early payoff answers depend on the situation; the instalment and total are always the loan's", () => {
    const seen: Record<string, Set<number>> = {}
    for (const { t, sc } of many()) {
      const q = scenarioQuestion(sc, t, seeded(5), "q")
      ;(seen[sc.fact] ||= new Set()).add(q.expected as number)
      if (sc.fact === "monthly") expect(q.expected).toBe(t.emi)
      if (sc.fact === "total") expect(q.expected).toBe(t.total)
    }
    // ₹0 inside the grace days or after the window, the charge otherwise
    expect(seen.lateFee.has(0) && [...seen.lateFee].some((v) => v > 0)).toBe(true)
    expect(seen.earlyPayoff.has(0) && [...seen.earlyPayoff].some((v) => v > 0)).toBe(true)
    expect([...SITUATIONAL].sort()).toEqual(["earlyPayoff", "lateFee"])
  })

  it("an answer names its situation: the choice, or the number with its days late or its month", () => {
    const t = withGrace
    const list = [
      makeScenario(t, profileOf("dairy"), seeded(1), { id: "sc-1", fact: "monthly" }),
      makeScenario(t, profileOf("dairy"), seeded(2), { id: "sc-2", fact: "lateFee" }),
      makeScenario(t, profileOf("dairy"), seeded(3), { id: "sc-12", fact: "earlyPayoff" }),
    ]
    expect(situationOf(at("sc-2:choice", null), list)).toEqual({ sc: list[1], choice: true })
    expect(situationOf(at("sc-2:lateFee", 250), list)).toEqual({ sc: list[1], choice: false })
    expect(situationOf(at("sc-12:earlyPayoff", 0), list)?.sc.month).toBe(list[2].month)
    // sc-1 is not sc-12, and the five questions' answers belong to no situation
    expect(situationOf(at("sc-1:monthly", 2860), list)?.sc).toBe(list[0])
    expect(situationOf(at("lateFee-3", 250), list)).toBeNull()
    expect(situationOf(at("sc-9:choice", null), list)).toBeNull()
  })
})

// ---------------- the library: troubles, declarations, provenance, stale terms ----------------

import { isStale, sourceKey, TEMPLATE_VERSION } from "./scenarios"
import { REVIEW_STATUS } from "./scenario-lines"
import { requiredFacts, testedBy } from "./coverage"

describe("a library of troubles from six kinds of work", () => {
  it("has the troubles her work meets: sick cattle, a market crash, late orders, fewer workdays, a failed monsoon, a wedding, a low month, another instalment", () => {
    expect(SHOCKS.dairy).toEqual(expect.arrayContaining(["animalSick", "otherKisht"]))
    expect(SHOCKS.vendor).toContain("marketDown")
    expect(SHOCKS.tailoring).toEqual(expect.arrayContaining(["ordersLate", "wedding"]))
    expect(SHOCKS.dailyWage).toContain("fewerDays")
    expect(SHOCKS.farming).toEqual(expect.arrayContaining(["monsoon", "lowSeason"]))
    for (const a of ["dairy", "vendor", "tailoring", "dailyWage", "farming", "kirana"] as Archetype[]) expect(SHOCKS[a].length, a).toBeGreaterThanOrEqual(4)
  })

  it("every trouble has a line in all five languages, and a wedding or another instalment is never put before the kisht as an essential", () => {
    const all = [...new Set(Object.values(SHOCKS).flat())]
    for (const l of SCENARIO_LANGS) for (const s of all) expect(SCENARIO_LINES[l].shock[s]("₹1,000").length, `${l} ${s}`).toBeGreaterThan(5)
    for (let i = 0; i < 40; i++)
      for (const a of ["tailoring", "kirana", "dairy", "salaried"] as Archetype[]) {
        const sc = makeScenario(withGrace, profileOf(a), seeded(i + 7), { id: "s", fact: "lateFee" })
        if (sc.shock === "wedding" || sc.shock === "otherKisht") expect(sc.snap.mustSpend, `${a} ${sc.shock}`).toBe(0)
      }
  })
})

describe("every situation says what it is", () => {
  it("the facts it tests, those required for her, the right choice, the right number and the rule behind it", () => {
    const sc = makeScenario(withGrace, profileOf("dairy"), seeded(5), { id: "s1", fact: "lateFee", want: "red", late: "after", required: requiredFacts(withGrace, profileOf("dairy")) })
    expect(sc.light).toBe("red")
    expect(sc.tests).toEqual(testedBy("red", "lateFee", sc.late, withGrace))
    expect(sc.tests).toEqual({ choice: ["contact"], number: ["lateFee"] })
    expect(sc.highRisk).toEqual(["contact", "lateFee"])
    expect(sc.expect).toEqual({ choice: "call", number: 250, rule: "afterGrace" })
    expect(sc.late! > withGrace.grace).toBe(true)
    expect(sc.answers).toEqual({ choice: ["ordinal", "words", "tap"], number: ["spoken", "typed", "tap"], tolerance: "exact" })
  })

  it("inside the grace days: ₹0, by the grace rule; the instalment and total: the loan's own, a close answer accepted", () => {
    const g = makeScenario(withGrace, profileOf("dairy"), seeded(9), { id: "s1", fact: "lateFee", want: "amber", late: "inside" })
    expect(g.expect).toEqual({ choice: "wait", number: 0, rule: "inGrace" })
    expect(g.late! <= withGrace.grace).toBe(true)
    const m = makeScenario(withGrace, profileOf("dairy"), seeded(9), { id: "s2", fact: "monthly", want: "green" })
    expect(m.expect).toEqual({ choice: "pay", number: 2860, rule: "instalment" })
    expect(m.answers.tolerance).toBe("close")
  })

  it("what it asks is what it grades: the question's expected number is the declared one", () => {
    for (const { t, sc } of many()) expect(scenarioQuestion(sc, t, seeded(1), "q").expected).toBe(sc.expect.number)
  })

  it("names the loan values it was built from, and the template and version", () => {
    const sc = makeScenario(withGrace, profileOf("vendor"), seeded(2), { id: "s1", fact: "total" })
    expect(sc.source.fields).toEqual({ emi: 2860, grace: 7, lateFee: 250, total: withGrace.total })
    expect(sc.source.key).toBe(sourceKey(withGrace, "total"))
    expect(sc.template).toEqual({ id: `vendor.${sc.shock}`, version: TEMPLATE_VERSION })
  })

  it("tracks the review of its lines in each language: Hindi and English written by the team, the other three machine-drafted", () => {
    expect(REVIEW_STATUS).toEqual({ hi: "team", en: "team", mr: "drafted", ta: "drafted", kn: "drafted" })
    expect(NATIVE_REVIEW_SCENARIOS).toEqual((Object.keys(REVIEW_STATUS) as Array<keyof typeof REVIEW_STATUS>).filter((l) => REVIEW_STATUS[l] === "drafted"))
  })
})

describe("stale terms", () => {
  it("a situation built on one loan is stale once a value it used changes, and only then", () => {
    const sc = makeScenario(withGrace, profileOf("dairy"), seeded(4), { id: "s1", fact: "lateFee" })
    expect(isStale(sc, withGrace)).toBe(false)
    expect(isStale(sc, terms({ ...DEMO_LOAN, graceDays: 7, lateFee: 300 }))).toBe(true)
    expect(isStale(sc, terms({ ...DEMO_LOAN, graceDays: 3 }))).toBe(true)
    expect(isStale(sc, terms({ ...DEMO_LOAN, graceDays: 7, emi: 2900 }))).toBe(true)
    // the processing fee isn't in a late-fee situation
    expect(isStale(sc, terms({ ...DEMO_LOAN, graceDays: 7, processingFee: 900 }))).toBe(false)
  })
})
