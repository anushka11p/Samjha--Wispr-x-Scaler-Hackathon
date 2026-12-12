/*
  Fake borrowers through the real check. Each persona answers the way such a person would, by voice,
  and the machine is driven exactly as the browser drives it (no mocks). Many sessions each, with
  different dice, and we count how often each one is sealed as "understood".

    Understander   knows her loan: the right choice and the right number
    One slip       gets the first answer wrong, then understands after it is explained
    Parrot         repeats the end of whatever Samjha just said
    Guesser        a random choice, and a random amount from the ones she has heard so far
    Yes-sayer      says "haan" to everything

  What the numbers show: by voice, a parrot or a yes-sayer never gets a number right (a parrot can
  repeat the right choice when it was said last). They pass only when the
  microphone can't make them out, the app shows pictures (as it must, so a mic is never held
  against her), and a fixed habit (always the last picture, always the first) lands on the right
  one: the guessing floor, about 3 in 100 in theory for a random tapper (scenario.test.ts).

  The honest limit: these are clean words typed into the check, not village speech through a
  microphone, and not real borrowers. Whether passing predicts paying on time is a pilot question.

  The rates are printed by `npx vitest run src/app/personas.test.ts` and are in the README; the
  bounds below hold them there, so a change that lets a guesser through fails here.
*/
import { describe, expect, it } from "vitest"
import { DEMO_LOAN, type Loan } from "@/lib/kfs"
import type { Profile } from "@/lib/profile"
import { SCENARIO_LINES } from "@/lib/scenario-lines"
import type { Question } from "@/lib/questions"
import type { Effect, Env, Event, FlowState } from "./machine"
import { drive, fresh, heard, makeEnv, saidIn, seeded } from "./harness"

const GRACE: Loan = { ...DEMO_LOAN, graceDays: 5 }
const mohana: Profile = { v: 1, archetype: "dairy", rhythm: "daily", good: 15000, bad: 9000, other: { kinds: ["chit"], monthly: 1000 }, lowMonths: [4, 5, 6] }
const SL = SCENARIO_LINES.hi

type Ctx = { s: FlowState; log: Effect[]; rnd: () => number; turn: number }
/** turn: how many answers she has given so far. When the microphone can't make her out, the app shows pictures: she taps the way she answers. */
type Persona = { name: string; choose: (c: Ctx) => Event; number: (c: Ctx, q: Question) => Event; tap: (c: Ctx, q: Question | null) => number }

const lastSaid = (log: Effect[]) => saidIn(log).at(-1) ?? ""
/** the amounts she has heard so far, as numbers */
const amountsHeard = (log: Effect[]) => [...new Set(saidIn(log).flatMap((t) => [...t.matchAll(/₹\s?([\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, "")))))]
const answerOf = (q: Question) => (typeof q.expected === "boolean" ? heard(q.expected ? "हाँ" : "नहीं") : heard(q.expected === 0 ? "कुछ नहीं" : String(q.expected)))
const current = (s: FlowState) => s.scen.list[s.scen.list.length - 1]
const rightChoice = (c: Ctx) => heard(SL.ordinal[current(c.s).answer])

/** the right tap: the right one of three, or the right picture */
const rightTap = (c: Ctx, q: Question | null) => (q ? q.choices.indexOf(q.expected) : current(c.s).answer)

export const PERSONAS: Persona[] = [
  { name: "Understander", choose: rightChoice, number: (_c, q) => answerOf(q), tap: rightTap },
  {
    name: "One slip",
    // her first answer is wrong; once it is explained, she has it
    choose: (c) => (c.turn === 0 ? heard(SL.ordinal[(current(c.s).answer + 1) % 3]) : rightChoice(c)),
    number: (c, q) => (c.turn === 0 && typeof q.expected === "number" ? heard(String(q.expected + 137)) : answerOf(q)),
    tap: (c, q) => (c.turn === 0 ? (rightTap(c, q) + 1) % (q ? q.choices.length : 3) : rightTap(c, q)),
  },
  {
    name: "Parrot",
    // the last few words she heard, said back; shown pictures, the last one she was shown
    choose: (c) => heard(lastSaid(c.log).split(/\s+/).slice(-5).join(" ")),
    number: (c) => heard(lastSaid(c.log).split(/\s+/).slice(-5).join(" ")),
    tap: (_c, q) => (q ? q.choices.length - 1 : 2),
  },
  {
    name: "Guesser",
    choose: (c) => heard(SL.ordinal[Math.floor(c.rnd() * 3)]),
    number: (c, q) => {
      if (typeof q.expected === "boolean") return heard(c.rnd() < 0.5 ? "हाँ" : "नहीं")
      const seen = [0, ...amountsHeard(c.log)]
      const n = seen[Math.floor(c.rnd() * seen.length)]
      return heard(n === 0 ? "कुछ नहीं" : String(n))
    },
    tap: (c, q) => Math.floor(c.rnd() * (q ? q.choices.length : 3)),
  },
  // "haan" to everything; shown pictures, she agrees with the first one
  { name: "Yes-sayer", choose: () => heard("हाँ"), number: () => heard("हाँ"), tap: () => 0 },
]

export type Outcome = "understood" | "officer" | "stuck"

/** One whole session for a persona, from the officer handing over to sealed or handed back. */
export function runPersona(p: Persona, seed: number, profile: Profile | null = mohana, loan: Loan = GRACE): { outcome: Outcome; s: FlowState; log: Effect[] } {
  const env: Env = makeEnv({ rnd: seeded(seed), canListen: true })
  const log: Effect[] = []
  let s = fresh(env)
  const go = (ev: Event) => (s = drive(s, ev, env, log))
  go({ type: "setLoan", loan })
  go({ type: "setLang", lang: "hi" })
  go({ type: "begin", profile })
  go({ type: "officerStepsAway" })
  go({ type: "borrowerStart" })
  go({ type: "consent", yes: true })
  go({ type: "alone", yes: true })
  if (s.phase === "profile") go({ type: "profileSkip" })
  // the persona's own dice, apart from the session's
  const rnd = seeded(seed * 7919 + 1)
  let turn = 0
  for (let n = 0; n < 80; n++) {
    const c: Ctx = { s, log, rnd, turn }
    const before = s.phase
    if (s.phase === "sealed") return { outcome: "understood", s, log }
    if (s.phase === "handback") return { outcome: "officer", s, log }
    if (s.phase === "explain") go({ type: "nextCard" })
    else if (s.phase === "choose") {
      const tries = s.scen.results.length
      // twice not made out, the three tiles wait for her tap
      if (s.hearFails >= 2) go({ type: "choose", option: p.tap(c, null) })
      else go(p.choose(c))
      // a choice that was heard and graded is an answer given
      if (s.phase !== "choose" || s.scen.results.length !== tries) turn++
    } else if (s.phase === "ask" && s.q) {
      go(p.number(c, s.q))
      if (s.phase !== "ask") turn++
    } else if (s.phase === "confirm") go(heard("हाँ"))
    else if (s.phase === "pictures" && s.q) {
      go({ type: "picture", choice: s.q.choices[p.tap(c, s.q)] })
      turn++
    } else break
    if (s.phase === before && n > 75) break
  }
  return { outcome: s.phase === "sealed" ? "understood" : s.phase === "handback" ? "officer" : "stuck", s, log }
}

const N = 300
function rates(p: Persona, profile: Profile | null = mohana) {
  const out = { understood: 0, officer: 0, stuck: 0 }
  for (let i = 0; i < N; i++) out[runPersona(p, 1000 + i, profile).outcome]++
  return out
}
const pct = (k: number) => Math.round((100 * k) / N)

describe("fake borrowers through the real check (situations from her life, Hindi)", () => {
  const table = Object.fromEntries(PERSONAS.map((p) => [p.name, rates(p)]))
  // printed for the README
  console.log(
    `\n${N} sessions each:\n` +
      PERSONAS.map((p) => `  ${p.name.padEnd(13)} understood ${String(pct(table[p.name].understood)).padStart(3)}%   to the officer ${String(pct(table[p.name].officer)).padStart(3)}%   stuck ${table[p.name].stuck}`).join("\n"),
  )

  it("every session ends: sealed or handed to the officer, never stuck", () => {
    for (const p of PERSONAS) expect(table[p.name].stuck, p.name).toBe(0)
  })

  it("someone who knows her loan is sealed every time", () => {
    expect(table.Understander.understood).toBe(N)
  })

  it("one wrong answer, explained, doesn't fail her: most who then understand are still sealed", () => {
    expect(table["One slip"].understood / N).toBeGreaterThan(0.9)
  })

  it("a parrot, a guesser and a yes-sayer pass only at the guessing floor (a few in 100)", () => {
    for (const name of ["Parrot", "Guesser", "Yes-sayer"]) expect(table[name].understood / N, name).toBeLessThan(0.06)
  })

  it("by voice a parrot or a yes-sayer never gets a number right: every number they got right was a tapped picture", () => {
    for (const name of ["Parrot", "Yes-sayer"]) {
      const p = PERSONAS.find((x) => x.name === name)!
      for (let i = 0; i < 60; i++) {
        const { s } = runPersona(p, 1000 + i)
        const rightByVoice = Object.values(s.facts).flatMap((f) => f.attempts).filter((a) => a.ok && a.via === "voice" && a.value !== null)
        expect(rightByVoice, `${name} seed ${1000 + i}`).toEqual([])
      }
    }
  })
})

describe("fake borrowers through the five quick questions (no profile)", () => {
  const table = Object.fromEntries(PERSONAS.map((p) => [p.name, rates(p, null)]))
  console.log(`\n${N} sessions each, five quick questions:\n` + PERSONAS.map((p) => `  ${p.name.padEnd(13)} understood ${String(pct(table[p.name].understood)).padStart(3)}%   to the officer ${String(pct(table[p.name].officer)).padStart(3)}%   stuck ${table[p.name].stuck}`).join("\n"))

  it("every session ends, the one who knows her loan is sealed, and the others almost never are", () => {
    for (const p of PERSONAS) expect(table[p.name].stuck, p.name).toBe(0)
    expect(table.Understander.understood).toBe(N)
    for (const name of ["Parrot", "Guesser", "Yes-sayer"]) expect(table[name].understood / N, name).toBeLessThan(0.06)
  })
})
