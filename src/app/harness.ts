/*
  For tests only: runs the pure machine (machine.ts) the way a driver would, with no browser.
  Every line is "said" at once, so its follow-up runs straight away, and a seal is answered with
  a record at once. Time and chance are fixed, so the same events give the same session.
*/
import { initialState, recordOf, step, type Effect, type Env, type Event, type FlowState } from "./machine"

export const seeded = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 2 ** 32
}

export function makeEnv(over: Partial<Env> = {}): Env {
  let ids = 0
  return { now: 1_765_000_000_000, perf: 0, rnd: seeded(42), uuid: () => `sid-${++ids}`, canListen: false, micOpen: false, android: false, ...over }
}

/** Deep-freezes the state, so a machine that changed its input would throw. */
export function freeze<T>(o: T): T {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o)
    for (const v of Object.values(o)) freeze(v)
  }
  return o
}

export function drive(s: FlowState, ev: Event, env: Env, log: Effect[] = []): FlowState {
  const out = step(freeze(s), ev, env)
  let state = out.state
  for (const e of out.effects) {
    log.push(e)
    if (e.kind === "say" && e.next) state = drive(state, { type: "spoke", scene: e.scene, next: e.next }, env, log)
    if (e.kind === "seal") state = drive(state, { type: "sealed", scene: e.scene, record: recordOf(state, "kfs0", env.now), hash: "hash0" }, env, log)
  }
  return state
}

export const fresh = (env: Env) => initialState({}, env, { issue: null, speaker: "test" })

/** What she heard, in order. */
export const saidIn = (log: Effect[]) => log.flatMap((e) => (e.kind === "say" ? [e.text] : []))

/** She said something (the recogniser's guesses, best first). */
export const heard = (...alts: string[]): Event => ({ type: "heard", alts, via: "voice", clip: null, auto: false })
/** Hands-free listening ended with nothing heard. */
export const quiet: Event = { type: "heard", alts: [], via: "voice", clip: null, auto: true }
