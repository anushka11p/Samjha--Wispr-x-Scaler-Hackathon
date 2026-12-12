/*
  The two-screen demo (/#/demo): her call, as audio only, drives the real session machine; the
  officer's screen shows only where the call is, never her answers. A whole call can be done on a
  phone's keypad alone.
*/
import { describe, expect, it } from "vitest"
import { DEMO_LOAN, FACTS } from "@/lib/kfs"
import type { Profile } from "@/lib/profile"
import { drive, fresh, makeEnv, seeded } from "./harness"
import type { Event, FlowState } from "./machine"
import { autoStep, keyEvent, stageOf } from "./call-demo"

const sunita: Profile = { v: 1, archetype: "dairy", rhythm: "daily", good: 15000, bad: 8000, other: { kinds: [], monthly: 0 }, lowMonths: [] }
const quiet = { speaking: false, listening: false }

/** the right keys for whatever she is asked now: a situation's number, or an amount then # */
function rightKeys(s: FlowState) {
  if (s.phase === "choose") return String(s.scen.list[s.scen.list.length - 1].answer + 1)
  if (s.phase === "confirm") return "1"
  if (s.q?.life) return s.q.variant === 0 ? "2" : "1"
  if (s.q && typeof s.q.expected === "number") return `${s.q.expected}#`
  return "1"
}

/** A whole call, on the keypad only: what the officer saw at each step, and the end. */
function call(seed: number, keysFor: (s: FlowState) => string = rightKeys) {
  const env = makeEnv({ rnd: seeded(seed), canListen: true })
  let s = fresh(env)
  const go = (ev: Event) => (s = drive(s, ev, env))
  go({ type: "setLoan", loan: DEMO_LOAN })
  go({ type: "setLang", lang: "hi" })
  go({ type: "begin", profile: sunita })
  go({ type: "officerStepsAway" })
  go({ type: "borrowerStart" })
  const seen: string[] = []
  for (let n = 0; n < 80 && s.phase !== "sealed" && s.phase !== "handback"; n++) {
    seen.push(stageOf(s).label)
    const auto = autoStep(s, quiet)
    if (auto) {
      go(auto)
      continue
    }
    const ev = keyEvent(s, keysFor(s))
    if (!ev) break
    go(ev)
  }
  seen.push(stageOf(s).label)
  return { s, seen }
}

describe("the two-screen demo", () => {
  it("a whole call on the keypad alone: her yes, her loan told, the situations, the money in hand, sealed", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const { s, seen } = call(seed)
      expect(s.phase, `seed ${seed}`).toBe("sealed")
      expect(s.profile?.archetype).toBe("dairy")
      // she was never asked about her work: the officer gave it
      expect(s.metrics.profileFrom).toBeNull()
      expect(seen).toContain("Asking if she can talk alone, and her yes")
      expect(seen.some((x) => x.startsWith("Telling her loan"))).toBe(true)
      expect(seen).toContain("Situation 1 from her life")
      expect(seen).toContain("Money in hand, as a choice")
      expect(seen.at(-1)).toBe("Understood · sealed")
    }
  })

  it("the officer's screen never shows what she said: no amount, no choice, in any step", () => {
    const { seen } = call(3)
    for (const x of seen) expect(x).not.toMatch(/₹|\d{3,}|right|wrong|pay now|पहला|दूसरा/i)
  })

  it("a call that goes wrong twice ends with the officer, and names what to explain, not what she said", () => {
    const { s, seen } = call(4, (st) => (st.phase === "choose" ? String(((st.scen.list[st.scen.list.length - 1].answer + 1) % 3) + 1) : rightKeys(st)))
    expect(s.phase).toBe("handback")
    const end = seen.at(-1)!
    expect(end).toMatch(/^Explain in person: /)
    expect(end).not.toMatch(/₹|\d/)
  })

  it("the keypad: 1 is yes and 2 is no; a situation takes 1, 2 or 3; an amount waits for #", () => {
    const st = (p: Partial<FlowState>) => ({ ...fresh(makeEnv()), ...p }) as FlowState
    expect(keyEvent(st({ phase: "consent" }), "1")).toEqual({ type: "consent", yes: true })
    expect(keyEvent(st({ phase: "alone" }), "2")).toEqual({ type: "alone", yes: false })
    expect(keyEvent(st({ phase: "choose" }), "3")).toEqual({ type: "choose", option: 2 })
    expect(keyEvent(st({ phase: "choose" }), "4")).toBeNull()
    expect(keyEvent(st({ phase: "ask" }), "2860")).toBeNull()
    expect(keyEvent(st({ phase: "ask" }), "2860#")).toEqual({ type: "heard", alts: ["2860"], via: "typed", clip: null, auto: false })
    expect(keyEvent(st({ phase: "confirm" }), "1")).toEqual({ type: "confirmTap", yes: true })
  })

  it("the money-in-hand question on the keypad: 1 is what Sakhi said first, 2 what she said second", () => {
    const base = fresh(makeEnv())
    const t = base.t
    const q = (variant: number) => ({ ...base, phase: "ask", q: { id: "x", fact: "inHand", kind: "number", variant, expected: t.inHand, exclude: [], choices: [t.amount, t.inHand], life: true } }) as FlowState
    const typed = (n: number) => ({ type: "heard", alts: [String(n)], via: "typed", clip: null, auto: false })
    // variant 0 says the full amount first, variant 1 "a little less" first
    expect(keyEvent(q(0), "1")).toEqual(typed(t.amount))
    expect(keyEvent(q(0), "2")).toEqual(typed(t.inHand))
    expect(keyEvent(q(1), "1")).toEqual(typed(t.inHand))
    expect(keyEvent(q(1), "2")).toEqual(typed(t.amount))
    expect(keyEvent(q(0), "3")).toBeNull()
  })

  it("her loan is told without anyone tapping 'next', but never over Samjha's voice or while she answers", () => {
    const st = { ...fresh(makeEnv()), phase: "explain" } as FlowState
    expect(autoStep(st, quiet)).toEqual({ type: "nextCard" })
    expect(autoStep(st, { speaking: true, listening: false })).toBeNull()
    expect(autoStep(st, { speaking: false, listening: true })).toBeNull()
    expect(autoStep({ ...st, phase: "choose" } as FlowState, quiet)).toBeNull()
  })

  it("every fact is told before her seal", () => {
    const { s } = call(7)
    expect([...s.disclosed].sort()).toEqual([...FACTS].sort())
  })
})
