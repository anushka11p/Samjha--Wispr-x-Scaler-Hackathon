/*
  The dairy demo, one path, in order. Synthetic throughout: the sample lender and loan
  (DHR-2026-0417) and Sunita, a dairy borrower made up for the demo. Nothing here is a pilot result.
  The real modules and the real server on a spare port; no mocks.

    her missed call: the call back names only Samjha, asks if she can talk alone, gets her yes,
    and takes the six digits her officer made → her screen opens the session with the call's key →
    her four questions by voice: milk → the instalment in days of her milk money → situations
    from her loan paper, each a choice then a number (one slip on the late fee, then two right) →
    the officer sees where she is, never what she said → Sarathi, "पैसा दे दूँ?": amber from the
    rules, with the grace days and due day her paper states → what she'd like explained again,
    kept with her yes → the reminder call before her instalment asks first whether she can talk
    alone, then says the late-fee rule again.
*/
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import type { AddressInfo } from "node:net"
import { DEMO_LOAN, type Loan } from "@/lib/kfs"
import { againOf, needsOf } from "@/lib/needs"
import { SCENARIO_LINES, sarathiLine } from "@/lib/scenario-lines"
import { rupees } from "@/lib/utils"
import { runCallback } from "@/phone/adapter"
import { CALLBACK_LINES, type CallbackEffect } from "@/phone/callback"
import { CALL_LINES, callStep, startCall, type CallEvent } from "@/phone/reminder"
import { server } from "../../server/index.mjs"
import { liveStatusOf, type Effect, type Env, type Event, type FlowState } from "./machine"
import { drive, fresh, heard, makeEnv, saidIn, seeded } from "./harness"

let L: typeof import("@/lib/live")
let K: typeof import("@/lib/kept")
let origin = ""
const realFetch = globalThis.fetch
const store = new Map<string, string>()

beforeAll(async () => {
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  // the app asks "/api/...": send that to this server
  vi.stubGlobal("fetch", (u: RequestInfo | URL, init?: RequestInit) => realFetch(typeof u === "string" && u.startsWith("/") ? origin + u : u, init))
  vi.stubGlobal("window", { location: { origin: "https://samjha.example", pathname: "/" } })
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
  L = await import("@/lib/live")
  K = await import("@/lib/kept")
})
afterAll(() => {
  vi.unstubAllGlobals()
  return new Promise<void>((ok) => server.close(() => ok()))
})

const SL = SCENARIO_LINES.hi
/** her loan paper states five grace days and the 10th as the due day; the demo's "today" is 6 Dec 2025 (harness) */
const LOAN: Loan = { ...DEMO_LOAN, graceDays: 5, dueDay: 10 }
const settings = { handsFree: true, fastVoice: false, voiceEngine: "natural" as const, speaker: "", recordAudio: false }
/** Sunita, by voice: milk, every day, less in summer, ₹15,000 and ₹9,000, a chit fund of ₹1,000. */
const SUNITA = [heard("मैं दूध बेचती हूँ"), heard("रोज़ आता है, गर्मी में कम"), heard("अच्छे महीने में पंद्रह हज़ार, मुश्किल महीने में नौ हज़ार"), heard("चिट फंड में हर महीने एक हज़ार")]

/** Her screen, from the loan the session holds: her yes again, alone, her four questions by voice, then her paper's first card. */
function toCheck(loan: Loan, seed: number, log: Effect[]): { s: FlowState; env: Env } {
  const env = makeEnv({ rnd: seeded(seed), canListen: true })
  let s = fresh(env)
  const go = (ev: Event) => (s = drive(s, ev, env, log))
  for (const ev of [{ type: "setLoan", loan }, { type: "setLang", lang: "hi" }, { type: "begin", profile: undefined }, { type: "officerStepsAway" }, { type: "borrowerStart" }, { type: "consent", yes: true }, { type: "alone", yes: true }] as Event[]) go(ev)
  for (const ev of [...SUNITA, heard("हाँ")]) go(ev)
  return { s, env }
}
const cur = (s: FlowState) => s.scen.list[s.scen.list.length - 1]
function onward(s: FlowState, env: Env, log: Effect[]) {
  while (s.phase === "explain") s = drive(s, { type: "nextCard" }, env, log)
  return s
}

describe("the dairy demo, synthetic data, one path", () => {
  it("missed call → her units → a situation → status only → Sarathi amber → the late fee again on the reminder call", async () => {
    // the officer starts her check and makes six digits for her call back
    const session = (await L.createLive({ loan: LOAN, lang: "hi", settings }))!
    const { digits } = (await L.phoneDigits(session.code, session.officerKey))!

    // 1. her missed call; the call back names only Samjha and says nothing of a loan before the digits link it
    const callId = "call-dairy-demo-0001"
    const heardOnCall: string[] = []
    const answers: CallEvent[] = [{ type: "keys", digits: "1" }, { type: "keys", digits: "1" }, { type: "keys", digits: `${digits}#` }]
    let begun: Extract<CallbackEffect, { kind: "begin" }> | null = null
    await runCallback(
      { say: async (t) => void heardOnCall.push(t), listen: async () => answers.shift() ?? { type: "hangup" }, hangup: () => undefined },
      { lang: "hi", callId },
      { redeem: (d) => L.redeemDigits(callId, d), onEffect: (e) => (e.kind === "begin" ? (begun = e) : undefined) },
    )
    const C = CALLBACK_LINES.hi
    expect(heardOnCall.slice(0, 2)).toEqual([C.hello, C.private])
    // before she says she's alone: not even the word "loan"
    expect(heardOnCall.slice(0, 2).join(" ")).not.toMatch(/₹|लोन|क़र्ज़|कर्ज|किश्त/)
    // the whole call: no amount, no lender, no loan number, because the call never holds her loan
    for (const secret of ["₹", rupees(LOAN.emi), LOAN.lender, LOAN.id]) expect(heardOnCall.join(" ")).not.toContain(secret)
    expect(begun).toMatchObject({ code: session.code, alone: true, consent: { voice: true, keepAudio: false } })
    const key = begun!.key

    // 2. her screen opens the session with the call's key: the loan the officer entered, grace days and due day included
    const opened = await L.openKiosk(session.code, key)
    if (opened.kind !== "open") throw new Error(`her screen didn't open: ${opened.kind}`)
    expect(opened.live.loan).toMatchObject({ graceDays: 5, dueDay: 10, emi: 2860, lateFee: 250 })

    // 3. her four questions by voice, then the check; the seed whose first situation is about the late fee
    let run: { s: FlowState; env: Env; log: Effect[] } | null = null
    for (let seed = 1; seed < 400 && !run; seed++) {
      const log: Effect[] = []
      const got = toCheck(opened.live.loan, seed, log)
      const first = onward(got.s, got.env, log)
      if (first.phase === "choose" && cur(first).fact === "lateFee") run = { s: first, env: got.env, log }
    }
    if (!run) throw new Error("no seed starts with a late-fee situation")
    const { env, log } = run
    let s = run.s
    const go = (ev: Event) => (s = onward(drive(s, ev, env, log), env, log))
    expect(s.profile).toMatchObject({ archetype: "dairy", bad: 9000 })
    // the officer sees she's under way, nothing more
    expect(liveStatusOf(s).status).toBe("inProgress")

    // 4. one slip: the wrong choice on the late fee; then two right, each a choice and then its number, by voice
    go({ type: "choose", option: ((cur(s).answer + 1) % 3) as 0 | 1 | 2 })
    for (let n = 0; n < 2; n++) {
      expect(s.phase).toBe("choose")
      go(heard(SL.ordinal[cur(s).answer]))
      go(heard(String(s.q!.expected)))
    }
    // the money in hand, as a choice from her life: "full ₹30,000, or a little less?"
    while (s.phase === "explain") go({ type: "nextCard" })
    expect(s.q?.life).toBe(true)
    go(heard("थोड़े कम"))
    expect(s.phase).toBe("sealed")
    // her units: the instalment in days of her milk money, said on her monthly card; her income never is
    const monthly = saidIn(log).find((l) => l.includes("एक किश्त यानी लगभग 10 दिन की दूध की कमाई"))
    expect(monthly).toBeDefined()
    expect(monthly).not.toMatch(/9,000|15,000/)

    // 5. the officer: where she is, never what she said
    await L.sendStatus(session.code, liveStatusOf(s), key)
    const officer = await L.officerLive(session.code, session.officerKey)
    if (officer.kind !== "ok") throw new Error("the console heard nothing")
    expect(Object.keys(officer.live).sort()).toEqual(["byPhone", "code", "explained", "facts", "opened", "reason", "recap", "status", "updated"])
    expect(officer.live).toMatchObject({ status: "passed", opened: true, byPhone: true })
    expect(JSON.stringify(officer.live)).not.toMatch(/दूध|9000|15000|dairy/)

    // 6. Sarathi: "पैसा दे दूँ?" ₹2,000 at hand, ₹500 she must spend, ₹3,000 she's sure of in 6 days
    const after: Effect[] = []
    const ask = (ev: Event) => (s = drive(s, ev, env, after))
    for (const w of ["पैसा दे दूँ?", "दो हज़ार", "पाँच सौ", "तीन हज़ार", "छह दिन में", "हाँ, पक्का आएगा"]) ask(heard(w))
    // her paper states the due day, so she isn't asked it: the 10th is 4 days away; the money comes 2 days after, inside her 5 stated grace days
    const d = s.sarathi!.decision!
    expect(d).toMatchObject({ light: "amber", payOnDay: 6, afterDue: 2, lateCost: 0 })
    expect(saidIn(after).join(" ")).toContain(sarathiLine(d, s.t, "hi"))
    expect(after.some((e) => e.kind === "post" || e.kind === "support")).toBe(false)

    // 7. what she'd like explained again: the late fee, which she slipped on; kept only with her yes, with her key
    const needs = needsOf(s.facts, s.asked)
    expect(needs.lateFee).toBe("again")
    const mine = (await K.keepNeeds("hi", needs))!
    const read = await K.readKept(mine)
    if (read.kind !== "ok") throw new Error("her record didn't open with her key")
    const weak = againOf(read.kept.needs)
    expect(weak).toContain("lateFee")

    // the reminder call before her instalment: first only Samjha and "can you talk alone?"; with her yes (1),
    // she says the amount right, hears so, then the late-fee rule again
    const ctx = { loan: LOAN, lang: "hi" as const, daysToDue: 2, weak, callId: "call-dairy-demo-0002" }
    const sayings = (effects: { kind: string; text?: string }[]) => effects.flatMap((e) => (e.kind === "say" && e.text ? [e.text] : []))
    const start = startCall(ctx)
    expect(sayings(start.effects)).toEqual([CALL_LINES.hi.greet, CALL_LINES.hi.private])
    const alone = callStep(start.state, { type: "keys", digits: "1" }, ctx)
    expect(sayings(alone.effects)[0]).toBe(CALL_LINES.hi.from(LOAN.lender))
    const step = callStep(alone.state, heard("दो हज़ार आठ सौ साठ") as CallEvent, ctx)
    expect(step.state.outcome).toBe("right")
    expect(sayings(step.effects)).toContain(CALL_LINES.hi.late(rupees(250), 5))
    // with nothing kept, the same call doesn't say it
    const none = { ...ctx, weak: [] }
    const plain = callStep(callStep(start.state, { type: "keys", digits: "1" }, none).state, heard("दो हज़ार आठ सौ साठ") as CallEvent, none)
    expect(sayings(plain.effects)).not.toContain(CALL_LINES.hi.late(rupees(250), 5))
  })
})
