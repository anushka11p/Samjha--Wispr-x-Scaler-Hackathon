/*
  What she'd like explained again (needs.ts): one of three words per fact, from what the check saw,
  never a score. Built by hand here, and from a whole session driven through the machine.
*/
import { describe, expect, it } from "vitest"
import { drive, fresh, makeEnv } from "@/app/harness"
import type { Effect, Env, Event, FlowState } from "@/app/machine"
import { DEMO_LOAN, FACTS, type FactId } from "./kfs"
import type { Profile } from "./profile"
import type { Attempt, FactRecord } from "./record"
import { againOf, cleanNeeds, NEED_WORDS, needsOf, nextNeed, type Needs } from "./needs"
import { factTitles, hasNeeds, hearLine, NATIVE_REVIEW_NEEDS, NEEDS_LINES } from "./needs-lines"

const attempt = (ok: boolean): Attempt => ({ q: "q", heard: "x", value: null, ok, grade: ok ? "exact" : "incorrect", via: "picture", at: 0, ms: 0 })
const rec = (fact: FactId, o: Partial<FactRecord> = {}): FactRecord => ({ fact, status: "pending", tries: 0, attempts: [], ...o })
const factsWith = (o: Partial<Record<FactId, Partial<FactRecord>>>) => Object.fromEntries(FACTS.map((f) => [f, rec(f, o[f])])) as Record<FactId, FactRecord>

describe("needsOf: shown, explain again, or not asked yet", () => {
  it("shown the first time: shown; never asked: not yet", () => {
    const n = needsOf(factsWith({ monthly: { status: "passed", tries: 1, attempts: [attempt(true)] } }))
    expect(n).toEqual({ inHand: "notYet", monthly: "shown", total: "notYet", lateFee: "notYet", earlyPayoff: "notYet" })
  })

  it("a miss, even one she put right later, is explained again", () => {
    const n = needsOf(factsWith({ lateFee: { status: "passed", tries: 2, attempts: [attempt(false), attempt(true)] } }))
    expect(n.lateFee).toBe("again")
  })

  it("the officer explained it, she asked for the officer, or she wasn't sure: explained again", () => {
    expect(needsOf(factsWith({ total: { status: "passed", helped: true, attempts: [attempt(true)] } })).total).toBe("again")
    expect(needsOf(factsWith({ total: { status: "help", askedOfficer: true } })).total).toBe("again")
    expect(needsOf(factsWith({ total: { status: "passed", unsure: 1, attempts: [attempt(true)] } })).total).toBe("again")
  })

  it("speech that couldn't be made out is not her understanding: no need from it", () => {
    expect(needsOf(factsWith({ monthly: { status: "passed", unclear: 3, attempts: [attempt(true)] } })).monthly).toBe("shown")
  })

  it("what she asked about after the seal, she wants explained again", () => {
    const n = needsOf(factsWith({ lateFee: { status: "passed", attempts: [attempt(true)] } }), ["missPayment", "repayEarly", "complaint"])
    expect(n.lateFee).toBe("again")
    expect(n.earlyPayoff).toBe("again")
    expect(n.total).toBe("notYet")
  })

  it("is only ever one of three words for each of the five facts: no number, no score", () => {
    const n = needsOf(factsWith({ lateFee: { attempts: [attempt(false), attempt(false), attempt(false)], status: "help" } }))
    expect(Object.keys(n).sort()).toEqual([...FACTS].sort())
    for (const v of Object.values(n)) expect(NEED_WORDS).toContain(v)
  })
})

describe("what a reminder explains again, and her changes", () => {
  it("againOf lists the facts to explain again, in the cards' order", () => {
    const n: Needs = { inHand: "shown", monthly: "again", total: "notYet", lateFee: "again", earlyPayoff: "shown" }
    expect(againOf(n)).toEqual(["monthly", "lateFee"])
    expect(againOf({})).toEqual([])
  })

  it("a tap turns 'explain again' into 'I understand it', and the others into 'explain again'", () => {
    expect(nextNeed("again")).toBe("shown")
    expect(nextNeed("shown")).toBe("again")
    expect(nextNeed("notYet")).toBe("again")
  })

  it("cleanNeeds keeps only the five facts with one of the three words, or refuses the lot", () => {
    const ok = { inHand: "shown", monthly: "again", total: "notYet", lateFee: "again", earlyPayoff: "shown" }
    expect(cleanNeeds(ok)).toEqual(ok)
    expect(cleanNeeds({ ...ok, name: "Mohana" })).toBeNull()
    expect(cleanNeeds({ ...ok, lateFee: 3 })).toBeNull()
    expect(cleanNeeds({ ...ok, lateFee: "risky" })).toBeNull()
    expect(cleanNeeds({ monthly: "again" })).toBeNull()
    expect(cleanNeeds(null)).toBeNull()
    expect(cleanNeeds([])).toBeNull()
  })
})

describe("from a whole session through the machine", () => {
  // with her profile, the check is situations (a choice, then a number); without, the five pictures
  const mohana: Profile = { v: 1, archetype: "dairy", rhythm: "daily", good: 15000, bad: 9000, other: { kinds: ["chit"], monthly: 1000 }, lowMonths: [4, 5, 6] }
  function sealed(wrongFirst: boolean) {
    const env: Env = makeEnv({ canListen: true })
    const log: Effect[] = []
    let s: FlowState = fresh(env)
    const go = (ev: Event) => (s = drive(s, ev, env, log))
    go({ type: "setLoan", loan: { ...DEMO_LOAN, graceDays: 5 } })
    go({ type: "setLang", lang: "hi" })
    go({ type: "begin", profile: mohana })
    go({ type: "officerStepsAway" })
    go({ type: "borrowerStart" })
    go({ type: "consent", yes: true })
    // someone is with her: she answers by tapping, so the session runs to its seal without speech
    if (s.phase === "alone") go({ type: "alone", yes: false })
    if (s.phase === "profile") go({ type: "profileSkip" })
    let wrong = wrongFirst
    for (let n = 0; n < 40 && s.phase !== "sealed" && s.phase !== "handback"; n++) {
      if (s.phase === "explain") go({ type: "nextCard" })
      else if (s.phase === "choose") {
        const sc = s.scen.list[s.scen.list.length - 1]
        go({ type: "choose", option: wrong ? (sc.answer + 1) % 3 : sc.answer })
        wrong = false
      } else if (s.phase === "pictures") go({ type: "picture", choice: s.q!.expected })
      else break
    }
    return s
  }

  it("all right first time: what the check asked is shown, the rest not asked yet", () => {
    const s = sealed(false)
    expect(s.phase).toBe("sealed")
    expect(s.mode).toBe("scenario")
    const n = needsOf(s.facts, s.asked)
    expect(Object.values(n)).not.toContain("again")
    expect(Object.values(n)).toContain("shown")
  })

  it("one wrong choice on the way: that card is explained again, though she sealed", () => {
    const s = sealed(true)
    expect(s.phase).toBe("sealed")
    const missed = FACTS.filter((f) => s.facts[f].attempts.some((a) => !a.ok))
    expect(missed.length).toBe(1)
    expect(againOf(needsOf(s.facts, s.asked))).toEqual(missed)
  })

  it("asking Sakhi about paying late after the seal marks the late fee", () => {
    const env: Env = makeEnv({ canListen: true })
    let s = sealed(false)
    expect(s.phase).toBe("sealed")
    expect(needsOf(s.facts, s.asked).lateFee).not.toBe("again")
    s = drive(s, { type: "askSamjha", q: "missPayment" }, env)
    expect(needsOf(s.facts, s.asked).lateFee).toBe("again")
  })
})

describe("what she sees and hears about it, in five languages", () => {
  const FIVE = ["hi", "en", "mr", "ta", "kn"] as const
  const n: Needs = { inHand: "shown", monthly: "shown", total: "notYet", lateFee: "again", earlyPayoff: "notYet" }

  it("every line, and a word for each of the three, in each language", () => {
    for (const lang of FIVE) {
      const L = NEEDS_LINES[lang]!
      for (const [k, v] of Object.entries(L)) if (typeof v === "string") expect(v.trim(), `${lang}.${k}`).not.toBe("")
      expect(new Set(Object.values(L.word)).size).toBe(3)
    }
    expect(hasNeeds("bn")).toBe(false)
  })

  it("'hear it' names each fact as its card does, with its word, and no number", () => {
    for (const lang of FIVE) {
      const line = hearLine(lang, n)
      const titles = factTitles(lang)
      for (const f of FACTS) expect(line).toContain(`${titles[f]}: ${NEEDS_LINES[lang]!.word[n[f]]}`)
      expect(line).not.toMatch(/\d/)
    }
  })

  it("says it is kept apart from the lender, and that she can change or delete it", () => {
    expect(NEEDS_LINES.en!.why).toMatch(/apart from the lender/)
    expect(NEEDS_LINES.en!.why).toMatch(/change it or delete it/)
    expect(NEEDS_LINES.hi!.why).toContain("अलग")
    expect(NEEDS_LINES.hi!.why).toContain("मिटा")
  })

  it("Marathi, Tamil and Kannada are machine-drafted, and say so", () => {
    expect([...NATIVE_REVIEW_NEEDS].sort()).toEqual(["kn", "mr", "ta"])
  })
})
