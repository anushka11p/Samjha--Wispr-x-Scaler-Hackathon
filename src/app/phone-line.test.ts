/*
  The six digits that link a callback to the officer's session (server/phone-line.mjs): made on
  the officer's console before any screen opens the session, typed on her keypad during the call.
  They link, they don't identify; they last ten minutes, open the session once, and bind it to
  that one call, which becomes the session's one screen. Wrong tries are limited per call and
  per address. First the rules, then over HTTP against the real server on a spare port (every
  request comes from 127.0.0.1, so the address limit is tested last).
*/
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { AddressInfo } from "node:net"
import { DEMO_LOAN } from "@/lib/kfs"
import { server } from "../../server/index.mjs"
import { claimKiosk, createLive } from "../../server/live.mjs"
import { callOk, findPhone, isCallId, issuePhone, newDigits, PHONE_TRIES, PHONE_TTL, redeemPhone } from "../../server/phone-line.mjs"

const loan = { ...DEMO_LOAN, graceDays: 5 }
const settings = { handsFree: true, fastVoice: false, voiceEngine: "natural", speaker: "", recordAudio: false }
const T = 1_765_000_000_000
const CALL = "call-0001-aaaa"
const fresh = () => createLive({ loan, lang: "hi", settings }, "ACDEFH", T)!

describe("the rules", () => {
  it("six digits, none that another live session has", () => {
    let n = 0
    const picks = [123456, 123456, 7]
    const d = newDigits(new Set(["123456"]), () => picks[n++])
    expect(d).toBe("000007")
    for (let i = 0; i < 50; i++) expect(newDigits(new Set())).toMatch(/^[0-9]{6}$/)
  })

  it("made only while no screen has opened the session; made again, they replace the old ones", () => {
    const l = issuePhone(fresh(), "482913", T)
    expect(l.phone).toEqual({ digits: "482913", expires: T + PHONE_TTL, used: null, call: null })
    expect(issuePhone(l, "555111", T).phone.digits).toBe("555111")
    const opened = claimKiosk(fresh(), undefined, T)!.l
    expect(issuePhone(opened, "482913", T)).toBeNull()
    expect(issuePhone({ ...fresh(), status: "stopped" }, "482913", T)).toBeNull()
  })

  it("open the session once, for this call alone, which becomes its one screen", () => {
    const l = issuePhone(fresh(), "482913", T)
    const r = redeemPhone(l, "482913", CALL, T + 1000)
    expect(r.result).toBe("ok")
    expect(r.key).toMatch(/^[0-9a-f]{32}$/)
    expect(r.l.kioskKey).toBe(r.key)
    expect(r.l.phone).toMatchObject({ used: T + 1000, call: CALL })
    // spent: the same call, or another, can't open them again
    expect(redeemPhone(r.l, "482913", CALL, T + 2000).result).toBe("used")
    expect(redeemPhone(r.l, "482913", "call-0002-bbbb", T + 2000).result).toBe("used")
    // a later turn is this call's alone
    expect(callOk(r.l, CALL)).toBe(true)
    expect(callOk(r.l, "call-0002-bbbb")).toBe(false)
    expect(callOk(l, CALL)).toBe(false)
  })

  it("ten minutes, then they no longer open anything", () => {
    const l = issuePhone(fresh(), "482913", T)
    expect(redeemPhone(l, "482913", CALL, T + PHONE_TTL).result).toBe("ok")
    expect(redeemPhone(l, "482913", CALL, T + PHONE_TTL + 1).result).toBe("expired")
  })

  it("wrong, short, spoken or missing digits, and call ids of the wrong shape, open nothing", () => {
    const l = issuePhone(fresh(), "482913", T)
    for (const d of ["482914", "48291", "4829134", "abcdef", "", null, 482913]) expect(redeemPhone(l, d as string, CALL, T).result).toBe("none")
    expect(redeemPhone(fresh(), "482913", CALL, T).result).toBe("none")
    expect(redeemPhone(l, "482913", "x", T).result).toBe("none")
    for (const id of ["short", "has space here", "a".repeat(65), 12345678, null]) expect(isCallId(id)).toBe(false)
    expect(isCallId(CALL)).toBe(true)
  })

  it("finds the session the digits belong to, and only by all six", () => {
    const a = issuePhone(fresh(), "482913", T)
    const b = issuePhone({ ...fresh(), code: "HJKMNP" }, "111222", T)
    expect(findPhone([a, b], "111222")?.code).toBe("HJKMNP")
    expect(findPhone([a, b], "11122")).toBeNull()
    expect(findPhone([a, b], "999999")).toBeNull()
  })
})

describe("over HTTP", () => {
  let base = ""
  beforeAll(async () => {
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok))
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
  })
  afterAll(() => new Promise<void>((ok) => server.close(() => ok())))

  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(base + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) })
  async function start() {
    const r = await post("/live", { loan, lang: "hi", settings })
    return (await r.json()) as { code: string; officerKey: string }
  }
  const digitsFor = async (s: { code: string; officerKey: string }) => (await (await post(`/live/${s.code}/phone`, {}, { "x-officer-key": s.officerKey })).json()) as { digits: string; expires: number }
  let n = 0
  const call = () => `call-${Date.now()}-${n++}`

  it("only the officer's key makes the digits; without it the code looks closed", async () => {
    const s = await start()
    expect((await post(`/live/${s.code}/phone`, {})).status).toBe(404)
    const d = await digitsFor(s)
    expect(Object.keys(d).sort()).toEqual(["digits", "expires"])
    expect(d.digits).toMatch(/^[0-9]{6}$/)
  })

  it("opened by a call: the session's code and its one screen's key; a second time, spent", async () => {
    const s = await start()
    const { digits } = await digitsFor(s)
    const before = await (await fetch(`${base}/live/${s.code}/status`, { headers: { "x-officer-key": s.officerKey } })).json()
    expect(before).toMatchObject({ opened: false, byPhone: false })
    const id = call()
    const r = await post("/phone/redeem", { callId: id, digits })
    expect(r.status).toBe(200)
    const o = await r.json()
    expect(Object.keys(o).sort()).toEqual(["code", "key", "lang", "result"])
    expect(o).toMatchObject({ result: "ok", code: s.code, lang: "hi" })
    // the call holds the session's one screen: another screen is refused, the call's key opens it
    expect((await post(`/live/${s.code}/claim`, {})).status).toBe(409)
    expect((await post(`/live/${s.code}/claim`, {}, { "x-kiosk-key": o.key })).status).toBe(200)
    // the officer sees it opened, and by her call (so not "give her the screen"), never what she says
    const st = await (await fetch(`${base}/live/${s.code}/status`, { headers: { "x-officer-key": s.officerKey } })).json()
    expect(st).toMatchObject({ opened: true, byPhone: true })
    const again = await post("/phone/redeem", { callId: call(), digits })
    expect(again.status).toBe(409)
    expect(await again.json()).toEqual({ result: "used" })
  })

  it("a screen already open at the branch: no digits", async () => {
    const s = await start()
    expect((await post(`/live/${s.code}/claim`, {})).status).toBe(200)
    const st = await (await fetch(`${base}/live/${s.code}/status`, { headers: { "x-officer-key": s.officerKey } })).json()
    expect(st).toMatchObject({ opened: true, byPhone: false })
    const r = await post(`/live/${s.code}/phone`, {}, { "x-officer-key": s.officerKey })
    expect(r.status).toBe(409)
  })

  it("digits made, then a screen opens the code first: the screen keeps it, and the call is told they're used", async () => {
    const s = await start()
    const { digits } = await digitsFor(s)
    expect((await post(`/live/${s.code}/claim`, {})).status).toBe(200)
    const r = await post("/phone/redeem", { callId: call(), digits })
    expect(r.status).toBe(409)
    expect(await r.json()).toEqual({ result: "used" })
    const st = await (await fetch(`${base}/live/${s.code}/status`, { headers: { "x-officer-key": s.officerKey } })).json()
    expect(st).toMatchObject({ opened: true, byPhone: false })
  })

  it("a call id of the wrong shape is refused before anything is looked up", async () => {
    expect((await post("/phone/redeem", { callId: "x", digits: "123456" })).status).toBe(400)
    expect((await fetch(`${base}/phone/redeem`)).status).toBe(405)
  })

  it(`${PHONE_TRIES} wrong tries end a call; then twenty wrong from one address stop it trying`, async () => {
    const s = await start()
    const { digits } = await digitsFor(s)
    const t = await start()
    const other = (await digitsFor(t)).digits
    const wrong = ["000000", "000001", "000002"].find((d) => d !== digits && d !== other)!
    const id = call()
    for (let i = 0; i < PHONE_TRIES; i++) expect((await post("/phone/redeem", { callId: id, digits: wrong })).status).toBe(404)
    const locked = await post("/phone/redeem", { callId: id, digits })
    expect(locked.status).toBe(429)
    expect(await locked.json()).toEqual({ result: "locked" })
    // a new call with the right digits still opens the session
    expect((await post("/phone/redeem", { callId: call(), digits })).status).toBe(200)
    // twenty wrong from one address, and it can't try again, even with digits that would open
    let status = 0
    for (let i = 0; i < 30 && status !== 429; i++) status = (await post("/phone/redeem", { callId: call(), digits: wrong })).status
    expect(status).toBe(429)
    expect((await post("/phone/redeem", { callId: call(), digits: other })).status).toBe(429)
  })
})
