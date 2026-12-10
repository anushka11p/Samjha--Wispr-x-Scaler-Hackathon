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
import { SHOCKS, type Scenario, type ScenarioLang } from "@/lib/scenarios"
import { normalizeSession, stats } from "../../server/index.mjs"
import { listenPlan, payloadOf, type Effect, type Env, type Event, type FlowState } from "./machine"
import { drive, fresh, heard, makeEnv, saidIn, seeded } from "./harness"

const SL = SCENARIO_LINES
/** the demo loan with five grace days, so all three answers can be right */
const GRACE: Loan = { ...DEMO_LOAN, graceDays: 5 }
const sunita: Profile = { v: 1, archetype: "dairy", rhythm: "daily", good: 15000, bad: 9000, other: { kinds: ["chit"], monthly: 1000 }, lowMonths: [4, 5, 6] }

type Opts = { lang?: Lang; profile?: Profile | null; tap?: boolean; seed?: number; loan?: Loan }

/** The officer hands over; she says yes to listening (or no: pictures only) and hears all five cards. The check comes next. */
function toCheck(o: Opts = {}, log: Effect[] = []): { s: FlowState; env: Env } {
  const env = makeEnv({ rnd: seeded(o.seed ?? 42), canListen: !o.tap })
  let s = fresh(env)
  const go = (ev: Event) => (s = drive(s, ev, env, log))
  go({ type: "setLoan", loan: o.loan ?? GRACE })
  go({ type: "setLang", lang: o.lang ?? "hi" })
  go({ type: "begin", profile: o.profile === undefined ? sunita : o.profile })
  go({ type: "officerStepsAway" })
  go({ type: "borrowerStart" })
  go({ type: "consent", yes: !o.tap })
  go({ type: "alone", yes: true })
  if (s.phase === "profile") go({ type: "profileSkip" })
  if (s.phase === "money") go({ type: "moneySet", value: null })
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

/** The right choice and the right number, by voice. */
function rightByVoice(s: FlowState, env: Env, lang: ScenarioLang = "hi", log: Effect[] = []) {
  s = drive(s, ordinal(lang, cur(s).answer), env, log)
  return drive(s, sayNumber(lang, s.q!.expected as number), env, log)
}

/** By taps: the choice right or wrong, then (if right) the number right or wrong. */
function byTaps(s: FlowState, env: Env, choiceOk: boolean, numberOk: boolean, log: Effect[] = []) {
  const sc = cur(s)
  s = drive(s, { type: "choose", option: choiceOk ? sc.answer : wrongOf(sc) }, env, log)
  if (!choiceOk) return s
  const q = s.q!
  return drive(s, { type: "picture", choice: numberOk ? q.expected : q.choices.find((c) => c !== q.expected)! }, env, log)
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
    expect(s.phase).toBe("choose")
    s = rightByVoice(s, env)
    expect(s.phase).toBe("sealed")
    expect(s.scen.list).toHaveLength(2)

    const r = s.record!
    expect(r.sc).toEqual(s.scen.list.map((x) => ({ l: x.light, f: x.fact, c: 1, n: 1, ok: 1 })))
    // never asked: explained, not failed
    const asked = new Set<string>(["lateFee", ...s.scen.list.map((x) => x.fact)])
    for (const f of r.facts) expect(f.n > 0).toBe(asked.has(f.f))
    expect(r.facts.find((f) => f.f === "inHand")).toMatchObject({ ok: 0, n: 0 })

    const p = payloadOf(s, "sealed", "kfs0", env.now, "browser")
    expect(p.mode).toBe("scenario")
    expect(p.scenarios).toHaveLength(2)
    expect(Object.keys(p.scenarios![0]).sort()).toEqual(["choiceOk", "fact", "light", "ms", "numberOk", "ok"])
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

  it("a random tapper seals fewer than 5 sessions in 100", () => {
    const N = 1200
    let sealed = 0
    for (let i = 0; i < N; i++) {
      const tap = seeded(9000 + i)
      let { s, env } = toCheck({ tap: true, seed: 1 + i })
      for (let n = 0; n < 12 && (s.phase === "choose" || s.phase === "pictures"); n++) {
        if (s.phase === "choose") s = drive(s, { type: "choose", option: Math.floor(tap() * 3) }, env)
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
    expect(s.phase).toBe("sealed")
    for (const f of s.record!.facts.filter((x) => missed.includes(x.f))) expect(f).toMatchObject({ ok: 1, h: 1 })
  })
})

describe("what she hears after each answer", () => {
  it("a wrong choice: the right one and why; no number; the next situation is new and asks the same number", () => {
    let { s, env } = toCheck()
    const sc1 = cur(s)
    const log: Effect[] = []
    s = drive(s, ordinal("hi", wrongOf(sc1)), env, log)
    expect(said(log)[0]).toContain(SL.hi.rightWas(SL.hi.ordinal[sc1.answer], SL.hi.action[sc1.options[sc1.answer]]))
    expect(said(log)[0]).toContain(whyLine(sc1, s.t, "hi"))
    expect(s.scen.results[0]).toMatchObject({ choiceOk: false, numberOk: null, ok: false })
    expect(s.facts.lateFee.attempts.map((a) => a.ok)).toEqual([false])
    expect(s.phase).toBe("choose")
    const sc2 = cur(s)
    expect(sc2.fact).toBe(sc1.fact)
    expect(sc2.shock).not.toBe(sc1.shock)
    expect(sc2.light).not.toBe(sc1.light)
  })

  it("a wrong-looking number is read back first; a wrong one gets the right amount, and the same number comes back", () => {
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
    expect(cur(s).fact).toBe(sc1.fact)
    expect(cur(s).id).not.toBe(sc1.id)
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
    expect(st.perFact.find((x: { fact: string }) => x.fact === "inHand").asked).toBe(0)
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
    // the officer entered no due day, so she is asked
    expect(s.sarathi?.step).toBe("due")
    go(heard("तीन दिन"))
    const d = s.sarathi!.decision!
    expect(d.light).toBe("amber")
    expect(last(log)).toBe(`3 दिन में। ${sarathiLine(d, s.t, "hi")}`)
    expect(s.phase).toBe("sealed")
    expect(log.some((e) => e.kind === "post" || e.kind === "support")).toBe(false)
  })

  it("red: the late fee, what another lender would take next to it, and the officer told only with her yes", () => {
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
    expect(last(log)).toBe(`${SL.hi.sarathi.ui.none}। ${sarathiLine(d, s.t, "hi")} ${SL.hi.sarathi.otherAsk}`)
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
    go(heard("नहीं"))
    expect(s.sarathi!.other).toBe(null)
    expect(last(log)).toBe(SL.hi.sarathi.handoffAsk)
    go(heard("नहीं"))
    expect(log.some((e) => e.kind === "support")).toBe(false)
    expect(last(log)).toBe(SL.hi.sarathi.handoffNo)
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
