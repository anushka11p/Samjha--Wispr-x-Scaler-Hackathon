/*
  The live-code routes over HTTP, against the real server on a spare port: the officer's own key
  for the console's actions, one screen per code, and a limit on wrong guesses. Every request
  here comes from 127.0.0.1, so the guessing test runs last. Without its key, a route answers as
  if the code weren't open: nothing says whether a code exists except opening it, which is limited.
*/
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { AddressInfo } from "node:net"
import { DEMO_LOAN } from "@/lib/kfs"
import { server } from "../../server/index.mjs"

let base = ""
beforeAll(async () => {
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/live`
})
afterAll(() => new Promise<void>((ok) => server.close(() => ok())))

const loan = { ...DEMO_LOAN, graceDays: 5 }
const settings = { handsFree: true, fastVoice: false, voiceEngine: "natural", speaker: "", recordAudio: false }
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(base + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) })
const get = (path: string, headers: Record<string, string> = {}) => fetch(base + path, { headers })

async function start() {
  const r = await post("", { loan, lang: "hi", settings })
  expect(r.status).toBe(200)
  return (await r.json()) as { code: string; officerKey: string }
}

describe("the officer's console", () => {
  it("starts a session and gets the code and a key of its own", async () => {
    const s = await start()
    expect(Object.keys(s).sort()).toEqual(["code", "officerKey"])
    expect(s.code).toMatch(/^[A-Z0-9]{6}$/)
    expect(s.officerKey).toMatch(/^[0-9a-f]{32}$/)
  })

  it("sees her status, says it explained, or stops the check, only with its key", async () => {
    const { code, officerKey } = await start()
    expect((await get(`/${code}/status`)).status).toBe(404)
    expect((await post(`/${code}/explained`, {})).status).toBe(404)
    expect((await post(`/${code}/override`, { reason: "She had to leave for the bus" })).status).toBe(404)
    const st = await get(`/${code}/status`, { "x-officer-key": officerKey })
    expect(st.status).toBe(200)
    expect(await st.json()).toMatchObject({ status: "waiting", opened: false })
    const o = await post(`/${code}/override`, { reason: "She had to leave for the bus" }, { "x-officer-key": officerKey })
    expect(o.status).toBe(200)
    expect((await o.json()).status).toBe("stopped")
  })
})

describe("her screen", () => {
  it("opens the code once: the loan for the first screen, refused to a second", async () => {
    const { code, officerKey } = await start()
    // nothing of hers before a screen opens it
    expect((await get(`/${code}`)).status).toBe(404)
    const first = await post(`/${code}/claim`, {})
    expect(first.status).toBe(200)
    const k = await first.json()
    expect(k.kioskKey).toMatch(/^[0-9a-f]{32}$/)
    expect(k.loan.borrower.name).toBe(loan.borrower.name)
    expect((await post(`/${code}/claim`, {})).status).toBe(409)
    // the same screen after a reload
    expect((await post(`/${code}/claim`, {}, { "x-kiosk-key": k.kioskKey })).status).toBe(200)
    expect((await get(`/${code}`, { "x-kiosk-key": k.kioskKey })).status).toBe(200)
    // the console sees that a screen has it
    expect(await (await get(`/${code}/status`, { "x-officer-key": officerKey })).json()).toMatchObject({ opened: true })
  })

  it("two opens from the same screen at once, with its own key, both get in", async () => {
    const { code } = await start()
    const mine = { "x-kiosk-key": "89abcdef01234567".repeat(2) }
    const [a, b] = await Promise.all([post(`/${code}/claim`, {}, mine), post(`/${code}/claim`, {}, mine)])
    expect([a.status, b.status]).toEqual([200, 200])
    expect((await post(`/${code}/claim`, {})).status).toBe(409)
  })

  it("sends where she is only with its own key; the two keys never stand in for each other", async () => {
    const { code, officerKey } = await start()
    const { kioskKey } = await (await post(`/${code}/claim`, {})).json()
    expect((await post(`/${code}/status`, { status: "inProgress" })).status).toBe(404)
    expect((await post(`/${code}/status`, { status: "inProgress" }, { "x-kiosk-key": officerKey })).status).toBe(404)
    expect((await post(`/${code}/status`, { status: "inProgress" }, { "x-kiosk-key": kioskKey })).status).toBe(200)
    expect((await get(`/${code}/status`, { "x-officer-key": kioskKey })).status).toBe(404)
  })
})

describe("guessing codes", () => {
  it("a screen still asking after a code that has closed never counts as guessing: it can't lock its branch out", async () => {
    const key = "0123456789abcdef".repeat(2)
    for (let i = 0; i < 25; i++) {
      expect((await get(`/AAAAAA`, { "x-kiosk-key": key })).status).toBe(404)
      expect((await get(`/AAAAAA/status`, { "x-officer-key": key })).status).toBe(404)
      expect((await post(`/AAAAAA/status`, { status: "inProgress" }, { "x-kiosk-key": key })).status).toBe(404)
    }
    const { code } = await start()
    expect((await post(`/${code}/claim`, {})).status).toBe(200)
  })

  it("opening a code is the one step a guess can take: after twenty wrong codes from one place, opening is refused for a while, but a session already open keeps working", async () => {
    const open = await start()
    const { kioskKey } = await (await post(`/${open.code}/claim`, {})).json()
    const { code } = await start()
    expect((await post(`/AAAAAA/claim`, {})).status).toBe(404)
    for (let i = 0; i < 25; i++) await post(`/AAAAAA/claim`, {})
    expect((await post(`/${code}/claim`, {})).status).toBe(429)
    expect((await get(`/${open.code}/status`, { "x-officer-key": open.officerKey })).status).toBe(200)
    expect((await get(`/${open.code}`, { "x-kiosk-key": kioskKey })).status).toBe(200)
    expect((await post(`/${open.code}/status`, { status: "inProgress" }, { "x-kiosk-key": kioskKey })).status).toBe(200)
  })
})
