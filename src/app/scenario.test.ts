/*
  The scenario check inside a whole session: situations from her own life, a choice of three and
  then a number, two right in a row to seal, three at most, then the officer. No mocks: the
  machine is driven the way the browser drives it.
*/
import { describe, expect, it } from "vitest"
import { DEMO_LOAN, FACTS, terms, type Loan } from "@/lib/kfs"
import type { Lang } from "@/lib/numbers"
import type { Profile } from "@/lib/profile"
import { PACKS } from "@/lib/i18n"
import { CHECK_LINES } from "@/lib/checks-lines"
import { SCENARIO_LINES, numberAsk, numberWhy, otherLine, sarathiLine, simplerStory, storyOf, whyLine } from "@/lib/scenario-lines"
import { daysToDueDay } from "@/lib/sarathi"
import { SHOCKS, TEMPLATE_VERSION, type Scenario, type ScenarioLang } from "@/lib/scenarios"
import { COVER_FACTS as SERVER_COVER, normalizeSession, stats } from "../../server/index.mjs"
import { factsForOfficer, listenPlan, payloadOf, type Effect, type Env, type Event, type FlowState } from "./machine"
import { drive, fresh, heard, makeEnv, saidIn, seeded } from "./harness"

const SL = SCENARIO_LINES
/** the demo loan with five grace days, so all three answers can be right */
const GRACE: Loan = { ...DEMO_LOAN, graceDays: 5 }
const mohana: Profile = { v: 1, archetype: "dairy", rhythm: "daily", good: 15000, bad: 9000, other: { kinds: ["chit"], monthly: 1000 }, lowMonths: [4, 5, 6] }

type Opts = { lang?: Lang; profile?: Profile | null; tap?: boolean; seed?: number; loan?: Loan }

/** The officer hands over; she says yes to listening (or no: pictures only) and hears all five cards. The check comes next. */
function toCheck(o: Opts = {}, log: Effect[] = []): { s: FlowState; env: Env } {
  const env = makeEnv({ rnd: seeded(o.seed ?? 42), canListen: !o.tap })
  let s = fresh(env)
  const go = (ev: Event) => (s = drive(s, ev, env, log))
  go({ type: "setLoan", loan: o.loan ?? GRACE })
  go({ type: "setLang", lang: o.lang ?? "hi" })
  go({ type: "begin", profile: o.profile === undefined ? mohana : o.profile })
  go({ type: "officerStepsAway" })
  go({ type: "borrowerStart" })
  go({ type: "consent", yes: !o.tap })
  go({ type: "alone", yes: true })
  if (s.phase === "profile") go({ type: "profileSkip" })
  while (s.phase === "explain") go({ type: "nextCard" })
  return { s, env }
}

/** The first seed whose session starts with a situation like this one. */
function findCheck(pred: (sc: Scenario, s: FlowState) => boolean, o: Opts = {}) {
  for (let seed = 1; seed < 400; seed++) {
    const got = toCheck({ ...o, seed })
    if (got.s.phase === "choose" && pred(cur(got.s), got.s)) return got
  }
  throw new Error("no seed gives that situation")
}

const cur = (s: FlowState) => s.scen.list[s.scen.list.length - 1]
const said = saidIn
const last = (log: Effect[]) => said(log)[said(log).length - 1]
const NOTHING: Record<ScenarioLang, string> = { hi: "कुछ नहीं", mr: "काही नाही", ta: "ஒன்றும் இல்லை", kn: "ಏನೂ ಇಲ್ಲ", en: "nothing" }
/** Her number, said aloud: "nothing" for zero. */
const sayNumber = (lang: ScenarioLang, n: number) => heard(n === 0 ? NOTHING[lang] : String(n))
const ordinal = (lang: ScenarioLang, i: number) => heard(SL[lang].ordinal[i])
const wrongOf = (sc: Scenario) => (sc.answer + 1) % 3

/** Cards come just before the situation that needs them, and the ones no situation needed at the end: she goes on through each. */
function onward(s: FlowState, env: Env, log: Effect[] = []) {
  while (s.phase === "explain") s = drive(s, { type: "nextCard" }, env, log)
  // before her seal, the money in hand as a choice from her life (life.ts): answered right
  if (s.q?.life && s.phase === "ask") s = onward(drive(s, sayNumber(s.lang as ScenarioLang, s.q.expected as number), env, log), env, log)
  else if (s.q?.life && s.phase === "pictures") s = onward(drive(s, { type: "picture", choice: s.q.expected }, env, log), env, log)
  return s
}

/** The right choice and the right number, by voice. */
function rightByVoice(s: FlowState, env: Env, lang: ScenarioLang = "hi", log: Effect[] = []) {
  s = drive(s, ordinal(lang, cur(s).answer), env, log)
  return onward(drive(s, sayNumber(lang, s.q!.expected as number), env, log), env, log)
}

/** By taps: the choice right or wrong, then (if right) the number right or wrong. */
function byTaps(s: FlowState, env: Env, choiceOk: boolean, numberOk: boolean, log: Effect[] = []) {
  const sc = cur(s)
  s = drive(s, { type: "choose", option: choiceOk ? sc.answer : wrongOf(sc) }, env, log)
  if (!choiceOk) return onward(s, env, log)
  const q = s.q!
  return onward(drive(s, { type: "picture", choice: numberOk ? q.expected : q.choices.find((c) => c !== q.expected)! }, env, log), env, log)
}

describe("the check is situations from her own life", () => {
  it("with her life profile, in her language, the five questions become situations from her work", () => {
    const log: Effect[] = []
    const { s } = toCheck({}, log)
    expect(s.mode).toBe("scenario")
    expect(s.phase).toBe("choose")
    expect(s.q).toBeNull()
    expect(SHOCKS.dairy).toContain(cur(s).shock)
    expect(said(log)).toContain(SL.hi.intro)
    expect(last(log)).toBe(storyOf(cur(s), s.t, "hi"))
  })

  it("without a profile, or in a language without situations, the five questions as before", () => {
    for (const o of [{ profile: null }, { lang: "bn" as Lang }, { lang: "te" as Lang, profile: null }]) {
      const { s } = toCheck(o)
      expect(s.mode).toBe("recall")
      expect(["ask", "pictures"]).toContain(s.phase)
      expect(s.q!.scenario).toBeUndefined()
    }
  })

  it("the late-fee card tells her the grace days and to tell the officer early, before she is asked", () => {
    const explain = PACKS.hi.facts(terms(GRACE)).lateFee.explain
    const log: Effect[] = []
    toCheck({}, log)
    const card = said(log).find((x) => x.startsWith(explain))!
    expect(card).toContain(SL.hi.graceCard(5))
    expect(card).toContain(SL.hi.callCard)
    // the five questions: the card as it always was
    const log2: Effect[] = []
    toCheck({ profile: null }, log2)
    expect(said(log2).find((x) => x.startsWith(explain))).toBe(explain)
  })

  it("her voice is kept on the choice too, with her yes", () => {
    const { s } = toCheck()
    expect(s.phase).toBe("choose")
    expect(listenPlan({ ...s, consent: { voice: true, keepAudio: true } }, true).record).toBe(true)
  })
})

describe("two right in a row seal it; three at most", () => {
  it("two right in a row: sealed, the situations in the record, and nothing of her life", () => {
    let { s, env } = toCheck()
    const log: Effect[] = []
    s = drive(s, ordinal("hi", cur(s).answer), env, log)
    expect(s.phase).toBe("ask")
    expect(last(log)).toBe(`${SL.hi.right} ${numberAsk(s.q!, s.t, "hi")}`)
    s = drive(s, sayNumber("hi", s.q!.expected as number), env, log)
    expect(s.scen.results).toEqual([expect.objectContaining({ choiceOk: true, numberOk: true, ok: true })])
    s = onward(s, env, log)
    expect(s.phase).toBe("choose")
    s = rightByVoice(s, env)
    expect(s.phase).toBe("sealed")
    expect(s.scen.list).toHaveLength(2)

    const r = s.record!
    expect(r.sc).toEqual(s.scen.list.map((x) => ({ l: x.light, f: x.fact, c: 1, n: 1, ok: 1 })))
    // never asked: explained, not failed (a choice is kept on the card it is about, a number on its own);
    // the money in hand is asked once, as the choice from her life before the seal (life.ts)
    const asked = new Set<string>([...s.scen.list.map((x) => CARD_OF[x.tests.choice[0]]), ...s.scen.list.map((x) => x.fact), "inHand"])
    for (const f of r.facts) expect(f.n > 0).toBe(asked.has(f.f))
    expect(r.facts.find((f) => f.f === "inHand")).toMatchObject({ ok: 1, n: 1 })

    const p = payloadOf(s, "sealed", "kfs0", env.now, "browser")
    expect(p.mode).toBe("scenario")
    expect(p.scenarios).toHaveLength(2)
    // the loan facts it tested and showed, the rule, the template version and review state: no story, nothing of her work
    expect(Object.keys(p.scenarios![0]).sort()).toEqual(["choiceOk", "fact", "light", "ms", "numberOk", "ok", "review", "rule", "shown", "tests", "v"])
    const text = JSON.stringify(p) + JSON.stringify(r)
    for (const w of ["dairy", "animalSick", "milkDrop", "illness", "shock", "archetype", "rhythm", "lowMonths", "chit"]) expect(text).not.toContain(w)
  })

  it("a slip and a recovery still seals: wrong, right, right", () => {
    let { s, env } = toCheck({ tap: true })
    s = byTaps(s, env, true, false)
    s = byTaps(s, env, true, true)
    expect(s.phase).toBe("choose")
    s = byTaps(s, env, true, true)
    expect(s.phase).toBe("sealed")
    expect(s.record!.sc!.map((x) => x.ok)).toEqual([0, 1, 1])
  })

  it("three at most: one right in three goes back to the officer, with what she missed marked", () => {
    let { s, env } = toCheck({ tap: true })
    const log: Effect[] = []
    s = byTaps(s, env, true, true, log)
    s = byTaps(s, env, true, false, log)
    const missed = s.scen.list[1].fact
    s = byTaps(s, env, false, false, log)
    expect(s.phase).toBe("handback")
    expect(s.scen.results.map((r) => r.ok)).toEqual([true, false, false])
    expect(s.scen.list[2].fact).toBe(missed)
    expect(s.facts[missed].status).toBe("help")
    expect(s.facts.lateFee.status).toBe("help")
    expect(s.facts.inHand).toMatchObject({ tries: 0, status: "pending" })
    expect(log.some((e) => e.kind === "post" && e.outcome === "handback")).toBe(true)
  })

  it("one right in three goes back to the officer even if it showed what she missed: she explains each fact missed, and those are asked again", () => {
    for (let seed = 1; seed < 400; seed++) {
      let { s, env } = toCheck({ tap: true, seed })
      s = byTaps(s, env, false, false)
      s = byTaps(s, env, false, false)
      if (s.phase !== "choose") continue
      s = byTaps(s, env, true, true)
      const missed = Object.keys(s.scen.cover.misses) as CoverFact[]
      if (s.phase !== "handback" || !missed.every((f) => s.scen.cover.shown.includes(f))) continue
      for (const f of missed) expect(factsForOfficer(s)).toContain(CARD_OF[f])
      s = drive(s, { type: "officerRetry" }, env)
      expect(s.order.length).toBeGreaterThan(0)
      s = drive(s, { type: "borrowerStart" }, env)
      expect(s.phase).toBe("pictures")
      return
    }
    throw new Error("no seed gives one right in three that showed what she missed")
  })

  it("a random tapper seals fewer than 5 sessions in 100", () => {
    const N = 1200
    let sealed = 0
    for (let i = 0; i < N; i++) {
      const tap = seeded(9000 + i)
      let { s, env } = toCheck({ tap: true, seed: 1 + i })
      for (let n = 0; n < 24 && (s.phase === "choose" || s.phase === "pictures" || s.phase === "explain"); n++) {
        if (s.phase === "explain") s = drive(s, { type: "nextCard" }, env)
        else if (s.phase === "choose") s = drive(s, { type: "choose", option: Math.floor(tap() * 3) }, env)
        else s = drive(s, { type: "picture", choice: s.q!.choices[Math.floor(tap() * s.q!.choices.length)] }, env)
      }
      expect(["sealed", "handback"]).toContain(s.phase)
      if (s.phase === "sealed") sealed++
    }
    // in theory p²(3 − 2p) with p = 1/9: about 3.4 in 100
    expect(sealed / N).toBeLessThan(0.05)
    expect(sealed / N).toBeGreaterThan(0.01)
  })

  it("after the officer explains, she is asked again only what she missed, and then it seals", () => {
    let { s, env } = toCheck({ tap: true })
    s = byTaps(s, env, true, true)
    s = byTaps(s, env, true, false)
    s = byTaps(s, env, false, false)
    const missed = FACTS.filter((f) => s.facts[f].status === "help")
    s = drive(s, { type: "officerRetry" }, env)
    expect([...s.order].sort()).toEqual([...missed].sort())
    expect(s.order).not.toContain("inHand")
    s = drive(s, { type: "borrowerStart" }, env)
    for (let n = 0; n < 6 && s.phase === "pictures"; n++) s = drive(s, { type: "picture", choice: s.q!.expected }, env)
    s = onward(s, env)
    expect(s.phase).toBe("sealed")
    for (const f of s.record!.facts.filter((x) => missed.includes(x.f))) expect(f).toMatchObject({ ok: 1, h: 1 })
  })
})

describe("what she hears after each answer", () => {
  it("a wrong choice: the right one and why; no number; a new trouble next, and what she missed comes back before the end", () => {
    let { s, env } = toCheck()
    const sc1 = cur(s)
    const missed = sc1.tests.choice[0]
    const log: Effect[] = []
    s = drive(s, ordinal("hi", wrongOf(sc1)), env, log)
    expect(said(log)[0]).toContain(SL.hi.rightWas(SL.hi.ordinal[sc1.answer], SL.hi.action[sc1.options[sc1.answer]]))
    expect(said(log)[0]).toContain(whyLine(sc1, s.t, "hi"))
    expect(s.scen.results[0]).toMatchObject({ choiceOk: false, numberOk: null, ok: false })
    expect(s.facts[CARD_OF[missed]].attempts.map((a) => a.ok)).toEqual([false])
    expect(s.scen.cover.misses).toEqual({ [missed]: 1 })
    s = onward(s, env)
    expect(s.phase).toBe("choose")
    const sc2 = cur(s)
    expect(sc2.shock).not.toBe(sc1.shock)
    expect(sc2.light).not.toBe(sc1.light)
    for (let n = 0; n < 3 && s.phase === "choose"; n++) s = rightByVoice(s, env)
    expect(s.scen.list.slice(1).some((x) => testsOf(x).includes(missed))).toBe(true)
    expect(s.phase).toBe("sealed")
  })

  it("a wrong-looking number is read back first; a wrong one gets the right amount, and the fact she missed comes back next", () => {
    let { s, env } = toCheck()
    s = drive(s, ordinal("hi", cur(s).answer), env)
    const q = s.q!
    const sc1 = cur(s)
    const wrong = q.choices.find((c) => c !== q.expected) as number
    const log: Effect[] = []
    s = drive(s, sayNumber("hi", wrong), env, log)
    expect(s.phase).toBe("confirm")
    expect(last(log)).toBe(PACKS.hi.say.confirm(wrong))
    s = drive(s, heard("हाँ"), env, log)
    expect(said(log)).toContain(`${PACKS.hi.say.wrong} ${numberWhy(sc1, q, s.t, "hi")}`)
    expect(s.scen.results[0]).toMatchObject({ choiceOk: true, numberOk: false, ok: false })
    s = onward(s, env)
    expect(cur(s).id).not.toBe(sc1.id)
    expect(testsOf(cur(s))).toContain(sc1.tests.number[0])
  })

  it("inside the grace days, 'nothing extra' is the right answer, said as words", () => {
    let { s, env } = findCheck((sc, st) => st.mode === "scenario" && sc.fact === "lateFee" && sc.late! <= 5)
    s = drive(s, ordinal("hi", cur(s).answer), env)
    expect(s.q!.expected).toBe(0)
    s = drive(s, heard("नहीं, कुछ ज़्यादा नहीं"), env)
    expect(s.scen.results[0]).toMatchObject({ numberOk: true, ok: true })
  })

  it("amber: when the money comes inside the grace days, waiting is right, said in her own words", () => {
    let { s, env } = findCheck((sc) => sc.light === "amber")
    expect(cur(s).options[cur(s).answer]).toBe("wait")
    s = drive(s, heard("पैसा आने पर किश्त दूंगी"), env)
    expect(s.phase).toBe("ask")
    expect(s.facts.lateFee.attempts[0]).toMatchObject({ ok: true, via: "voice" })
  })

  it("red: telling the officer, said in her own words, is the choice it names", () => {
    let { s, env } = findCheck((sc) => sc.light === "red")
    s = drive(s, heard("अफ़सर को बताऊँगी"), env)
    expect(s.phase).toBe("ask")
    expect(s.facts.lateFee.attempts[0].ok).toBe(true)
  })
})

describe("her words count, the mic's mistakes don't", () => {
  it("in five languages: her choice is heard, then the number is asked in her language", () => {
    for (const lang of ["hi", "mr", "ta", "kn", "en"] as ScenarioLang[]) {
      let { s, env } = toCheck({ lang })
      expect(s.phase).toBe("choose")
      const log: Effect[] = []
      s = drive(s, ordinal(lang, cur(s).answer), env, log)
      expect(s.phase).toBe("ask")
      expect(last(log)).toBe(`${SL[lang].right} ${numberAsk(s.q!, s.t, lang)}`)
      s = drive(s, sayNumber(lang, s.q!.expected as number), env)
      expect(s.scen.results[0].ok).toBe(true)
    }
  })

  it("the mic not making her out never counts against her", () => {
    let { s, env } = toCheck()
    const log: Effect[] = []
    s = drive(s, heard("हम्म"), env, log)
    expect(s.phase).toBe("choose")
    expect(s.facts.lateFee.tries).toBe(0)
    expect(s.facts.lateFee.unclear).toBe(1)
    expect(last(log)).toBe(SL.hi.sayChoice)
    s = drive(s, ordinal("hi", cur(s).answer), env)
    const f = s.q!.fact
    const tries = s.facts[f].tries
    s = drive(s, heard("हम्म"), env)
    expect(s.facts[f].tries).toBe(tries)
    expect(s.scen.results).toHaveLength(0)
  })

  it("'samajh nahi aaya': the situation again with the sums done, once; the second time, the officer", () => {
    let { s, env } = toCheck()
    const log: Effect[] = []
    s = drive(s, heard("समझ नहीं आया"), env, log)
    expect(last(log)).toBe(`${CHECK_LINES.hi.notSure} ${simplerStory(cur(s), s.t, "hi")}`)
    expect(s.phase).toBe("choose")
    expect(s.facts.lateFee.tries).toBe(0)
    s = drive(s, heard("समझ नहीं आया"), env, log)
    expect(s.phase).toBe("handback")
    expect(s.facts.lateFee.status).toBe("help")
    expect(log.some((e) => e.kind === "post" && e.outcome === "handback")).toBe(true)
  })

  it("she asks for the officer: noted, never wrong, and the officer takes over", () => {
    let { s, env } = toCheck()
    s = drive(s, { type: "needHelp" }, env)
    expect(s.phase).toBe("handback")
    expect(s.facts.lateFee).toMatchObject({ status: "help", askedOfficer: true, tries: 0 })
  })

  it("another language with situations tells the same one again; a language without them goes to the five questions", () => {
    let { s, env } = toCheck()
    const id = cur(s).id
    const log: Effect[] = []
    s = drive(s, { type: "setLang", lang: "mr" }, env, log)
    expect(cur(s).id).toBe(id)
    expect(last(log)).toBe(storyOf(cur(s), s.t, "mr"))
    s = drive(s, { type: "setLang", lang: "bn" }, env)
    expect(s.mode).toBe("recall")
    expect(["ask", "pictures"]).toContain(s.phase)
    expect(s.q!.scenario).toBeUndefined()
  })

  it("every session is different, and every situation after a miss is new", () => {
    const a = cur(toCheck({ seed: 1 }).s)
    const b = cur(toCheck({ seed: 2 }).s)
    expect(JSON.stringify([a.shock, a.snap, a.options])).not.toBe(JSON.stringify([b.shock, b.snap, b.options]))
    let { s, env } = toCheck({ tap: true })
    s = byTaps(s, env, false, false)
    s = byTaps(s, env, true, false)
    expect(new Set(s.scen.list.map((x) => x.shock)).size).toBe(3)
  })
})

describe("the lender's server", () => {
  function sealedPayload() {
    let { s, env } = toCheck()
    s = rightByVoice(s, env)
    s = rightByVoice(s, env)
    return payloadOf(s, "sealed", "kfs0", env.now, "browser")
  }

  it("keeps a scenario session sealed with the facts she wasn't asked; a missed one sends it back", () => {
    const p = sealedPayload()
    const e = normalizeSession(p)
    expect(e.outcome).toBe("sealed")
    expect(e.mode).toBe("scenario")
    expect(e.scenarios).toEqual(p.scenarios)
    const asked = p.facts.find((f) => f.tries > 0 && f.passed)!
    const bad = { ...p, facts: p.facts.map((f) => (f.f === asked.f ? { ...f, passed: false } : f)) }
    expect(normalizeSession(bad).outcome).toBe("handback")
    // the five questions: every fact must pass, as before
    expect(normalizeSession({ ...p, mode: "recall" }).outcome).toBe("handback")
  })

  it("each situation it gets says which facts it tested and her answers showed, the rule behind its number, the template version and the language's review status", () => {
    const p = sealedPayload()
    for (const x of p.scenarios!) {
      expect(Object.keys(x).sort()).toEqual(["choiceOk", "fact", "light", "ms", "numberOk", "ok", "review", "rule", "shown", "tests", "v"])
      expect(x).toMatchObject({ v: TEMPLATE_VERSION, review: "team" })
      expect(x.shown).toEqual(x.ok ? x.tests : [])
    }
    expect(normalizeSession(p).scenarios).toEqual(p.scenarios)
    // Marathi is machine-drafted: the session says so
    let { s, env } = toCheck({ lang: "mr" })
    s = rightByVoice(s, env, "mr")
    expect(payloadOf(s, "incomplete", "kfs0", env.now, "browser").scenarios![0].review).toBe("drafted")
  })

  it("keeps only known facts, rules and review states in them; anything else is dropped or read as not reviewed", () => {
    expect(SERVER_COVER).toEqual(COVER_FACTS)
    const p = sealedPayload()
    const junk = p.scenarios!.map((x) => ({ ...x, tests: ["lateFee", "dairy", "contact"], shown: ["income", "contact"], rule: "<b>", v: "9", review: "native" }))
    for (const x of normalizeSession({ ...p, scenarios: junk }).scenarios) {
      expect(x.tests).toEqual(["lateFee", "contact"])
      expect(x.shown).toEqual(["contact"])
      expect(x.rule).toBeNull()
      expect(x.v).toBe(0)
      expect(x.review).toBe("drafted")
    }
  })

  it("cleans what it is sent: known fields only, at most three situations", () => {
    const p = sealedPayload()
    const e = normalizeSession({ ...p, scenarios: [...p.scenarios!, ...p.scenarios!].map((x) => ({ ...x, shock: "animalSick", archetype: "dairy" })) })
    expect(e.scenarios.length).toBeLessThanOrEqual(3)
    expect(JSON.stringify(e)).not.toContain("dairy")
    expect(JSON.stringify(e)).not.toContain("animalSick")
  })

  it("counts on the dashboard only the facts she was asked", () => {
    const e = normalizeSession(sealedPayload())
    const st = stats([e])
    const unasked = e.facts.find((f: { tries: number }) => f.tries === 0)
    expect(unasked).toBeDefined()
    expect(st.perFact.find((x: { fact: string }) => x.fact === unasked.f).asked).toBe(0)
    // a fact that was only explained is never "open", never a gap the officer must coach
    const asked = e.facts.filter((f: { tries: number }) => f.tries > 0).length
    expect(st.recent[0]).toMatchObject({ open: 0, needsReview: false })
    expect(st.officers[0].facts).toBe(asked)
    expect(st.languages[0].firstTry).toBe(1)
    // sent back to the officer: only what she was asked and missed is a gap
    let { s, env } = toCheck({ tap: true })
    s = byTaps(s, env, true, true)
    s = byTaps(s, env, true, false)
    s = byTaps(s, env, false, false)
    const back = normalizeSession(payloadOf(s, "handback", "kfs0", env.now, "browser"))
    expect(stats([back]).unresolvedGaps).toBe(FACTS.filter((f) => s.facts[f].status === "help").length)
  })
})

describe("Sarathi after the seal: 'paisa de doon?'", () => {
  /** right, right: sealed in her language, with nothing missed */
  function sealed(o: Opts = {}) {
    let { s, env } = toCheck(o)
    const lang = (o.lang ?? "hi") as ScenarioLang
    s = rightByVoice(s, env, lang)
    s = rightByVoice(s, env, lang)
    expect(s.phase).toBe("sealed")
    return { s, env }
  }

  it("asks her numbers one at a time, then answers amber in one sentence; nothing about her money leaves the phone", () => {
    let { s, env } = sealed()
    const log: Effect[] = []
    const go = (ev: Event) => (s = drive(s, ev, env, log))
    go(heard("पैसा दे दूँ?"))
    expect(s.sarathi?.step).toBe("cash")
    expect(last(log)).toBe(`${SL.hi.sarathi.start} ${SL.hi.sarathi.ask.cash}`)
    go(heard("दो हज़ार"))
    expect(last(log)).toBe(`₹2,000। ${SL.hi.sarathi.ask.must}`)
    go(heard("पाँच सौ"))
    go(heard("तीन हज़ार"))
    expect(s.sarathi?.step).toBe("inDays")
    go(heard("छह दिन में"))
    // money she expects counts only if she is sure of it
    expect(s.sarathi?.step).toBe("sure")
    expect(last(log)).toBe(`6 दिन में। ${SL.hi.sarathi.ask.sure}`)
    go(heard("हाँ, पक्का आएगा"))
    // the officer entered no due day, so she is asked
    expect(s.sarathi?.step).toBe("due")
    expect(last(log)).toBe(`${SL.hi.sarathi.ui.sure}। ${SL.hi.sarathi.ask.due}`)
    go(heard("तीन दिन"))
    const d = s.sarathi!.decision!
    expect(d.light).toBe("amber")
    expect(last(log)).toBe(`3 दिन में। ${sarathiLine(d, s.t, "hi")}`)
    expect(s.phase).toBe("sealed")
    expect(log.some((e) => e.kind === "post" || e.kind === "support")).toBe(false)
  })

  it("red: the late fee, then the officer told only with her yes; another lender's charge only when she brings it up", () => {
    let { s, env } = sealed({ loan: { ...GRACE, dueDay: 10 } })
    const log: Effect[] = []
    const go = (ev: Event) => (s = drive(s, ev, env, log))
    go({ type: "sarathi" })
    go({ type: "sarathiSet", value: 1000 })
    go({ type: "sarathiSet", value: 500 })
    go({ type: "sarathiSet", value: 0 })
    // the officer entered the due day: she isn't asked it
    expect(s.sarathi!.draft.daysToDue).toBe(daysToDueDay(10, env.now))
    const d = s.sarathi!.decision!
    expect(d.light).toBe("red")
    // never asked about borrowing elsewhere: straight to whether to tell the officer
    expect(last(log)).toBe(`${SL.hi.sarathi.ui.none}। ${sarathiLine(d, s.t, "hi")} ${SL.hi.sarathi.handoffAsk}`)
    expect(said(log).some((l) => l.includes(SL.hi.sarathi.otherAsk))).toBe(false)
    expect(s.sarathi!.step).toBe("handoff")
    // she taps "someone is offering a loan": her figure, next to the late fee, then the same question
    go({ type: "sarathiCompare" })
    expect(s.sarathi!.step).toBe("other")
    expect(last(log)).toBe(SL.hi.sarathi.otherAsk)
    go(heard("पाँच सौ ज़्यादा लेगा"))
    expect(s.sarathi!.other).toBe(500)
    expect(last(log)).toBe(`${otherLine(250, 500, "hi")} ${SL.hi.sarathi.handoffAsk}`)
    go(heard("हाँ"))
    const sup = log.flatMap((e) => (e.kind === "support" ? [e] : []))
    expect(sup).toHaveLength(1)
    expect(Object.keys(sup[0].request).sort()).toEqual(["lang", "loanId", "reason", "sessionId"])
    expect(JSON.stringify(sup)).not.toMatch(/1000|500|2860/)
    expect(last(log)).toBe(SL.hi.sarathi.handoffYes)
    expect(log.some((e) => e.kind === "post")).toBe(false)
  })

  it("her no sends nothing", () => {
    let { s, env } = sealed({ loan: { ...GRACE, dueDay: 10 } })
    const log: Effect[] = []
    const go = (ev: Event) => (s = drive(s, ev, env, log))
    go({ type: "sarathi" })
    for (const v of [1000, 500, 0]) go({ type: "sarathiSet", value: v })
    expect(last(log).endsWith(SL.hi.sarathi.handoffAsk)).toBe(true)
    go(heard("नहीं"))
    expect(s.sarathi!.other).toBe(null)
    expect(log.some((e) => e.kind === "support")).toBe(false)
    expect(last(log)).toBe(SL.hi.sarathi.handoffNo)
    // after her no, she can still bring up another loan: compared, and nothing asked again
    go({ type: "sarathiCompare" })
    go({ type: "sarathiOther", value: 2000 })
    expect(last(log)).toBe(otherLine(250, 2000, "hi"))
    expect(s.sarathi!.step).toBe("done")
    expect(log.some((e) => e.kind === "support")).toBe(false)
  })

  it("money she isn't sure of isn't counted: Sarathi says so, and offers the officer; sure, the same numbers are amber", () => {
    const run = (answer: string) => {
      let { s, env } = sealed({ loan: { ...GRACE, dueDay: 10 } })
      const log: Effect[] = []
      const go = (ev: Event) => (s = drive(s, ev, env, log))
      go({ type: "sarathi" })
      for (const v of [2000, 500, 3000]) go({ type: "sarathiSet", value: v })
      go({ type: "sarathiSet", value: s.sarathi!.draft.daysToDue! + 2 })
      expect(s.sarathi!.step).toBe("sure")
      go(heard(answer))
      return { s, log }
    }
    const doubt = run("पता नहीं")
    expect(doubt.s.sarathi!.decision).toMatchObject({ light: "red", unsure: ["income"], notCounted: 3000 })
    expect(last(doubt.log)).toContain(SL.hi.sarathi.notSure("₹3,000"))
    expect(last(doubt.log).endsWith(SL.hi.sarathi.handoffAsk)).toBe(true)
    expect(run("पक्का").s.sarathi!.decision!.light).toBe("amber")
  })

  it("a number she can't mean is asked again, never answered with a light", () => {
    let { s, env } = sealed({ loan: { ...GRACE, dueDay: 10 } })
    const log: Effect[] = []
    const go = (ev: Event) => (s = drive(s, ev, env, log))
    go({ type: "sarathi" })
    go({ type: "sarathiSet", value: -500 })
    expect(s.sarathi!.step).toBe("cash")
    expect(s.sarathi!.draft.cash).toBe(null)
  })

  it("what she got wrong in the check comes back: one late-fee slip, and Sarathi says the late-fee rule even on a green day", () => {
    let { s, env } = toCheck({ loan: { ...GRACE, dueDay: 10 } })
    s = byTaps(s, env, false, false)
    s = rightByVoice(s, env)
    s = rightByVoice(s, env)
    expect(s.phase).toBe("sealed")
    const log: Effect[] = []
    const go = (ev: Event) => (s = drive(s, ev, env, log))
    go({ type: "sarathi" })
    for (const v of [9000, 0, 0]) go({ type: "sarathiSet", value: v })
    expect(s.sarathi!.decision!.light).toBe("green")
    expect(last(log)).toContain(SL.hi.late.after("₹250", 5))
    // and not after a check with nothing missed
    let b = sealed({ loan: { ...GRACE, dueDay: 10 } })
    const log2: Effect[] = []
    b.s = drive(b.s, { type: "sarathi" }, b.env, log2)
    for (const v of [9000, 0, 0]) b.s = drive(b.s, { type: "sarathiSet", value: v }, b.env, log2)
    expect(last(log2)).not.toContain("₹250")
  })

  it("she can change one number by tapping it; her other questions still get their answers", () => {
    let { s, env } = sealed({ loan: { ...GRACE, dueDay: 10 } })
    const log: Effect[] = []
    const go = (ev: Event) => (s = drive(s, ev, env, log))
    go({ type: "sarathi" })
    for (const v of [1000, 500, 0]) go({ type: "sarathiSet", value: v })
    expect(s.sarathi!.decision!.light).toBe("red")
    go({ type: "sarathiFix", step: "cash" })
    expect(s.sarathi!.step).toBe("cash")
    expect(s.sarathi!.decision).toBe(null)
    // changing the money coming asks again when it comes and whether it's sure
    go({ type: "sarathiSet", value: 1000 })
    go({ type: "sarathiFix", step: "incoming" })
    go({ type: "sarathiSet", value: 3000 })
    go({ type: "sarathiSet", value: 2 })
    expect(s.sarathi!.step).toBe("sure")
    go({ type: "sarathiSure", sure: true })
    expect(s.sarathi!.draft).toMatchObject({ incoming: 3000, incomingDaysAway: 2, sure: true })
    go({ type: "sarathiFix", step: "cash" })
    go({ type: "sarathiSet", value: 9000 })
    expect(s.sarathi!.decision!.light).toBe("green")
    go(heard("शिकायत कहाँ करूँ?"))
    expect(s.sarathi).toBe(null)
    expect(s.answer?.intent).toBe("complaint")
    go({ type: "sarathi" })
    go({ type: "sarathiClose" })
    expect(s.sarathi).toBe(null)
    expect(s.phase).toBe("sealed")
  })

  const ASK: Record<ScenarioLang, string> = { hi: "किश्त दे दूँ?", mr: "हप्ता भरू का?", ta: "தவணை கட்டலாமா?", kn: "ಕಂತು ಕಟ್ಟಲಾ?", en: "Should I pay now?" }
  for (const lang of ["hi", "mr", "ta", "kn", "en"] as ScenarioLang[])
    it(`${lang}: "should I pay?" starts Sarathi in her language`, () => {
      let { s, env } = sealed({ lang })
      const log: Effect[] = []
      s = drive(s, heard(ASK[lang]), env, log)
      expect(last(log)).toBe(`${SL[lang].sarathi.start} ${SL[lang].sarathi.ask.cash}`)
      s = drive(s, heard("2000"), env, log)
      expect(last(log)).toBe(`₹2,000${SL[lang].stop} ${SL[lang].sarathi.ask.must}`)
    })
})

// ---------------- the coverage engine in a whole session ----------------

import { CARD_OF, COVER_FACTS, requiredFacts, type CoverFact } from "@/lib/coverage"
import { liveStatusOf } from "./machine"

const testsOf = (sc: Scenario): CoverFact[] => [...new Set([...sc.tests.choice, ...sc.tests.number])]
const cardsOf = (sc: Scenario) => FACTS.filter((f) => testsOf(sc).some((c) => CARD_OF[c] === f))

describe("each fact explained just before the situation that tests it", () => {
  it("the first situation's cards, then what the situations are, then the situation: nothing else told yet", () => {
    const log: Effect[] = []
    const { s } = toCheck({}, log)
    const sc = cur(s)
    expect(s.phase).toBe("choose")
    expect([...s.disclosed].sort()).toEqual([...cardsOf(sc)].sort())
    const lines = said(log)
    const intro = lines.indexOf(SL.hi.intro)
    expect(intro).toBeGreaterThan(0)
    expect(lines.slice(intro + 1).some((l) => l.includes(storyOf(sc, s.t, "hi").slice(0, 20)))).toBe(true)
  })

  it("a later situation's new cards come right before it", () => {
    for (let seed = 1; seed < 60; seed++) {
      let { s, env } = toCheck({ seed })
      const before = [...s.disclosed]
      s = drive(s, ordinal("hi", cur(s).answer), env)
      s = drive(s, sayNumber("hi", s.q!.expected as number), env)
      if (s.phase !== "explain" || s.scen.cards?.then !== "scenario") continue
      const fresh = FACTS.filter((f) => !before.includes(f) && cardsOf(cur(s)).includes(f))
      expect(fresh).toContain(FACTS[s.explainIndex])
      s = onward(s, env)
      expect(s.phase).toBe("choose")
      return
    }
    throw new Error("no seed shows new cards before a second situation")
  })

  it("every fact on her paper is told before the seal: the cards no situation needed come at the end", () => {
    const log: Effect[] = []
    let { s, env } = toCheck({}, log)
    s = drive(s, ordinal("hi", cur(s).answer), env, log)
    s = drive(s, sayNumber("hi", s.q!.expected as number), env, log)
    s = onward(s, env, log)
    s = drive(s, ordinal("hi", cur(s).answer), env, log)
    s = drive(s, sayNumber("hi", s.q!.expected as number), env, log)
    expect(s.phase).toBe("explain")
    expect(last(log).startsWith(SL.hi.rest)).toBe(true)
    s = onward(s, env, log)
    expect(s.phase).toBe("sealed")
    expect([...s.disclosed].sort()).toEqual([...FACTS].sort())
  })

  it("back goes to the card she heard before, and on comes back to this one", () => {
    let { s, env } = toCheck({ tap: true })
    s = byTaps(s, env, true, true)
    s = byTaps(s, env, true, true)
    expect(s.phase).toBe("sealed")
    // the same session again, stopped at the cards left at the end
    ;({ s, env } = toCheck({ tap: true }))
    s = drive(s, { type: "choose", option: cur(s).answer }, env)
    s = drive(s, { type: "picture", choice: s.q!.expected }, env)
    s = onward(s, env)
    s = drive(s, { type: "choose", option: cur(s).answer }, env)
    s = drive(s, { type: "picture", choice: s.q!.expected }, env)
    expect(s.scen.cards?.then).toBe("finish")
    s = drive(s, { type: "nextCard" }, env)
    const here = FACTS[s.explainIndex]
    const before = s.disclosed[s.disclosed.indexOf(here) - 1]
    s = drive(s, { type: "prevCard" }, env)
    expect(FACTS[s.explainIndex]).toBe(before)
    s = drive(s, { type: "nextCard" }, env)
    expect(FACTS[s.explainIndex]).toBe(here)
    s = onward(s, env)
    expect(s.phase).toBe("sealed")
  })

  it("asking for the officer goes straight to the officer; the cards left are told after, before any seal", () => {
    let { s, env } = toCheck({ tap: true })
    s = drive(s, { type: "needHelp" }, env)
    expect(s.phase).toBe("handback")
    expect(s.disclosed.length).toBeLessThan(FACTS.length)
    s = drive(s, { type: "officerRetry" }, env)
    s = drive(s, { type: "borrowerStart" }, env)
    for (let n = 0; n < 6 && s.phase === "pictures"; n++) s = drive(s, { type: "picture", choice: s.q!.expected }, env)
    expect(s.phase).toBe("explain")
    s = onward(s, env)
    expect(s.phase).toBe("sealed")
    expect([...s.disclosed].sort()).toEqual([...FACTS].sort())
  })
})

describe("a choice and its number pass together", () => {
  it("a right choice with a wrong number: her choice's card is not marked understood", () => {
    let { s, env } = findCheck((sc) => sc.light === "green" && sc.fact !== "monthly", { tap: true })
    s = byTaps(s, env, true, false)
    expect(s.facts.monthly.attempts[0]).toMatchObject({ ok: true })
    expect(s.facts.monthly.status).not.toBe("passed")
    expect(s.scen.cover.shown).toEqual([])
  })

  it("both right: both cards are", () => {
    let { s, env } = findCheck((sc) => sc.light === "green" && sc.fact === "lateFee" && sc.late! > 5, { tap: true })
    s = byTaps(s, env, true, true)
    expect(s.facts.monthly.status).toBe("passed")
    expect(s.facts.lateFee.status).toBe("passed")
  })
})

describe("the officer's recap", () => {
  it("at the seal, the console is told the facts required for everyone that no situation showed, to go over in person, never as failed", () => {
    for (let seed = 1; seed < 300; seed++) {
      let { s, env } = toCheck({ tap: true, seed })
      s = byTaps(s, env, false, false)
      s = byTaps(s, env, false, false)
      for (let n = 0; n < 4 && s.phase === "choose"; n++) s = byTaps(s, env, true, true)
      if (s.phase !== "handback") continue
      // the officer explains what she missed; she gets those right, hears the cards left, and it seals
      s = drive(s, { type: "officerRetry" }, env)
      s = drive(s, { type: "borrowerStart" }, env)
      for (let n = 0; n < 6 && s.phase === "pictures"; n++) s = drive(s, { type: "picture", choice: s.q!.expected }, env)
      s = onward(s, env)
      if (s.phase !== "sealed") continue
      const recap = liveStatusOf(s).recap
      if (!recap.length) continue
      expect(liveStatusOf(s).status).toBe("passed")
      for (const f of recap) {
        expect(requiredFacts(s.t, null)).toContain(f)
        expect(s.scen.cover.shown).not.toContain(f)
      }
      return
    }
    throw new Error("no seed seals with a fact left to recap")
  })

  it("never names a fact required only for her kind of work: the officer isn't told it", () => {
    const salaried: Profile = { v: 1, archetype: "salaried", rhythm: "monthly", good: 20000, bad: 20000, other: { kinds: [], monthly: 0 }, lowMonths: [] }
    for (let seed = 1; seed < 80; seed++) {
      let { s, env } = toCheck({ tap: true, seed, profile: salaried })
      for (let n = 0; n < 4 && s.phase === "choose"; n++) s = byTaps(s, env, true, true)
      expect(liveStatusOf(s).recap).not.toContain("total")
    }
  })

  it("nothing to recap while she is still going, or when the officer is needed", () => {
    let { s, env } = toCheck({ tap: true })
    expect(liveStatusOf(s).recap).toEqual([])
    s = drive(s, { type: "needHelp" }, env)
    expect(liveStatusOf(s)).toMatchObject({ status: "needsYou", recap: [] })
  })
})

describe("stale terms", () => {
  it("the loan's terms change mid-check: she is told, everything starts again from the new terms, and nothing graded on the old ones counts", () => {
    const log: Effect[] = []
    let { s, env } = toCheck({}, log)
    s = drive(s, { type: "setLoan", loan: { ...GRACE, lateFee: 400 } }, env, log)
    s = drive(s, { type: "choose", option: cur(s).answer }, env, log)
    expect(said(log)).toContain(SL.hi.changed)
    expect(s.scen.results).toEqual([])
    expect(FACTS.every((f) => s.facts[f].status !== "passed")).toBe(true)
    s = onward(s, env, log)
    expect(s.phase).toBe("choose")
    expect(cur(s).source.fields.lateFee).toBe(400)
  })
})

describe("time and effort, measured apart", () => {
  it("her life's questions and the check are timed apart, and explanations said again are counted", () => {
    const env = makeEnv({ rnd: seeded(7), canListen: false })
    let s = fresh(env)
    const go = (ev: Event) => (s = drive(s, ev, env))
    go({ type: "setLoan", loan: GRACE })
    go({ type: "setLang", lang: "hi" })
    go({ type: "begin", profile: null })
    go({ type: "officerStepsAway" })
    go({ type: "borrowerStart" })
    go({ type: "consent", yes: true })
    env.perf = 1_000
    go({ type: "alone", yes: true })
    expect(s.phase).toBe("profile")
    env.perf = 61_000
    go({ type: "profileSkip" })
    expect(s.metrics.profileMs).toBe(60_000)
    go({ type: "repeatCard" })
    expect(s.metrics.repeats).toBe(1)
    while (s.phase === "explain") go({ type: "nextCard" })
    env.perf = 241_000
    for (let n = 0; n < 12 && s.phase === "pictures"; n++) go({ type: "picture", choice: s.q!.expected })
    expect(s.phase).toBe("sealed")
    expect(s.metrics.checkMs).toBe(180_000)
    expect(s.metrics.micFails).toBe(0)
  })

  it("an answer the mic couldn't make out is counted as the mic's, never as hers", () => {
    let { s, env } = toCheck()
    s = drive(s, heard("ब्लब्ला"), env)
    s = drive(s, heard("ब्लब्ला"), env)
    expect(s.metrics.micFails).toBe(2)
    expect(FACTS.every((f) => s.facts[f].tries === 0)).toBe(true)
  })
})
