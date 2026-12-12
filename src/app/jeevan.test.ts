/*
  Jeevan Chitra inside a whole session: four questions by voice or by pictures, read back for her
  yes, kept only then, used on the monthly card in her own work's money, and never sent to the
  lender. No mocks: the machine is driven the way the browser drives it.
*/
import { describe, expect, it } from "vitest"
import { DEMO_LOAN, FACTS } from "@/lib/kfs"
import type { Lang } from "@/lib/numbers"
import { borrowerKey, emptyProfile, type Profile } from "@/lib/profile"
import { PROFILE_LINES, readBack, unitLine } from "@/lib/profile-lines"
import type { SessionPayload } from "@/lib/sync"
import { normalizeSession } from "../../server/index.mjs"
import { listenPlan, payloadOf, recordOf, step, type Effect, type Event, type FlowState } from "./machine"
import { drive, fresh, heard, makeEnv, quiet, saidIn } from "./harness"

const env = makeEnv()
const P = PROFILE_LINES

/** The officer hands over; she says yes to listening and hears the intro. Her first question comes next. */
function toLife(lang: Lang = "hi", log: Effect[] = [], profile?: Profile) {
  let s = drive(fresh(env), { type: "setLang", lang }, env, log)
  const events: Event[] = [{ type: "begin", profile }, { type: "officerStepsAway" }, { type: "borrowerStart" }, { type: "consent", yes: true }, { type: "alone", yes: true }]
  for (const ev of events) s = drive(s, ev, env, log)
  return s
}

function run(s: FlowState, events: Event[], log: Effect[] = []) {
  for (const ev of events) s = drive(s, ev, env, log)
  return s
}

const said = (log: Effect[]) => saidIn(log)
const last = (log: Effect[]) => said(log)[said(log).length - 1]

/** On through her check, every answer right, until this fact's card is on her screen (each card comes just before the situation that needs it, or at the end). */
function untilCard(s: FlowState, f: (typeof FACTS)[number], log: Effect[] = []) {
  for (let g = 0; g < 40; g++) {
    if (s.phase === "explain" && FACTS[s.explainIndex] === f) return s
    const sc = s.scen.list[s.scen.list.length - 1]
    if (s.phase === "explain") s = run(s, [{ type: "nextCard" }], log)
    else if (s.phase === "choose") s = run(s, [{ type: "choose", option: sc.answer }], log)
    else if (s.phase === "pictures") s = run(s, [{ type: "picture", choice: s.q!.expected }], log)
    else break
  }
  throw new Error(`the ${f} card never came`)
}

/** Sunita, by voice in Hindi: milk, every day, less in summer, ₹15,000 and ₹9,000, a chit fund of ₹1,000. */
const SUNITA = [heard("मैं दूध बेचती हूँ"), heard("रोज़ आता है, गर्मी में कम"), heard("अच्छे महीने में पंद्रह हज़ार, मुश्किल महीने में नौ हज़ार"), heard("चिट फंड में हर महीने एक हज़ार")]
const sunita: Profile = { v: 1, archetype: "dairy", rhythm: "daily", good: 15000, bad: 9000, other: { kinds: ["chit"], monthly: 1000 }, lowMonths: [4, 5, 6] }

describe("her four questions, by voice", () => {
  it("asks them in order, reads them back, and keeps nothing until she says yes", () => {
    const log: Effect[] = []
    let s = toLife("hi", log)
    expect(s.phase).toBe("profile")
    expect(last(log)).toBe(P.hi.workAsk)
    s = run(s, SUNITA, log)
    expect(s.pdraft.step).toBe("readback")
    expect(s.pdraft.p).toEqual(sunita)
    expect(last(log)).toBe(readBack(sunita, "hi"))
    expect(s.profile).toBeNull()
    expect(log.some((e) => e.kind === "keepProfile")).toBe(false)

    const after: Effect[] = []
    s = run(s, [heard("हाँ")], after)
    expect(s.profile).toEqual(sunita)
    expect(after.find((e) => e.kind === "keepProfile")).toEqual({ kind: "keepProfile", key: borrowerKey(DEMO_LOAN.borrower), profile: sunita })
    expect(said(after)[0]).toBe(P.hi.thanks)
    expect(s.phase).toBe("explain")
    // the check starts: the first situation's card, told just before it
    expect(s.mode).toBe("scenario")
    expect(s.disclosed).toEqual([FACTS[s.explainIndex]])
  })

  it("'it's right' is a yes too", () => {
    for (const yes of ["सही है", "ठीक है"]) {
      const s = run(toLife("hi"), [...SUNITA, heard(yes)])
      expect(s.profile).toEqual(sunita)
    }
  })

  it("says the instalment in her own work's money on the monthly card", () => {
    const log: Effect[] = []
    let s = run(toLife("hi"), [...SUNITA, heard("हाँ")], log)
    s = untilCard(s, "monthly", log)
    expect(last(log)).toContain(unitLine(s.t, sunita, "hi"))
    expect(last(log)).toContain("एक किश्त यानी लगभग 10 दिन की दूध की कमाई")
    // one picture, not two: with her units, the day's-money line isn't said as well; her income never is
    expect(last(log)).not.toContain("रोज़ लगभग")
    expect(last(log)).not.toMatch(/9,000|15,000/)
  })

  it("one amount: the hard month is asked on its own, and 'nothing' is zero", () => {
    const log: Effect[] = []
    let s = run(toLife("hi"), [heard("मज़दूरी"), heard("रोज़"), heard("दस हज़ार")], log)
    expect(s.pdraft.step).toBe("bad")
    expect(last(log)).toBe(P.hi.badAsk)
    s = run(s, [heard("कुछ नहीं")])
    expect(s.pdraft.p).toMatchObject({ good: 10000, bad: 0 })
    expect(s.pdraft.step).toBe("other")
  })

  it("a chit fund named without an amount: asked how much, and both are kept", () => {
    const log: Effect[] = []
    let s = run(toLife("hi"), [...SUNITA.slice(0, 3), heard("चिट फंड")], log)
    expect(s.pdraft.step).toBe("other")
    expect(last(log)).toBe(P.hi.otherHowMuch)
    s = run(s, [heard("पाँच सौ")])
    expect(s.pdraft.step).toBe("readback")
    expect(s.pdraft.p.other).toEqual({ kinds: ["chit"], monthly: 500 })
  })

  it("'I don't know' skips a question; 'I didn't understand' asks it again", () => {
    const log: Effect[] = []
    let s = run(toLife("hi"), [heard("समझ नहीं आया")], log)
    expect(s.pdraft.step).toBe("work")
    expect(last(log)).toBe(P.hi.workAsk)
    s = run(s, [heard("दूध"), heard("रोज़"), heard("पता नहीं")])
    expect(s.pdraft.step).toBe("other")
    expect(s.pdraft.p).toMatchObject({ good: null, bad: null })
  })

  it("silence: one gentle repeat, then it waits for a tap", () => {
    const log: Effect[] = []
    let s = toLife("hi")
    s = run(s, [quiet], log)
    expect(said(log)).toEqual([P.hi.workAsk])
    s = run(s, [quiet], log)
    expect(said(log)).toHaveLength(1)
    expect(s.pdraft.step).toBe("work")
  })

  it("words it doesn't know: once it asks her to say it again or tap, then it waits", () => {
    const log: Effect[] = []
    let s = run(toLife("hi"), [heard("अच्छा जी")], log)
    expect(said(log)).toEqual([P.hi.unclear])
    s = run(s, [heard("अच्छा जी")], log)
    expect(said(log)).toHaveLength(1)
    expect(s.pdraft.step).toBe("work")
  })

  it("works the same in Marathi, Tamil, Kannada and English", () => {
    const cases: Array<[Lang, string[]]> = [
      ["mr", ["दूध", "रोज", "चांगल्या महिन्यात पंधरा हजार, कठीण महिन्यात नऊ हजार", "भिशी, दर महिन्याला एक हजार", "हो"]],
      ["ta", ["பால் வியாபாரம்", "தினமும்", "நல்ல மாதம் பதினைந்தாயிரம், கஷ்டமான மாதம் ஒன்பதாயிரம்", "சீட்டு மாதம் ஆயிரம்", "ஆமாம்"]],
      ["kn", ["ಹಾಲು", "ಪ್ರತಿದಿನ", "ಒಳ್ಳೆ ತಿಂಗಳು ಹದಿನೈದು ಸಾವಿರ, ಕಷ್ಟದ ತಿಂಗಳು ಒಂಬತ್ತು ಸಾವಿರ", "ಚೀಟಿ ತಿಂಗಳಿಗೆ ಸಾವಿರ", "ಹೌದು"]],
      ["en", ["I sell milk", "every day", "fifteen thousand in a good month, nine thousand in a hard month", "a chit fund, one thousand a month", "yes"]],
    ]
    for (const [lang, answers] of cases) {
      const s = run(toLife(lang), answers.map((a) => heard(a)))
      expect(s.profile, lang).toEqual({ ...sunita, lowMonths: [] })
    }
  })
})

describe("by pictures", () => {
  it("each tap fills one answer; a season chip says nothing and can be taken back", () => {
    let s = toLife("hi")
    s = run(s, [{ type: "profileWork", archetype: "dairy" }, { type: "profileTiming", rhythm: "daily" }])
    expect(s.pdraft.step).toBe("amounts")
    const quietLog: Effect[] = []
    s = run(s, [{ type: "profileSeason", season: "summer" }, { type: "profileSeason", season: "monsoon" }, { type: "profileSeason", season: "monsoon" }], quietLog)
    expect(quietLog).toEqual([])
    expect(s.pdraft.p.lowMonths).toEqual([4, 5, 6])
    s = run(s, [{ type: "profileAmount", value: 15000 }])
    expect(s.pdraft.step).toBe("bad")
    s = run(s, [{ type: "profileAmount", value: 9000 }, { type: "profileOther", value: 1000 }])
    expect(s.pdraft.step).toBe("readback")
    s = run(s, [{ type: "profileConfirm", yes: true }])
    expect(s.profile).toEqual({ ...sunita, other: { kinds: [], monthly: 1000 } })
  })

  it("a second tap on yes while she says thanks changes nothing: the thanks isn't started again", () => {
    let s = toLife("hi")
    s = run(s, [{ type: "profileWork", archetype: "dairy" }, { type: "profileTiming", rhythm: "daily" }, { type: "profileAmount", value: 15000 }, { type: "profileAmount", value: 9000 }, { type: "profileOther", value: 1000 }])
    expect(s.pdraft.step).toBe("readback")
    const first = step(s, { type: "profileConfirm", yes: true }, env)
    const thanks = first.effects.find((e): e is Extract<Effect, { kind: "say" }> => e.kind === "say")
    if (!thanks?.next) throw new Error("the thanks should be said, then move on")
    // an impatient second tap, a tap on "no" or "skip", while the thanks is still being said
    for (const ev of [{ type: "profileConfirm", yes: true }, { type: "profileConfirm", yes: false }, { type: "profileSkip" }] as Event[]) {
      const again = step(first.state, ev, env)
      expect(again.effects).toEqual([])
      expect(again.state).toEqual(first.state)
    }
    // the first thanks finishing still moves her on to the check
    const on = drive(first.state, { type: "spoke", scene: thanks.scene, next: thanks.next }, env)
    expect(on.phase).not.toBe("profile")
  })

  it("a skipped picture is left out, never guessed", () => {
    let s = toLife("en")
    s = run(s, [{ type: "profileWork", archetype: null }, { type: "profileTiming", rhythm: null }, { type: "profileAmount", value: null }, { type: "profileOther", value: null }])
    expect(s.pdraft.step).toBe("readback")
    expect(s.pdraft.p).toEqual(emptyProfile())
  })

  it("a tap for another step does nothing", () => {
    const s = toLife("hi")
    expect(run(s, [{ type: "profileAmount", value: 15000 }, { type: "profileConfirm", yes: true }])).toEqual(s)
  })
})

describe("a read-back that's wrong", () => {
  it("'no, the work is wrong': only that part is asked again, then the read-back", () => {
    const log: Effect[] = []
    let s = run(toLife("hi"), [...SUNITA, heard("नहीं, काम गलत है")], log)
    expect(s.pdraft).toMatchObject({ step: "work", redo: true })
    expect(s.pdraft.p.archetype).toBe("other")
    s = run(s, [heard("सिलाई")], log)
    expect(s.pdraft.step).toBe("readback")
    expect(s.pdraft.p).toEqual({ ...sunita, archetype: "tailoring" })
    expect(last(log)).toBe(readBack({ ...sunita, archetype: "tailoring" }, "hi"))
  })

  it("'no' alone asks which part; tapping 'how much' asks both amounts again", () => {
    let s = run(toLife("hi"), [...SUNITA, { type: "profileConfirm", yes: false }])
    expect(s.pdraft.step).toBe("fix")
    s = run(s, [{ type: "profileFix", part: "amounts" }])
    expect(s.pdraft.step).toBe("amounts")
    expect(s.pdraft.p).toMatchObject({ good: null, bad: null })
    s = run(s, [heard("बारह हज़ार और सात हज़ार")])
    expect(s.pdraft.step).toBe("readback")
    expect(s.pdraft.p).toEqual({ ...sunita, good: 12000, bad: 7000 })
  })

  it("if she can't say which part, all four are asked again", () => {
    const s = run(toLife("hi"), [...SUNITA, heard("नहीं"), heard("अच्छा जी")])
    expect(s.pdraft).toEqual({ step: "work", p: emptyProfile(), redo: false })
  })
})

describe("she can always decline", () => {
  it("'I'd rather not say' skips all four and keeps nothing; the loan is explained without her units", () => {
    for (const skip of [{ type: "profileSkip" }] as Event[]) {
      const log: Effect[] = []
      let s = run(toLife("hi"), [heard("मैं दूध बेचती हूँ"), skip], log)
      expect(s.profile).toBeNull()
      expect(log.some((e) => e.kind === "keepProfile")).toBe(false)
      expect(s.phase).toBe("explain")
      const card: Effect[] = []
      s = run(s, [{ type: "nextCard" }], card)
      expect(last(card)).not.toContain("एक किश्त यानी")
    }
  })
})

describe("asked once", () => {
  it("a returning borrower isn't asked again: straight to the loan, in her units", () => {
    const log: Effect[] = []
    let s = toLife("hi", log, sunita)
    expect(s.phase).toBe("explain")
    expect(said(log)).not.toContain(P.hi.workAsk)
    s = untilCard(s, "monthly", log)
    expect(last(log)).toContain(unitLine(s.t, sunita, "hi"))
  })

  it("the six other languages ask nothing about her money: straight to the loan", () => {
    for (const lang of ["bn", "te", "gu", "pa", "ml", "or"] as Lang[]) {
      const s = toLife(lang)
      expect(s.phase, lang).toBe("explain")
      expect(s.explainIndex, lang).toBe(0)
    }
  })

  it("switching language part-way asks the same question again in the new one, or goes on to the loan", () => {
    const log: Effect[] = []
    let s = run(toLife("hi"), [heard("दूध")])
    s = run(s, [heard("मराठी")], log)
    expect(s.lang).toBe("mr")
    expect(s.pdraft.step).toBe("timing")
    expect(last(log)).toBe(P.mr.timingAsk)
    s = run(s, [{ type: "setLang", lang: "bn" }])
    expect(s.phase).toBe("explain")
  })

  it("her answers about her life are never recorded, even with her yes to keeping her voice", () => {
    const s = { ...toLife("hi"), consent: { voice: true, keepAudio: true } }
    expect(listenPlan(s, true).record).toBe(false)
  })
})

describe("the firewall: the lender never gets her profile", () => {
  /** Sunita's whole session: profile by voice, then situations from her life (scenarios.ts), every answer right. */
  function sealed() {
    let s = run(toLife("hi"), [...SUNITA, heard("हाँ")])
    expect(s.mode).toBe("scenario")
    for (let g = 0; (s.phase === "explain" || s.phase === "choose" || s.phase === "pictures") && g < 30; g++) {
      const sc = s.scen.list[s.scen.list.length - 1]
      s = run(s, [s.phase === "explain" ? { type: "nextCard" } : s.phase === "choose" ? { type: "choose", option: sc.answer } : { type: "picture", choice: s.q!.expected }])
    }
    expect(s.phase).toBe("sealed")
    return s
  }
  const leaks = (json: string) => [/"profile"/, /dairy/, /"daily"/, /chit/, /lowMonths/, /\b15000\b/, /\b9000\b/].filter((re) => re.test(json))

  it("what the lender is sent has none of it, not even an affordability level or share", () => {
    const s = sealed()
    const payload = payloadOf(s, "sealed", "kfs0", env.now, "browser")
    expect(leaks(JSON.stringify(payload))).toEqual([])
    expect(payload.checks).not.toHaveProperty("afford")
  })

  it("the sealed record has none of it", () => {
    expect(leaks(JSON.stringify(recordOf(sealed(), "kfs0", env.now)))).toEqual([])
  })

  it("a profile sent to the lender's server by mistake is dropped there", () => {
    const s = sealed()
    const payload = payloadOf(s, "sealed", "kfs0", env.now, "browser")
    // @ts-expect-error the payload type forbids a profile: code that tried to send one would not compile
    const wrong: SessionPayload = { ...payload, profile: s.profile }
    expect(leaks(JSON.stringify(normalizeSession(wrong)))).toEqual([])
  })
})
