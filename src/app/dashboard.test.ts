/*
  The lender's view of the new parts: the support queue (never collections), how the situations
  went by light, minutes by kind of check, and the count by kind of work, which reaches the server
  only as running totals, never with a loan, a session or a time.
*/
import { describe, expect, it } from "vitest"
import { addSupport, addTally, normalizeSession, normalizeSupport, stats, SUPPORT_REASONS } from "../../server/index.mjs"
import { tallyOf, type Effect, type Event, type FlowState } from "./machine"
import { drive, fresh, makeEnv } from "./harness"
import { DEMO_LOAN } from "@/lib/kfs"
import type { Profile } from "@/lib/profile"

const ask = { loanId: "DHR-2026-0417", lang: "hi", reason: "sarathi", sessionId: "sid-1" }

describe("the support queue: a person calls her, with her yes", () => {
  it("keeps only who, in what language and why: never an amount", () => {
    const e = normalizeSupport({ ...ask, cash: 1000, income: 9000, mustSpend: 500 }, 5)
    expect(Object.keys(e).sort()).toEqual(["at", "id", "lang", "loanId", "reason", "sessionId", "status"])
    expect(e).toMatchObject({ loanId: "DHR-2026-0417", lang: "hi", reason: "sarathi", status: "open", at: 5 })
    expect(JSON.stringify(e)).not.toMatch(/1000|9000|500/)
  })

  it("is a support queue, not collections: unknown reasons and missing loans are refused", () => {
    expect(SUPPORT_REASONS).toEqual(["sarathi", "twoLate", "noMoney"])
    expect(normalizeSupport({ ...ask, reason: "collect" })).toBe(null)
    expect(normalizeSupport({ ...ask, loanId: "" })).toBe(null)
    expect(normalizeSupport(null)).toBe(null)
  })

  it("the same ask twice is one entry", () => {
    const e = normalizeSupport(ask, 1)
    expect(addSupport(addSupport([], e), normalizeSupport(ask, 2))).toHaveLength(1)
  })

  it("the dashboard counts open and done, by reason; samples only when shown", () => {
    const list = [
      normalizeSupport(ask, 1),
      { ...normalizeSupport({ ...ask, sessionId: "sid-2", reason: "twoLate" }, 2), status: "done" },
      { ...normalizeSupport({ ...ask, sessionId: "sid-3" }, 3), sample: true },
    ]
    expect(stats([], true, { support: list }).support).toEqual({ open: 2, done: 1, byReason: { sarathi: 2, twoLate: 1, noMoney: 0 } })
    expect(stats([], false, { support: list }).support).toEqual({ open: 1, done: 1, byReason: { sarathi: 1, twoLate: 1, noMoney: 0 } })
  })
})

const scen = (light: string, choiceOk: boolean, numberOk: boolean | null) => ({ light, fact: "lateFee", choiceOk, numberOk, ok: choiceOk && numberOk !== false, ms: 3000 })
const session = (id: string, mode: "recall" | "scenario", minutes: number, scenarios: ReturnType<typeof scen>[] = []) =>
  normalizeSession({
    id,
    loanId: "L-" + id,
    outcome: "sealed",
    started: 1_765_000_000_000,
    ended: 1_765_000_000_000 + minutes * 60000,
    mode,
    scenarios,
    facts: [{ f: "lateFee", tries: 1, passed: true, firstTry: true, ms: [2000] }],
  })

describe("how the situations went", () => {
  it("by light: how often she chose right, and the number after a right choice", () => {
    const st = stats([session("a", "scenario", 4, [scen("amber", false, null), scen("amber", true, true)]), session("b", "scenario", 5, [scen("red", true, false)])], true)
    expect(st.scenario.byLight.amber).toEqual({ asked: 2, choiceRight: 0.5, numberRight: 1 })
    expect(st.scenario.byLight.red).toEqual({ asked: 1, choiceRight: 1, numberRight: 0 })
    expect(st.scenario.byLight.green).toEqual({ asked: 0, choiceRight: 0, numberRight: 0 })
    expect(st.scenario.sessions).toBe(2)
  })

  it("minutes per borrower, for each kind of check", () => {
    const st = stats([session("a", "scenario", 4), session("b", "scenario", 5), session("c", "recall", 3)], true)
    expect(st.minutesByMode).toEqual({ recall: 3, scenario: 4.5 })
  })
})

describe("by kind of work: running totals only", () => {
  it("a count goes up; nothing else is kept, and an unknown kind is dropped", () => {
    let t = addTally({}, { archetype: "dairy", sealed: true, loanId: "DHR-1", at: 99 })
    t = addTally(t, { archetype: "dairy", sealed: false })
    t = addTally(t, { archetype: "astronaut", sealed: true })
    expect(t).toEqual({ dairy: { sessions: 2, sealed: 1 } })
    // two sessions are too few to show: a small group can be one borrower
    const st = stats([], true, { tally: t })
    expect(st.byArchetype).toEqual([])
    expect(st.byArchetypeHidden).toBe(1)
    for (let i = 0; i < 3; i++) t = addTally(t, { archetype: "dairy", sealed: true })
    expect(stats([], true, { tally: t }).byArchetype).toEqual([{ archetype: "dairy", sessions: 5, sealedRate: 0.8 }])
  })

  const mohana: Profile = { v: 1, archetype: "dairy", rhythm: "daily", good: 15000, bad: 9000, other: { kinds: [], monthly: null }, lowMonths: [] }
  it("the phone counts a session once it ends: her kind of work and whether it sealed, nothing more", () => {
    const env = makeEnv()
    let s = fresh(env)
    s = drive(s, { type: "setLoan", loan: { ...DEMO_LOAN, graceDays: 5 } }, env)
    s = drive(s, { type: "begin", profile: mohana }, env)
    expect(tallyOf({ ...s, phase: "sealed", mode: "scenario" })).toEqual({ archetype: "dairy", sealed: true })
    expect(tallyOf({ ...s, phase: "handback", mode: "scenario" })).toEqual({ archetype: "dairy", sealed: false })
    // the five questions, no profile, or a session that didn't end: not counted
    expect(tallyOf({ ...s, phase: "sealed", mode: "recall" })).toBe(null)
    expect(tallyOf({ ...s, phase: "sealed", mode: "scenario", profile: null })).toBe(null)
    expect(tallyOf({ ...s, phase: "explain", mode: "scenario" })).toBe(null)
  })
})

describe("the phone sends its count once per session", () => {
  const mohana: Profile = { v: 1, archetype: "dairy", rhythm: "daily", good: 15000, bad: 9000, other: { kinds: [], monthly: null }, lowMonths: [] }
  function toChoose(log: Effect[]) {
    const env = makeEnv({ canListen: false })
    let s = fresh(env)
    const go = (ev: Event) => (s = drive(s, ev, env, log))
    go({ type: "setLoan", loan: { ...DEMO_LOAN, graceDays: 5 } })
    go({ type: "begin", profile: mohana })
    go({ type: "officerStepsAway" })
    go({ type: "borrowerStart" })
    go({ type: "consent", yes: false })
    go({ type: "alone", yes: true })
    if (s.phase === "profile") go({ type: "profileSkip" })
    while (s.phase === "explain") go({ type: "nextCard" })
    return { env, get: () => s, go }
  }
  const right = (s: FlowState, go: (ev: Event) => FlowState) => {
    const sc = s.scen.list[s.scen.list.length - 1]
    let now = go({ type: "choose", option: sc.answer })
    if (now.q) now = go({ type: "picture", choice: now.q.expected })
    // the next situation's cards, or those left before the seal
    while (now.phase === "explain") now = go({ type: "nextCard" })
    // and the money in hand, as the choice from her life
    if (now.q?.life) now = go({ type: "picture", choice: now.q.expected })
    return now
  }
  const tallies = (log: Effect[]) => log.flatMap((e) => (e.kind === "tally" ? [e.item] : []))

  it("sealed: one count, sealed; the next session doesn't count it again", () => {
    const log: Effect[] = []
    const t = toChoose(log)
    right(t.get(), t.go)
    right(t.get(), t.go)
    expect(t.get().phase).toBe("sealed")
    expect(tallies(log)).toEqual([{ archetype: "dairy", sealed: true }])
    t.go({ type: "restart" })
    expect(tallies(log)).toHaveLength(1)
  })

  it("back to the officer and never sealed: counted when the officer starts the next borrower", () => {
    const log: Effect[] = []
    const t = toChoose(log)
    for (let i = 0; i < 12 && (t.get().phase === "choose" || t.get().phase === "explain"); i++) {
      if (t.get().phase === "explain") {
        t.go({ type: "nextCard" })
        continue
      }
      const sc = t.get().scen.list[t.get().scen.list.length - 1]
      t.go({ type: "choose", option: (sc.answer + 1) % 3 })
    }
    expect(t.get().phase).toBe("handback")
    expect(tallies(log)).toEqual([])
    t.go({ type: "restart" })
    expect(tallies(log)).toEqual([{ archetype: "dairy", sealed: false }])
  })
})
