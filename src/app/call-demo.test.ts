/*
  The two-screen demo (/#/demo): her call, as audio only, drives the real session machine; the
  officer's screen shows only where the call is, never her answers. Day 1 is the app's own check:
  all five facts explained (her life from the officer shapes the words), then all five asked back.
  A whole call can be done on a phone's keypad alone.
*/
import { describe, expect, it } from "vitest"
import { DEMO_LOAN, FACTS } from "@/lib/kfs"
import type { Lang } from "@/lib/numbers"
import type { Profile } from "@/lib/profile"
import { drive, fresh, makeEnv, seeded } from "./harness"
import type { Effect, Event, FlowState } from "./machine"
import { autoStep, keyEvent, stageOf } from "./call-demo"

const mohana: Profile = { v: 1, archetype: "dairy", rhythm: "daily", good: 15000, bad: 8000, other: { kinds: [], monthly: 0 }, lowMonths: [] }
const quiet = { speaking: false, listening: false }

/** the right keys for whatever she is asked now: yes or no, or an amount then # */
function rightKeys(s: FlowState) {
  if (s.phase === "confirm") return "1"
  if (s.q && typeof s.q.expected === "boolean") return s.q.expected ? "1" : "2"
  if (s.q && typeof s.q.expected === "number") return `${s.q.expected}#`
  return "1"
}
/** a wrong amount every time; yes and no still right */
const wrongKeys = (s: FlowState) => (s.q && typeof s.q.expected === "number" && s.phase !== "confirm" ? `${s.q.expected + 1000}#` : rightKeys(s))

/** A whole call, on the keypad only: what the officer saw at each step, and the end. */
function call(seed: number, keysFor: (s: FlowState) => string = rightKeys, lang: Lang = "hi") {
  const env = makeEnv({ rnd: seeded(seed), canListen: true })
  let s = fresh(env)
  const log: Effect[] = []
  const go = (ev: Event) => (s = drive(s, ev, env, log))
  go({ type: "setLoan", loan: DEMO_LOAN })
  go({ type: "setLang", lang })
  // as the demo page does: no microphone opens on its own; the presenter answers as her
  go({ type: "setHandsFree", on: false })
  go({ type: "begin", profile: mohana, check: "five" })
  go({ type: "officerStepsAway" })
  go({ type: "borrowerStart" })
  const seen: string[] = []
  let toldBeforeFirstQuestion: number | null = null
  for (let n = 0; n < 120 && s.phase !== "sealed" && s.phase !== "handback"; n++) {
    seen.push(stageOf(s).label)
    if (s.phase === "ask" && toldBeforeFirstQuestion === null) toldBeforeFirstQuestion = s.disclosed.length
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
  const said = log.flatMap((e) => (e.kind === "say" ? [e.text] : [])).join(" ")
  return { s, seen, toldBeforeFirstQuestion, said }
}

describe("the two-screen demo, day 1: the app's own check on a call", () => {
  it("all five facts explained first, then all five asked back, then sealed; no situations", () => {
    for (let seed = 1; seed <= 10; seed++) {
      const { s, seen, toldBeforeFirstQuestion } = call(seed)
      expect(s.phase, `seed ${seed}`).toBe("sealed")
      expect(toldBeforeFirstQuestion).toBe(5)
      expect(s.mode).toBe("recall")
      expect(s.scen.list).toEqual([])
      for (const f of FACTS) expect(s.facts[f].tries, f).toBeGreaterThan(0)
      // she was never asked about her work: the officer gave it, and it still shapes the words
      expect(s.profile?.archetype).toBe("dairy")
      expect(s.metrics.profileFrom).toBeNull()
      expect(seen).toContain("Asking if she can talk alone, and her yes")
      expect(seen).toContain("Explaining her loan · 5 of 5 explained")
      expect(seen).toContain("Asking it back in her words · question 1 of 5")
      expect(seen).toContain("Asking it back in her words · question 5 of 5")
      expect(seen.at(-1)).toBe("Understood · sealed")
    }
  })

  it("the same call on the keypad seals in every language the demo offers", () => {
    for (const lang of ["hi", "mr", "ta", "kn", "en"] as Lang[]) {
      const { s, toldBeforeFirstQuestion } = call(5, rightKeys, lang)
      expect(s.phase, lang).toBe("sealed")
      expect(toldBeforeFirstQuestion, lang).toBe(5)
    }
  })

  it("the monthly explanation is in her own money: days of her dairy income", () => {
    expect(call(2).said).toMatch(/दूध/)
  })

  it("on a call she is never told to hold a button: Sakhi says she will listen after each question", () => {
    const { said } = call(2)
    expect(said).toContain("हर सवाल के बाद मैं सुनूँगी")
    expect(said).not.toContain("बटन दबाकर रखिए")
  })

  it("the closing read-back says 'you told me yourself' only for amounts she gave, not for a yes or no", () => {
    const { s, said } = call(2)
    expect(s.phase).toBe("sealed")
    const end = said.slice(said.lastIndexOf("आपने खुद बताया"))
    expect(end).toContain("₹2,860")
    expect(end).toContain("₹250")
    // the total and paying early were yes-or-no questions: she never said those amounts
    expect(end).not.toContain("₹34,320")
    expect(end).not.toContain("हर ₹100 पर ₹2")
  })

  it("the officer's screen never shows what she said: no amount, no answer, in any step", () => {
    for (const keys of [rightKeys, wrongKeys]) {
      const { seen } = call(3, keys)
      for (const x of seen) expect(x).not.toMatch(/₹|\d{3,}|right|wrong|correct|said/i)
    }
  })

  it("wrong twice ends with the officer, who is told what to explain, not what she said", () => {
    const { s, seen } = call(4, wrongKeys)
    expect(s.phase).toBe("handback")
    const end = seen.at(-1)!
    expect(end).toMatch(/^Explain in person: /)
    expect(end).not.toMatch(/₹|\d/)
  })

  it("the keypad: 1 is yes and 2 is no, for her consent and for a yes-or-no question; an amount waits for #", () => {
    const base = fresh(makeEnv())
    const st = (p: Partial<FlowState>) => ({ ...base, ...p }) as FlowState
    const typed = (t: string) => ({ type: "heard", alts: [t], via: "typed", clip: null, auto: false })
    expect(keyEvent(st({ phase: "consent" }), "1")).toEqual({ type: "consent", yes: true })
    expect(keyEvent(st({ phase: "alone" }), "2")).toEqual({ type: "alone", yes: false })
    expect(keyEvent(st({ phase: "confirm" }), "1")).toEqual({ type: "confirmTap", yes: true })
    const yn = st({ phase: "ask", q: { id: "x", fact: "total", kind: "yesno", variant: 0, expected: true, exclude: [], choices: [] } as FlowState["q"] })
    expect(keyEvent(yn, "1")).toEqual(typed("yes"))
    expect(keyEvent(yn, "2")).toEqual(typed("no"))
    expect(keyEvent(yn, "3")).toBeNull()
    const num = st({ phase: "ask", q: { id: "y", fact: "monthly", kind: "number", variant: 0, expected: 2860, exclude: [], choices: [] } as FlowState["q"] })
    expect(keyEvent(num, "2860")).toBeNull()
    expect(keyEvent(num, "2860#")).toEqual(typed("2860"))
  })

  it("her loan is explained without anyone tapping 'next', but never over Sakhi's voice or while she answers", () => {
    const st = { ...fresh(makeEnv()), phase: "explain" } as FlowState
    expect(autoStep(st, quiet)).toEqual({ type: "nextCard" })
    expect(autoStep(st, { speaking: true, listening: false })).toBeNull()
    expect(autoStep(st, { speaking: false, listening: true })).toBeNull()
    expect(autoStep({ ...st, phase: "ask" } as FlowState, quiet)).toBeNull()
  })

  it("without check 'five', a profile still means situations: the app itself is unchanged", () => {
    const env = makeEnv({ rnd: seeded(1), canListen: true })
    let s = fresh(env)
    s = drive(s, { type: "setLoan", loan: DEMO_LOAN }, env)
    s = drive(s, { type: "begin", profile: mohana }, env)
    s = drive(s, { type: "borrowerStart" }, env)
    for (let n = 0; n < 30 && s.phase !== "choose" && s.phase !== "ask"; n++) {
      const ev = autoStep(s, quiet) ?? keyEvent(s, "1")
      if (!ev) break
      s = drive(s, ev, env)
    }
    expect(s.mode).toBe("scenario")
  })
})
