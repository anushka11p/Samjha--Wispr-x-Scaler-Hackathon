/*
  The lender's view, made fair (directives 4 and 8). Time is measured apart (her profile, the
  check, the whole visit, explanations said again, microphone failures), each against a target,
  never a claim and never a race: no officer is shown a speed or a pass rate, so handing a hard
  case back never counts against anyone. Where disclosure needs work is shown by branch, held back
  below five sessions, never as a list of who struggled. Samples carry nothing of hers.
*/
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { AddressInfo } from "node:net"
import { normalizeSession, refreshSamples, server, stats } from "../../server/index.mjs"
import { sampleScenarioSessions, sampleSessions } from "../../server/samples.mjs"
import { payloadOf, type Effect, type Event, type FlowState } from "./machine"
import { drive, fresh, makeEnv } from "./harness"
import { keysIn, SUPPORT_FIELDS } from "@/lib/domains"
import { DEMO_LOAN } from "@/lib/kfs"
import type { Profile } from "@/lib/profile"
import { REVIEW_STATUS } from "@/lib/scenario-lines"
import { TEMPLATE_VERSION, type ScenarioLang } from "@/lib/scenarios"

const T0 = 1_765_000_000_000
const fact = (f: string, o: Record<string, unknown> = {}) => ({ f, tries: 1, passed: true, firstTry: true, ms: [2000], ...o })
const session = (id: string, o: Record<string, unknown> = {}) =>
  normalizeSession({ id, loanId: "L-" + id, outcome: "sealed", started: T0, ended: T0 + 4 * 60000, facts: [fact("lateFee")], officer: "R. Yadav", branch: "Barhaj", ...o })

describe("time and effort, measured apart", () => {
  it("the phone sends how long her profile and the check took, explanations said again and microphone failures: four numbers", () => {
    const mohana: Profile = { v: 1, archetype: "dairy", rhythm: "daily", good: 15000, bad: 9000, other: { kinds: [], monthly: null }, lowMonths: [] }
    const env = makeEnv({ canListen: true })
    const log: Effect[] = []
    let s: FlowState = fresh(env)
    const go = (ev: Event) => (s = drive(s, ev, env, log))
    go({ type: "setLoan", loan: { ...DEMO_LOAN, graceDays: 5 } })
    go({ type: "begin", profile: mohana })
    go({ type: "officerStepsAway" })
    go({ type: "borrowerStart" })
    go({ type: "consent", yes: true })
    go({ type: "alone", yes: false })
    if (s.phase === "profile") go({ type: "profileSkip" })
    for (let n = 0; n < 40 && s.phase !== "sealed"; n++) {
      if (s.phase === "explain") go({ type: "nextCard" })
      else if (s.phase === "choose") go({ type: "choose", option: s.scen.list[s.scen.list.length - 1].answer })
      else if (s.phase === "pictures") go({ type: "picture", choice: s.q!.expected })
      else break
    }
    const p = payloadOf(s, "sealed", "kfs0", env.now, "browser")
    expect(p.metrics).toEqual({ profileMs: s.metrics.profileMs, checkMs: s.metrics.checkMs, repeats: s.metrics.repeats, micFails: s.metrics.micFails })
    // when the clock started is the phone's own bookkeeping, not the lender's
    expect(keysIn(p)).not.toContain("profileFrom")
    expect(keysIn(p)).not.toContain("checkFrom")
  })

  it("the server copies them by name; anything else is dropped, and a number that can't be right is unknown", () => {
    const e = session("a", { metrics: { profileMs: 75000, checkMs: 170000, repeats: 2, micFails: 1, said: "हाँ", cash: 9000 } })
    expect(e.metrics).toEqual({ profileMs: 75000, checkMs: 170000, repeats: 2, micFails: 1 })
    const odd = session("b", { metrics: { profileMs: -5, checkMs: "170000", repeats: 1.5, micFails: 1e9 } })
    expect(odd.metrics).toEqual({ profileMs: null, checkMs: null, repeats: null, micFails: null })
    expect(session("c").metrics).toEqual({ profileMs: null, checkMs: null, repeats: null, micFails: null })
  })

  it("each as a median of the sessions that measured it: her profile, the check, the whole visit; repeats and microphone failures per session", () => {
    const st = stats(
      [
        session("a", { metrics: { profileMs: 60000, checkMs: 150000, repeats: 0, micFails: 0 }, ended: T0 + 4 * 60000 }),
        session("b", { metrics: { profileMs: 90000, checkMs: 210000, repeats: 2, micFails: 1 }, ended: T0 + 6 * 60000 }),
        session("c", { metrics: { profileMs: null, checkMs: 180000, repeats: 1, micFails: 2 }, ended: T0 + 5 * 60000 }),
        // an older app sent no measures: it counts for the whole visit only
        session("d", { ended: T0 + 3 * 60000 }),
      ],
      true,
    )
    expect(st.time).toEqual({
      profile: { ms: 75000, n: 2 },
      check: { ms: 180000, n: 3 },
      elapsed: { ms: 4.5 * 60000, n: 4 },
      repeats: { perSession: 1, n: 3 },
      micFails: { perSession: 1, n: 3 },
    })
  })
})

describe("no officer is ranked on speed or a pass rate", () => {
  it("officer rows hold what to explain better and the audit flags: no minutes, no understood rate, no first-try rate", () => {
    const st = stats([...sampleSessions(), ...sampleScenarioSessions()], true)
    expect(st.officers.length).toBeGreaterThan(0)
    for (const o of st.officers) for (const k of ["avgMinutes", "minutes", "sealedRate", "firstTryRate", "sealed", "firstTry"]) expect(o).not.toHaveProperty(k)
    expect(Object.keys(st.officers[0]).sort()).toEqual(["branch", "facts", "flags", "focus", "officer", "overrides", "sessions"])
    expect(st).not.toHaveProperty("avgMinutes")
  })
})

describe("where disclosure needs work: by branch, never who struggled", () => {
  const branchSessions = (branch: string, n: number, clarifyLate: number) =>
    Array.from({ length: n }, (_, i) =>
      session(`${branch}-${i}`, { branch, officer: `${branch} officer`, facts: [fact("monthly"), fact("lateFee", i < clarifyLate ? { tries: 2, firstTry: false } : {})] }),
    )

  it("each branch of five sessions or more: the facts that most needed a second explanation, as a share of its sessions", () => {
    const st = stats([...branchSessions("Barhaj", 5, 3), ...branchSessions("Deoria", 6, 0), ...branchSessions("Mysuru", 4, 4)], true)
    expect(st.branches).toEqual([
      { branch: "Barhaj", sessions: 5, clarify: [{ fact: "lateFee", share: 0.6 }] },
      { branch: "Deoria", sessions: 6, clarify: [] },
    ])
    // four sessions are too few: a small group can be one borrower
    expect(st.branchesHidden).toBe(1)
  })

  it("a branch row names no borrower, loan or officer", () => {
    const st = stats(branchSessions("Barhaj", 5, 2), true)
    const row = JSON.stringify(st.branches)
    for (const s of ["L-Barhaj", "Barhaj officer", "borrower"]) expect(row).not.toContain(s)
  })
})

describe("which situations exposed misunderstanding: by the rule each one tested", () => {
  it("how often she chose right, and the number after a right choice, for each rule", () => {
    const x = (rule: string, choiceOk: boolean, numberOk: boolean | null) => ({ light: "amber", fact: "lateFee", choiceOk, numberOk, ok: choiceOk && numberOk === true, ms: 3000, tests: ["grace"], shown: [], rule, v: 2, review: "team" })
    const st = stats([session("a", { mode: "scenario", scenarios: [x("inGrace", false, null), x("inGrace", true, true)] }), session("b", { mode: "scenario", scenarios: [x("payoffCharged", true, false)] })], true)
    expect(st.scenario.byRule.inGrace).toEqual({ asked: 2, choiceRight: 0.5, numberRight: 1 })
    expect(st.scenario.byRule.payoffCharged).toEqual({ asked: 1, choiceRight: 1, numberRight: 0 })
    expect(st.scenario.byRule.total).toEqual({ asked: 0, choiceRight: 0, numberRight: 0 })
  })
})

describe("the audit export", () => {
  let base = ""
  beforeAll(async () => {
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok))
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
  })
  afterAll(() => new Promise<void>((ok) => server.close(() => ok())))

  it("each session's time measured apart, in seconds; blank when it wasn't measured", async () => {
    const post = (id: string, metrics?: unknown) =>
      fetch(`${base}/sessions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, loanId: "L-" + id, outcome: "handback", started: T0, ended: T0 + 300000, facts: [fact("lateFee", { passed: false })], metrics }) })
    expect((await post("csv-1", { profileMs: 75400, checkMs: 170000, repeats: 2, micFails: 1 })).status).toBe(200)
    expect((await post("csv-2")).status).toBe(200)
    const rows = (await (await fetch(`${base}/export.csv`)).text()).split("\n").map((r) => r.slice(1, -1).split('","'))
    const head = rows[0]
    const col = (row: string[], name: string) => row[head.indexOf(name)]
    for (const h of ["profile_seconds", "check_seconds", "repeats", "mic_failures"]) expect(head).toContain(h)
    const one = rows.find((r) => r[0] === "csv-1")!
    expect([col(one, "profile_seconds"), col(one, "check_seconds"), col(one, "repeats"), col(one, "mic_failures")]).toEqual(["75", "170", "2", "1"])
    const two = rows.find((r) => r[0] === "csv-2")!
    expect([col(two, "profile_seconds"), col(two, "check_seconds"), col(two, "repeats"), col(two, "mic_failures")]).toEqual(["", "", "", ""])
  })
})

describe("the sample sessions", () => {
  it("carry none of her own fields, at any depth", () => {
    for (const s of [...sampleSessions(), ...sampleScenarioSessions()]) for (const k of SUPPORT_FIELDS) expect(keysIn(s), `${s.id}: ${k}`).not.toContain(k)
  })

  it("are measured like real ones: a check that stopped partway has no check time; the five questions have no profile", () => {
    for (const s of sampleSessions()) {
      const m = normalizeSession(s).metrics
      expect(m.profileMs, s.id).toBeNull()
      if (s.outcome === "incomplete") expect(m.checkMs, s.id).toBeNull()
      else expect(m.checkMs, s.id).toBeGreaterThan(0)
      expect(m.repeats, s.id).not.toBeNull()
      expect(m.micFails, s.id).not.toBeNull()
    }
    // a returning borrower's profile is skipped: no profile time
    const profiles = sampleScenarioSessions().map((s) => normalizeSession(s).metrics.profileMs)
    expect(profiles.some((ms: number | null) => ms === null)).toBe(true)
    expect(profiles.filter((ms: number | null) => ms !== null).every((ms: number) => ms > 0)).toBe(true)
  })

  it("samples stored by an older version are made again when the server starts; her real sessions stay as they were", () => {
    const real = session("real-1")
    const fresh = () => [...sampleSessions(), ...sampleScenarioSessions()]
    const n = fresh().length
    // stored before time was measured
    const old = refreshSamples([real, ...fresh().map((s) => ({ ...s, metrics: undefined }))])
    expect(old[0]).toBe(real)
    expect(old.filter((s: { sample: boolean }) => s.sample)).toHaveLength(n)
    expect(old.filter((s: { sample: boolean }) => s.sample).every((s: { metrics?: unknown }) => s.metrics)).toBe(true)
    // stored before the situation check
    expect(refreshSamples([real, ...sampleSessions()]).filter((s: { mode?: string }) => s.mode === "scenario")).toHaveLength(sampleScenarioSessions().length)
    // up to date: left alone. Samples deleted on purpose: none come back
    const now = [real, ...fresh()]
    expect(refreshSamples(now)).toBe(now)
    expect(refreshSamples([real])).toEqual([real])
  })

  it("each situation says where it came from: what it tested and showed, the rule, the template version, its language's review", () => {
    for (const s of sampleScenarioSessions()) {
      expect(normalizeSession(s).metrics.checkMs, s.id).toBeGreaterThan(0)
      for (const x of s.scenarios) {
        const c = normalizeSession({ ...s, scenarios: [x] }).scenarios[0]
        expect(c.tests.length, s.id).toBeGreaterThan(0)
        expect(c.shown).toEqual(x.ok ? c.tests : [])
        expect(c.rule, s.id).not.toBeNull()
        expect(c.v).toBe(TEMPLATE_VERSION)
        expect(c.review).toBe(REVIEW_STATUS[s.lang as ScenarioLang])
      }
    }
  })
})
