/*
  The firewall between her support data and the lender, proved on the real payload: a whole session
  with her profile, her units and Sarathi's sums is built the way the phone builds it, and not one
  of their fields or numbers reaches what the lender is sent.
*/
import { describe, expect, it } from "vitest"
import { drive, fresh, heard, makeEnv } from "@/app/harness"
import { payloadOf, recordOf, type Event, type FlowState } from "@/app/machine"
import { normalizeSession, stats, MIN_COHORT as SERVER_MIN_COHORT } from "../../server/index.mjs"
import { cohortSafe, keysIn, lenderSession, LENDER_CHECKS_FIELDS, LENDER_SESSION_FIELDS, MIN_COHORT, SUPPORT_FIELDS } from "./domains"
import type { SessionPayload } from "./sync"

const env = makeEnv()
const run = (s: FlowState, events: Event[]) => events.reduce((x, ev) => drive(x, ev, env, []), s)

/** Sunita in Hindi: her four answers by voice, her yes, every situation right, then Sarathi's five questions. */
function sunitaAfterSarathi() {
  let s = run(fresh(env), [{ type: "setLang", lang: "hi" }, { type: "begin" }, { type: "officerStepsAway" }, { type: "borrowerStart" }, { type: "consent", yes: true }, { type: "alone", yes: true }])
  s = run(s, [heard("मैं दूध बेचती हूँ"), heard("रोज़ आता है, गर्मी में कम"), heard("अच्छे महीने में पंद्रह हज़ार, मुश्किल महीने में नौ हज़ार"), heard("चिट फंड में हर महीने एक हज़ार"), heard("हाँ")])
  // each card comes just before the situation that needs it, and those left at the end
  for (let g = 0; (s.phase === "explain" || s.phase === "choose" || s.phase === "pictures") && g < 30; g++) {
    const sc = s.scen.list[s.scen.list.length - 1]
    s = run(s, [s.phase === "explain" ? { type: "nextCard" } : s.phase === "choose" ? { type: "choose", option: sc.answer } : { type: "picture", choice: s.q!.expected }])
  }
  expect(s.phase).toBe("sealed")
  s = run(s, [heard("पैसा दे दूँ?"), heard("सत्रह सौ"), heard("पाँच सौ"), heard("तीन हज़ार"), heard("छह दिन में"), heard("तीन दिन")])
  expect(s.sarathi?.step).not.toBe("cash")
  return s
}

/** Every amount and word of hers that must stay on her side. */
const HERS = [/\b15000\b/, /\b9000\b/, /\b1700\b/, /\b3000\b/, /dairy/, /chit/, /"daily"/]

describe("the three domains", () => {
  it("the lender's fields and her support fields never overlap", () => {
    for (const k of [...LENDER_SESSION_FIELDS, ...LENDER_CHECKS_FIELDS]) expect(SUPPORT_FIELDS as readonly string[]).not.toContain(k)
  })

  it("the server's minimum group size is the same as the phone's", () => {
    expect(SERVER_MIN_COHORT).toBe(MIN_COHORT)
    expect(MIN_COHORT).toBeGreaterThanOrEqual(5)
  })
})

describe("what the lender is sent", () => {
  it("has no field of hers, at any depth, after her profile and Sarathi", () => {
    const s = sunitaAfterSarathi()
    const p = payloadOf(s, "sealed", "kfs0", env.now, "browser")
    expect([...keysIn(p)].filter((k) => (SUPPORT_FIELDS as readonly string[]).includes(k))).toEqual([])
    expect(HERS.filter((re) => re.test(JSON.stringify(p)))).toEqual([])
  })

  it("has no affordability: no level, no share of her income, not whether she has other loans", () => {
    const p = payloadOf(sunitaAfterSarathi(), "sealed", "kfs0", env.now, "browser")
    expect(Object.keys(p.checks ?? {}).sort()).toEqual([...LENDER_CHECKS_FIELDS].sort())
    expect(JSON.stringify(p)).not.toMatch(/afford|share|otherLoans|income/)
  })

  it("does not carry what she asked Sakhi: her questions are hers", () => {
    const p = payloadOf(sunitaAfterSarathi(), "sealed", "kfs0", env.now, "browser") as Record<string, unknown>
    expect(p.asked).toBeUndefined()
  })

  it("the sealed record has none of it either", () => {
    const r = recordOf(sunitaAfterSarathi(), "kfs0", env.now)
    expect([...keysIn(r)].filter((k) => (SUPPORT_FIELDS as readonly string[]).includes(k))).toEqual([])
    expect(HERS.filter((re) => re.test(JSON.stringify(r)))).toEqual([])
  })
})

describe("lenderSession: the allowlist on the phone", () => {
  const base = () => payloadOf(sunitaAfterSarathi(), "sealed", "kfs0", env.now, "browser")

  it("drops anything not on the list, at every level", () => {
    const p = base()
    const dirty = {
      ...p,
      profile: { archetype: "dairy", good: 15000 },
      sarathi: { cash: 1700 },
      units: { kishtDays: 10 },
      checks: { ...p.checks!, afford: { level: "over", share: 0.6, otherLoans: true }, income: 9000 },
      facts: p.facts.map((f) => ({ ...f, money: 9000 })),
      scenarios: (p.scenarios ?? []).map((x) => ({ ...x, shock: "animalSick", archetype: "dairy" })),
    } as unknown as SessionPayload
    const clean = lenderSession(dirty)
    expect([...keysIn(clean)].filter((k) => (SUPPORT_FIELDS as readonly string[]).includes(k) || k === "shock")).toEqual([])
    expect(HERS.filter((re) => re.test(JSON.stringify(clean)))).toEqual([])
  })

  it("keeps everything the lender is meant to have", () => {
    const p = base()
    expect(lenderSession(p)).toEqual(p)
  })
})

describe("the lender's server, a second allowlist", () => {
  it("drops her fields if they arrive anyway, and keeps no affordability", () => {
    const p = payloadOf(sunitaAfterSarathi(), "sealed", "kfs0", env.now, "browser")
    const wrong = { ...p, profile: { archetype: "dairy", good: 15000 }, asked: ["missPayment"], checks: { ...p.checks, afford: { level: "over", share: 0.6, otherLoans: true } } }
    const e = normalizeSession(wrong)
    expect(e.asked).toBeUndefined()
    expect(e.checks.afford).toBeUndefined()
    expect(HERS.filter((re) => re.test(JSON.stringify(e)))).toEqual([])
  })

  it("never flags a session for what she earns", () => {
    const p = payloadOf(sunitaAfterSarathi(), "sealed", "kfs0", env.now, "browser")
    const e = normalizeSession({ ...p, checks: { ...p.checks, afford: { level: "over", share: 0.9, otherLoans: true } } })
    expect(e.flags ?? []).not.toContain("over-half-income")
    expect(JSON.stringify(stats([e]))).not.toMatch(/afford/)
  })
})

describe("groups too small to show", () => {
  it("hides every group under the minimum, and says how many were hidden", () => {
    const rows = [
      { key: "dairy", n: 12 },
      { key: "tailoring", n: 4 },
      { key: "kirana", n: 1 },
      { key: "vendor", n: MIN_COHORT },
    ]
    const { shown, hidden } = cohortSafe(rows)
    expect(shown.map((r) => r.key)).toEqual(["dairy", "vendor"])
    expect(hidden).toBe(2)
  })

  it("the lender's totals by kind of work hide a kind with fewer than the minimum", () => {
    const real = { dairy: { sessions: 12, sealed: 9 }, tailoring: { sessions: 2, sealed: 1 } }
    const st = stats([], false, { tally: real })
    expect(st.byArchetype.map((r: { archetype: string }) => r.archetype)).toEqual(["dairy"])
    expect(st.byArchetypeHidden).toBe(1)
  })
})
