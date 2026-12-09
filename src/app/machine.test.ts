/*
  The session's rules as a pure function. These tests use no mocks at all: if the machine reached
  for speech, the microphone, a timer, storage, the clock or Math.random, they would fail.
*/
import { afterEach, describe, expect, it } from "vitest"
import { DEMO_LOAN, FACTS } from "@/lib/kfs"
import { initialState, listenPlan, recordOf, step, type Effect, type Env, type Event, type FlowState } from "./machine"

const seeded = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 2 ** 32
}

function makeEnv(over: Partial<Env> = {}): Env {
  let ids = 0
  return { now: 1_765_000_000_000, perf: 0, rnd: seeded(42), uuid: () => `sid-${++ids}`, canListen: false, micOpen: false, android: false, ...over }
}

function freeze<T>(o: T): T {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o)
    for (const v of Object.values(o)) freeze(v)
  }
  return o
}

/** A stand-in for the browser: every line is said at once, so its follow-up runs straight away. */
function drive(s: FlowState, ev: Event, env: Env, log: Effect[] = []): FlowState {
  const out = step(freeze(s), ev, env)
  let state = out.state
  for (const e of out.effects) {
    log.push(e)
    if (e.kind === "say" && e.next) state = drive(state, { type: "spoke", scene: e.scene, next: e.next }, env, log)
    if (e.kind === "seal") state = drive(state, { type: "sealed", scene: e.scene, record: recordOf(state, "kfs0", env.now), hash: "hash0" }, env, log)
  }
  return state
}

const fresh = (env: Env) => initialState({}, env, { issue: null, speaker: "test" })

/** Officer hands over and steps away; she says yes, skips the money question and hears the five cards. */
function toQuestions(env: Env, log: Effect[] = []) {
  let s = fresh(env)
  const events: Event[] = [{ type: "begin" }, { type: "officerStepsAway" }, { type: "borrowerStart" }, { type: "consent", yes: true }, { type: "moneySet", value: null }]
  for (const ev of events) s = drive(s, ev, env, log)
  for (let i = 0; i < FACTS.length; i++) s = drive(s, { type: "nextCard" }, env, log)
  return s
}

function tapAll(s: FlowState, env: Env, pick: (s: FlowState) => number | boolean, log: Effect[] = []) {
  for (let guard = 0; s.phase === "pictures" && guard < 20; guard++) s = drive(s, { type: "picture", choice: pick(s) }, env, log)
  return s
}

const realRandom = Math.random
const realNow = Date.now
afterEach(() => {
  Math.random = realRandom
  Date.now = realNow
})

describe("the machine is a pure function", () => {
  it("runs a whole session with no browser: she taps every answer right and it is sealed", () => {
    const env = makeEnv()
    const s = tapAll(toQuestions(env), env, (s) => s.q!.expected)
    expect(s.phase).toBe("sealed")
    expect(s.record?.facts.map((f) => f.ok)).toEqual([1, 1, 1, 1, 1])
    expect(s.checks.officerAway).toBe(true)
  })

  it("takes time and chance only from what it is given, never from the clock or Math.random", () => {
    Math.random = () => {
      throw new Error("Math.random used inside the machine")
    }
    Date.now = () => {
      throw new Error("Date.now used inside the machine")
    }
    const env = makeEnv()
    expect(tapAll(toQuestions(env), env, (s) => s.q!.expected).phase).toBe("sealed")
  })

  it("the same events, clock and dice give the same session, word for word", () => {
    const run = () => {
      const env = makeEnv()
      const log: Effect[] = []
      const s = tapAll(toQuestions(env, log), env, (s) => (s.q!.kind === "yesno" ? true : s.q!.expected), log)
      return { s, said: log.filter((e) => e.kind === "say").map((e) => (e.kind === "say" ? e.text : "")) }
    }
    expect(run()).toEqual(run())
  })

  it("never changes the state it is given (every state is frozen before each step)", () => {
    const env = makeEnv()
    expect(() => tapAll(toQuestions(env), env, (s) => (s.q!.kind === "yesno" ? true : s.q!.expected))).not.toThrow()
  })
})

describe("what it asks the browser to do", () => {
  it("a new step starts by hushing whatever was being said", () => {
    const env = makeEnv()
    let s = fresh(env)
    for (const ev of [{ type: "begin" }, { type: "borrowerStart" }] as Event[]) s = drive(s, ev, env)
    const { state, effects } = step(s, { type: "consent", yes: true }, env)
    expect(effects.map((e) => e.kind)).toEqual(["hush", "say"])
    const say = effects[1] as Extract<Effect, { kind: "say" }>
    expect(state.phase).toBe("intro")
    expect(say.scene).toBe(state.scene)
    expect(say.next).toEqual({ to: "money" })
  })

  it("a line's follow-up is dropped if something new started while it was being said", () => {
    const env = makeEnv()
    let s = fresh(env)
    for (const ev of [{ type: "begin" }, { type: "borrowerStart" }] as Event[]) s = drive(s, ev, env)
    const a = step(s, { type: "consent", yes: true }, env)
    const intro = a.effects.find((e) => e.kind === "say") as Extract<Effect, { kind: "say" }>
    const b = step(a.state, { type: "restart" }, env) // the officer took the phone back mid-line
    const c = step(b.state, { type: "spoke", scene: intro.scene, next: intro.next! }, env)
    expect(c.state).toBe(b.state)
    expect(c.effects).toEqual([])
  })

  it("hands-free, it listens on its own once a line is said; with hands-free off, it waits for a press", () => {
    for (const handsFree of [true, false]) {
      const env = makeEnv({ canListen: true })
      let s = { ...fresh(env), handsFree }
      for (const ev of [{ type: "begin" }] as Event[]) s = drive(s, ev, env)
      const { state, effects } = step(s, { type: "borrowerStart" }, env)
      const say = effects.find((e) => e.kind === "say") as Extract<Effect, { kind: "say" }>
      const after = step(state, { type: "spoke", scene: say.scene, next: say.next! }, env)
      expect(after.effects).toEqual(handsFree ? [{ kind: "listen", scene: state.scene }] : [])
    }
  })

  it("her answer is timed from when the question finished being asked", () => {
    const env = makeEnv()
    let s = fresh(env)
    for (const ev of [{ type: "begin" }, { type: "borrowerStart" }, { type: "consent", yes: true }, { type: "moneySet", value: null }] as Event[]) s = drive(s, ev, env)
    for (let i = 0; i < FACTS.length - 1; i++) s = drive(s, { type: "nextCard" }, env)
    // the last card leads to the teach-back intro, then the first question: follow each line by hand
    let out = step(s, { type: "nextCard" }, env)
    let say = out.effects.find((e) => e.kind === "say") as Extract<Effect, { kind: "say" }>
    out = step(out.state, { type: "spoke", scene: say.scene, next: say.next! }, { ...env, perf: 1000 })
    say = out.effects.find((e) => e.kind === "say") as Extract<Effect, { kind: "say" }>
    expect(say.next).toEqual({ to: "asked" })
    out = step(out.state, { type: "spoke", scene: say.scene, next: say.next! }, { ...env, perf: 5000 })
    const q = out.state.q!
    out = step(out.state, { type: "picture", choice: q.expected }, { ...env, perf: 7300 })
    expect(out.state.facts[q.fact].attempts[0].ms).toBe(2300)
  })

  it("restarting partway reports the session as it was, checks included", () => {
    const env = makeEnv()
    let s = fresh(env)
    for (const ev of [{ type: "begin" }, { type: "officerStepsAway" }, { type: "borrowerStart" }, { type: "consent", yes: true }] as Event[]) s = drive(s, ev, env)
    const before = s.sessionId
    const { state, effects } = step(s, { type: "restart" }, env)
    const post = effects.find((e) => e.kind === "post") as Extract<Effect, { kind: "post" }>
    expect(post.outcome).toBe("incomplete")
    expect(post.from.sessionId).toBe(before)
    expect(post.from.checks.officerAway).toBe(true)
    expect(state.phase).toBe("officer")
    expect(state.sessionId).not.toBe(before)
  })

  it("a question she asks after the seal is answered from her loan and reported to the lender", () => {
    const env = makeEnv()
    const s = tapAll(toQuestions(env), env, (s) => s.q!.expected)
    const { state, effects } = step(s, { type: "askSamjha", q: "missPayment" }, env)
    expect(effects.map((e) => e.kind)).toEqual(["hush", "say", "post"])
    expect(state.asked).toEqual(["missPayment"])
    expect((effects[2] as Extract<Effect, { kind: "post" }>).from.asked).toEqual(["missPayment"])
  })

  it("a loan with a problem never starts a session", () => {
    const env = makeEnv()
    const s = { ...fresh(env), loan: { ...DEMO_LOAN, amount: 0 } }
    const out = step(s, { type: "begin" }, env)
    expect(out.state).toBe(s)
    expect(out.effects).toEqual([])
  })
})

describe("how the browser should listen", () => {
  it("an explanation card waits less before going on than a question does", () => {
    const env = makeEnv()
    const s = fresh(env)
    expect(listenPlan({ ...s, phase: "explain" }, false).quietMs).toBe(4500)
    expect(listenPlan({ ...s, phase: "ask" }, false).quietMs).toBe(8000)
  })

  it("her voice is kept only with her yes, an open mic, and only for her answers", () => {
    const s = { ...fresh(makeEnv()), consent: { voice: true, keepAudio: true } }
    expect(listenPlan({ ...s, phase: "ask" }, true).record).toBe(true)
    expect(listenPlan({ ...s, phase: "ask" }, false).record).toBe(false)
    expect(listenPlan({ ...s, phase: "explain" }, true).record).toBe(false)
    expect(listenPlan({ ...s, phase: "ask", consent: { voice: true, keepAudio: false } }, true).record).toBe(false)
  })

  it("the officer's dictation is heard in the officer's language and never recorded", () => {
    const s = { ...fresh(makeEnv()), phase: "officer" as const, officerLang: "ta" as const, lang: "hi" as const }
    expect(listenPlan(s, true)).toMatchObject({ officer: true, lang: "ta", record: false })
  })
})
