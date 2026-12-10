/*
  The officer's console and her kiosk, linked only by a short code. The kiosk tells the server
  where she is (waiting, in progress, passed, or which facts need the officer), never what she
  answered. The officer can explain a fact in person, or stop the check with a typed reason, which
  the dashboard shows as a flag. Neither can mark a fact understood.
  Also: "क्या आप अकेली हैं?" before any amount is said out loud.
*/
import { describe, expect, it } from "vitest"
import { applyStatus, CLAIM_TTL, claimKiosk, CODE_CHARS, createLive, explained, keyOk, limited, LIVE_STATUSES, LIVE_TTL, liveForKiosk, liveForOfficer, newCode, normalizeOverride, pruneLive } from "../../server/live.mjs"
import { normalizeSession, stats } from "../../server/index.mjs"
import { drive, fresh, heard, makeEnv, saidIn } from "./harness"
import { answerModeOf, liveStatusOf, type Effect, type Env, type Event, type FlowState } from "./machine"
import { ALONE_LINES } from "@/lib/alone"
import { DEMO_LOAN, FACTS, type Loan } from "@/lib/kfs"
import type { Lang } from "@/lib/numbers"
import type { Profile } from "@/lib/profile"

const GRACE: Loan = { ...DEMO_LOAN, graceDays: 5 }
const sunita: Profile = { v: 1, archetype: "dairy", rhythm: "daily", good: 15000, bad: 9000, other: { kinds: ["chit"], monthly: 1000 }, lowMonths: [4, 5, 6] }
const FIVE = ["hi", "mr", "ta", "kn", "en"] as const

/** One borrower's session, driven event by event: s is always the latest state. */
function run(o: { lang?: Lang; profile?: Profile | null; canListen?: boolean; loan?: Loan } = {}) {
  const env: Env = makeEnv({ canListen: o.canListen ?? true })
  const log: Effect[] = []
  const r = {
    env,
    log,
    s: fresh(env) as FlowState,
    go(ev: Event) {
      r.s = drive(r.s, ev, env, log)
      return r
    },
  }
  r.go({ type: "setLoan", loan: o.loan ?? GRACE }).go({ type: "setLang", lang: o.lang ?? "hi" })
  return r
}
const toConsent = (o: Parameters<typeof run>[0] = {}) =>
  run(o)
    .go({ type: "begin", profile: o.profile === undefined ? sunita : o.profile })
    .go({ type: "officerStepsAway" })
    .go({ type: "borrowerStart" })

/** Through the cards to the check, answering right by tapping, until it seals (or 12 taps). */
function tapThrough(r: ReturnType<typeof run>) {
  if (r.s.phase === "profile") r.go({ type: "profileSkip" })
  // the cards come just before the situation that needs them, and those left at the end
  for (let n = 0; n < 30 && (r.s.phase === "explain" || r.s.phase === "choose" || r.s.phase === "pictures"); n++) {
    if (r.s.phase === "explain") r.go({ type: "nextCard" })
    else if (r.s.phase === "choose") r.go({ type: "choose", option: r.s.scen.list[r.s.scen.list.length - 1].answer })
    else r.go({ type: "picture", choice: r.s.q!.expected })
  }
  return r
}

const AMOUNT = /₹|\d{1,3}(,\d{2,3})+/

describe("क्या आप अकेली हैं? before any amount is said", () => {
  it("comes right after consent, in her language, before a single amount", () => {
    for (const lang of FIVE) {
      const r = toConsent({ lang }).go({ type: "consent", yes: true })
      expect(r.s.phase).toBe("alone")
      const said = saidIn(r.log)
      expect(said[said.length - 1]).toBe(ALONE_LINES[lang].ask)
      expect(said.some((l) => AMOUNT.test(l))).toBe(false)
    }
  })

  it("after a no to the voice, her no is answered first, then the question", () => {
    const r = toConsent({ canListen: false }).go({ type: "consent", yes: false })
    expect(r.s.phase).toBe("alone")
    expect(saidIn(r.log).slice(-1)[0]).toBe(ALONE_LINES.hi.ask)
  })

  it("she can say it: हाँ goes on, नहीं / இல்லை / no means someone is with her", () => {
    expect(toConsent().go({ type: "consent", yes: true }).go(heard("हाँ")).s.alone).toBe(true)
    expect(toConsent().go({ type: "consent", yes: true }).go(heard("नहीं, मेरे साथ मेरी बहन है")).s.alone).toBe(false)
    expect(toConsent({ lang: "ta" }).go({ type: "consent", yes: true }).go(heard("இல்லை")).s.alone).toBe(false)
    expect(toConsent({ lang: "en" }).go({ type: "consent", yes: true }).go(heard("no")).s.alone).toBe(false)
    // neither: asked again, nothing assumed
    const r = toConsent().go({ type: "consent", yes: true }).go(heard("मेरी बहन"))
    expect(r.s.phase).toBe("alone")
    expect(r.s.alone).toBeNull()
  })

  it("alone: the amounts are said out loud, as before", () => {
    const r = toConsent().go({ type: "consent", yes: true }).go({ type: "alone", yes: true })
    expect(["intro", "explain", "profile"]).toContain(r.s.phase)
    tapThrough(r)
    expect(saidIn(r.log).some((l) => AMOUNT.test(l))).toBe(true)
  })

  it("not alone: no amount is said, all the way to the seal and Sarathi's answer, and she taps", () => {
    for (const lang of FIVE) {
      const r = toConsent({ lang }).go({ type: "consent", yes: true })
      const from = r.log.length
      r.go({ type: "alone", yes: false })
      expect(answerModeOf(r.s, true)).toBe("tap")
      tapThrough(r)
      expect(r.s.phase).toBe("sealed")
      // Sarathi: cash, essentials, money coming, in how many days, whether it's sure, days to the due date
      r.go({ type: "sarathi" })
      for (const v of [1000, 500, 3000, 5]) r.go({ type: "sarathiSet", value: v })
      r.go({ type: "sarathiSure", sure: true })
      r.go({ type: "sarathiSet", value: 3 })
      expect(r.s.sarathi?.decision?.light).toBe("amber")
      const said = saidIn(r.log.slice(from))
      expect(said[0]).toBe(ALONE_LINES[lang].no)
      expect(said.filter((l) => AMOUNT.test(l))).toEqual([])
      expect(said.some((l) => l.includes(ALONE_LINES[lang].quiet))).toBe(true)
      // the screen still shows them: nothing about the loan itself changed
      expect(r.s.t.emi).toBe(GRACE.emi)
    }
  })

  it("the six languages without these lines aren't asked yet", () => {
    const r = toConsent({ lang: "bn", profile: null }).go({ type: "consent", yes: true })
    expect(r.s.phase).not.toBe("alone")
    expect(r.s.alone).toBeNull()
  })

  it("a new session asks again", () => {
    const r = toConsent().go({ type: "consent", yes: true }).go({ type: "alone", yes: false }).go({ type: "restart" })
    expect(r.s.alone).toBeNull()
  })
})

describe("the kiosk's status: where she is, never what she said", () => {
  it("waiting, in progress, needs you (which facts), passed", () => {
    const r = run()
    expect(liveStatusOf(r.s)).toEqual({ status: "waiting", facts: [], recap: [] })
    r.go({ type: "begin", profile: sunita }).go({ type: "officerStepsAway" })
    expect(liveStatusOf(r.s).status).toBe("waiting")
    r.go({ type: "borrowerStart" })
    expect(liveStatusOf(r.s)).toEqual({ status: "inProgress", facts: [], recap: [] })
    r.go({ type: "consent", yes: false }).go({ type: "alone", yes: true })
    tapThrough(r)
    // every fact required for everyone was shown in her situations: nothing for the officer to recap
    expect(liveStatusOf(r.s)).toEqual({ status: "passed", facts: [], recap: [] })
  })

  it("after misses, the officer sees which facts, and after explaining, she's in progress again", () => {
    const r = toConsent({ canListen: false }).go({ type: "consent", yes: false }).go({ type: "alone", yes: true })
    if (r.s.phase === "profile") r.go({ type: "profileSkip" })
    // always the wrong tile, always the wrong amount (and on through any cards)
    for (let n = 0; n < 30 && (r.s.phase === "explain" || r.s.phase === "choose" || r.s.phase === "pictures"); n++) {
      if (r.s.phase === "explain") r.go({ type: "nextCard" })
      else if (r.s.phase === "choose") r.go({ type: "choose", option: (r.s.scen.list[r.s.scen.list.length - 1].answer + 1) % 3 })
      else r.go({ type: "picture", choice: r.s.q!.choices.find((c) => c !== r.s.q!.expected)! })
    }
    expect(r.s.phase).toBe("handback")
    const st = liveStatusOf(r.s)
    expect(st.status).toBe("needsYou")
    expect(st.facts.length).toBeGreaterThan(0)
    expect(st.facts.every((f) => FACTS.includes(f))).toBe(true)
    // where she is, which facts need the officer, and (at a seal) which were never asked: never an answer
    expect(Object.keys(st).sort()).toEqual(["facts", "recap", "status"])
    r.go({ type: "officerRetry" })
    expect(liveStatusOf(r.s).status).toBe("inProgress")
  })

  it("picture-first: every amount question shows its pictures at once, and her voice still counts", () => {
    const r = run({ canListen: true }).go({ type: "setPictureFirst", on: true }).go({ type: "begin", profile: null }).go({ type: "officerStepsAway" }).go({ type: "borrowerStart" })
    r.go({ type: "consent", yes: true }).go({ type: "alone", yes: true })
    if (r.s.phase === "profile") r.go({ type: "profileSkip" })
    while (r.s.phase === "explain") r.go({ type: "nextCard" })
    // the five questions (she skipped her life's questions): the first one comes as pictures
    expect(r.s.mode).toBe("recall")
    expect(r.s.phase).toBe("pictures")
    expect(answerModeOf(r.s, true)).not.toBe("tap")
  })
})

// ---------------- the server's side ----------------

const body = { loan: GRACE, lang: "hi", settings: { handsFree: true, fastVoice: false, voiceEngine: "natural", speaker: "priya", recordAudio: false } }

describe("a live session on the server", () => {
  it("is made from a loan and a language, with a short code no other live session has", () => {
    const code = newCode(new Set(), () => 0.5)
    expect(code).toMatch(new RegExp(`^[${CODE_CHARS}]{6}$`))
    let i = 0
    const dice = () => [0, 0, 0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5][i++ % 12]
    const first = newCode(new Set(), () => 0)
    expect(newCode(new Set([first]), dice)).not.toBe(first)
    const l = createLive(body, "ABCDEF", 1000)!
    expect(l.status).toBe("waiting")
    expect(createLive({ ...body, loan: { ...GRACE, emi: -1 } }, "ABCDEF", 1000)).toBeNull()
    expect(createLive({ ...body, lang: "xx" }, "ABCDEF", 1000)).toBeNull()
    expect(createLive({}, "ABCDEF", 1000)).toBeNull()
  })

  it("the kiosk gets the loan to explain; the officer gets status only", () => {
    const l = createLive(body, "ABCDEF", 1000)!
    expect(liveForKiosk(l).loan.emi).toBe(GRACE.emi)
    expect(Object.keys(liveForOfficer(l)).sort()).toEqual(["byPhone", "code", "explained", "facts", "opened", "reason", "recap", "status", "updated"])
  })

  it("takes only a known status and known facts from the kiosk, and a stopped session stays stopped", () => {
    let l = createLive(body, "ABCDEF", 1000)!
    expect(LIVE_STATUSES).toEqual(["waiting", "inProgress", "needsYou", "passed", "stopped"])
    l = applyStatus(l, { status: "needsYou", facts: ["lateFee", "made-up", "total"], answers: ["₹250"] }, 2000)
    expect(l.status).toBe("needsYou")
    expect(l.facts).toEqual(["total", "lateFee"]) // in the KFS order
    expect(JSON.stringify(l)).not.toContain("₹250")
    expect(applyStatus(l, { status: "sealedByOfficer" }, 3000)).toBe(l)
    // the kiosk can't stop itself; and once the officer stopped it, nothing moves it on
    expect(applyStatus(l, { status: "stopped" }, 3000)).toBe(l)
    const o = normalizeOverride(l, { reason: "She had to leave for the bus, will come back tomorrow" }, 4000)!
    expect(o.stopped.status).toBe("stopped")
    expect(applyStatus(o.stopped, { status: "passed" }, 5000).status).toBe("stopped")
  })

  it("at her seal: the facts to recap in person, known ones only, and only with a seal", () => {
    let l = createLive(body, "ABCDEF", 1000)!
    expect(l.recap).toEqual([])
    l = applyStatus(l, { status: "needsYou", facts: ["lateFee"], recap: ["grace"] }, 2000)
    expect(l.recap).toEqual([])
    l = applyStatus(l, { status: "passed", recap: ["contact", "income", "grace", "dairy"] }, 3000)
    expect(l.recap).toEqual(["grace", "contact"]) // in the coverage order
    expect(liveForOfficer(l).recap).toEqual(["grace", "contact"])
  })

  it("the officer's in-person explanation counts only while a fact needs them", () => {
    const l = createLive(body, "ABCDEF", 1000)!
    expect(explained(l, 2000)).toBe(l)
    const n = applyStatus(l, { status: "needsYou", facts: ["lateFee"] }, 2000)
    expect(explained(n, 3000).explained).toBe(1)
  })

  it("an override needs a typed reason (10 characters or more), and keeps who, which loan, and when", () => {
    const l = applyStatus(createLive(body, "ABCDEF", 1000)!, { status: "needsYou", facts: ["lateFee"] }, 2000)
    expect(normalizeOverride(l, { reason: "  ok   " }, 3000)).toBeNull()
    expect(normalizeOverride(l, {}, 3000)).toBeNull()
    const o = normalizeOverride(l, { reason: "  She had to leave for the bus  " }, 3000)!
    expect(o.flag).toMatchObject({ code: "ABCDEF", loanId: GRACE.id, officer: GRACE.officer, reason: "She had to leave for the bus", at: 3000, status: "needsYou", facts: ["lateFee"] })
    expect(o.stopped.reason).toBe("She had to leave for the bus")
  })

  it("once her screen has it, is forgotten two hours after its last news", () => {
    const a = claimKiosk(createLive(body, "AAAAAA", 0)!, null, 0)!.l
    const b = claimKiosk(createLive(body, "BBBBBB", LIVE_TTL)!, null, LIVE_TTL)!.l
    const m = new Map([["AAAAAA", a], ["BBBBBB", b]])
    pruneLive(m, LIVE_TTL + 1)
    expect([...m.keys()]).toEqual(["BBBBBB"])
  })

  it("a code no screen opened is forgotten after fifteen minutes", () => {
    expect(CLAIM_TTL).toBe(15 * 60 * 1000)
    const m = new Map([["AAAAAA", createLive(body, "AAAAAA", 0)!], ["BBBBBB", createLive(body, "BBBBBB", 1)!]])
    pruneLive(m, CLAIM_TTL + 1)
    expect([...m.keys()]).toEqual(["BBBBBB"])
    pruneLive(m, CLAIM_TTL + 2)
    expect([...m.keys()]).toEqual([])
  })
})

describe("who may do what with a code", () => {
  it("the officer's console gets a key of its own when it starts the session; her screen gets none until it opens the code", () => {
    const l = createLive(body, "ABCDEF", 1000)!
    expect(l.officerKey).toMatch(/^[0-9a-f]{32}$/)
    expect(createLive(body, "ABCDEF", 1000)!.officerKey).not.toBe(l.officerKey)
    expect(l.kioskKey).toBeNull()
    // neither view carries a key
    expect(JSON.stringify(liveForKiosk(l))).not.toContain(l.officerKey)
    expect(JSON.stringify(liveForOfficer(l))).not.toContain(l.officerKey)
  })

  it("a key is checked whole: a wrong one, a short one or none is refused", () => {
    const l = createLive(body, "ABCDEF", 1000)!
    expect(keyOk(l.officerKey, l.officerKey)).toBe(true)
    expect(keyOk(l.officerKey, l.officerKey.slice(0, 31))).toBe(false)
    expect(keyOk(l.officerKey, "0".repeat(32))).toBe(false)
    expect(keyOk(l.officerKey, "")).toBe(false)
    expect(keyOk(l.officerKey, undefined)).toBe(false)
    expect(keyOk(null, "")).toBe(false)
  })

  it("her screen opens a code once: the first screen gets its key, and only that key opens it again", () => {
    const l = createLive(body, "ABCDEF", 1000)!
    const first = claimKiosk(l, null, 2000)!
    expect(first.key).toMatch(/^[0-9a-f]{32}$/)
    expect(first.key).not.toBe(l.officerKey)
    expect(first.l).toMatchObject({ kioskKey: first.key, claimedAt: 2000 })
    // the same screen, after a reload
    expect(claimKiosk(first.l, first.key, 3000)!.key).toBe(first.key)
    // another screen with the code
    expect(claimKiosk(first.l, null, 3000)).toBeNull()
    expect(claimKiosk(first.l, "f".repeat(32), 3000)).toBeNull()
  })

  it("her screen may bring its own key, so two opens from the same screen at once both get in; a malformed one is never bound", () => {
    const mine = "0123456789abcdef".repeat(2)
    const first = claimKiosk(createLive(body, "ABCDEF", 1000)!, mine, 2000)!
    expect(first.key).toBe(mine)
    expect(claimKiosk(first.l, mine, 2001)!.key).toBe(mine)
    const junk = claimKiosk(createLive(body, "ABCDEF", 1000)!, "not-a-key", 2000)!
    expect(junk.key).toMatch(/^[0-9a-f]{32}$/)
    expect(junk.key).not.toBe("not-a-key")
  })

  it("her seal and the officer's stop are final: nothing her screen sends moves them", () => {
    let l = applyStatus(createLive(body, "ABCDEF", 1000)!, { status: "passed", recap: ["grace"] }, 2000)
    expect(applyStatus(l, { status: "inProgress" }, 3000)).toBe(l)
    expect(applyStatus(l, { status: "needsYou", facts: ["lateFee"] }, 3000)).toBe(l)
    l = normalizeOverride(applyStatus(createLive(body, "ABCDEF", 1000)!, { status: "inProgress" }, 2000), { reason: "She had to leave for the bus" }, 3000)!.stopped
    expect(applyStatus(l, { status: "inProgress" }, 4000)).toBe(l)
  })

  it("too many wrong codes or keys from one place, and it is refused for ten minutes", () => {
    const m = new Map()
    for (let i = 0; i < 19; i++) expect(limited(m, "1.2.3.4", 1000 + i, true)).toBe(false)
    expect(limited(m, "1.2.3.4", 2000, true)).toBe(true)
    // a right one doesn't count, but doesn't lift it either
    expect(limited(m, "1.2.3.4", 3000, false)).toBe(true)
    // somewhere else is not limited
    expect(limited(m, "5.6.7.8", 3000, false)).toBe(false)
    // ten minutes after the first miss, it starts again
    expect(limited(m, "1.2.3.4", 1000 + 10 * 60 * 1000, false)).toBe(false)
  })
})

describe("overrides on the dashboard: a flag next to the coaching flag", () => {
  it("counts each officer's overrides, and lists the reasons (samples only when shown)", () => {
    const all = [normalizeSession({ id: "s1", loanId: "L1", officer: "R. Patil", branch: "Pune", lang: "hi", outcome: "handback", started: 1, ended: 120001, facts: [] })]
    const overrides = [
      { id: "o1", code: "ABCDEF", loanId: "L1", officer: "R. Patil", branch: "Pune", lang: "hi", reason: "She had to leave for the bus", at: 5, status: "needsYou", facts: ["lateFee"] },
      { id: "o2", code: "GHJKMN", loanId: "L9", officer: "R. Patil", branch: "Pune", lang: "hi", reason: "Sample: the kiosk froze", at: 6, status: "inProgress", facts: [], sample: true },
    ]
    const st = stats(all, true, { overrides })
    expect(st.officers.find((o: { officer: string }) => o.officer === "R. Patil").overrides).toBe(2)
    expect(st.overrides.map((o: { id: string }) => o.id)).toEqual(["o2", "o1"])
    const real = stats(all, false, { overrides })
    expect(real.overrides.map((o: { id: string }) => o.id)).toEqual(["o1"])
    expect(real.officers.find((o: { officer: string }) => o.officer === "R. Patil").overrides).toBe(1)
  })
})
