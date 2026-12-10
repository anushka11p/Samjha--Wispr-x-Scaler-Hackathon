/*
  The app's side of the live codes (src/lib/live.ts), against the real server on a spare port:
  each side sends its own key; a code that has closed reads as gone, so the screens stop asking;
  no server reads as offline, so they ask again. And poll(): one ask at a time, until told to stop.
*/
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import type { AddressInfo } from "node:net"
import { DEMO_LOAN } from "@/lib/kfs"
import { server } from "../../server/index.mjs"

let L: typeof import("@/lib/live")
let origin = ""
const realFetch = globalThis.fetch
// the app asks "/api/...": send that to this server
const route = () => vi.stubGlobal("fetch", (u: RequestInfo | URL, init?: RequestInit) => realFetch(typeof u === "string" && u.startsWith("/") ? origin + u : u, init))

beforeAll(async () => {
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  route()
  // cloud.ts asks window whether this is the Android app
  vi.stubGlobal("window", {})
  L = await import("@/lib/live")
})
afterAll(() => {
  vi.unstubAllGlobals()
  return new Promise<void>((ok) => server.close(() => ok()))
})

const loan = { ...DEMO_LOAN, graceDays: 5 }
const settings = { handsFree: true, fastVoice: false, voiceEngine: "natural" as const, speaker: "", recordAudio: false }
const KEY = "0123456789abcdef".repeat(2)

describe("her callback's six digits", () => {
  it("the console makes them; a call opens the session once and holds its one screen; then they're spent", async () => {
    const s = (await L.createLive({ loan, lang: "hi", settings }))!
    expect(await L.phoneDigits(s.code, "f".repeat(32))).toBeNull()
    const d = (await L.phoneDigits(s.code, s.officerKey))!
    expect(d.digits).toMatch(/^[0-9]{6}$/)
    const r = await L.redeemDigits("call-client-0001", d.digits)
    expect(r).toMatchObject({ result: "ok", code: s.code })
    if (r.result !== "ok") throw new Error("not opened")
    // the call's key is the session's one screen's
    expect(await L.openKiosk(s.code, r.key)).toMatchObject({ kind: "open", key: r.key })
    expect(await L.openKiosk(s.code, KEY)).toEqual({ kind: "taken" })
    expect(await L.redeemDigits("call-client-0002", d.digits)).toEqual({ result: "used" })
    expect(await L.redeemDigits("call-client-0003", d.digits === "000000" ? "000001" : "000000")).toEqual({ result: "none" })
  })

  it("no server: offline, never a guess", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("down")))
    try {
      expect(await L.redeemDigits("call-client-0004", "123456")).toEqual({ result: "offline" })
      expect(await L.phoneDigits("ACDEFH", "f".repeat(32))).toBeNull()
    } finally {
      route()
    }
  })
})

describe("the app's side of a live code", () => {
  it("the console and her screen each send their own key, and neither stands in for the other", async () => {
    const s = (await L.createLive({ loan, lang: "hi", settings }))!
    expect(s.officerKey).toMatch(/^[0-9a-f]{32}$/)
    expect(await L.openKiosk(s.code, KEY)).toMatchObject({ kind: "open", key: KEY, live: { code: s.code, status: "waiting" } })
    expect(await L.kioskLive(s.code, KEY)).toMatchObject({ kind: "ok", live: { code: s.code, status: "waiting" } })
    expect(await L.sendStatus(s.code, { status: "inProgress", facts: [], recap: [] }, KEY)).toEqual({ ok: true, status: "inProgress" })
    expect(await L.officerLive(s.code, s.officerKey)).toMatchObject({ kind: "ok", live: { status: "inProgress", opened: true } })
    expect(await L.officerLive(s.code, KEY)).toEqual({ kind: "gone" })
    expect(await L.kioskLive(s.code, s.officerKey)).toEqual({ kind: "gone" })
  })

  it("a second screen is told the code is open elsewhere; a code that isn't open, that it isn't", async () => {
    const s = (await L.createLive({ loan, lang: "hi", settings }))!
    expect((await L.openKiosk(s.code, null)).kind).toBe("open")
    expect(await L.openKiosk(s.code, null)).toEqual({ kind: "taken" })
    expect(await L.openKiosk("AAAAAA", null)).toEqual({ kind: "missing" })
  })

  it("a code that has closed reads as gone, so the screens stop asking; no server reads as offline, so they ask again", async () => {
    expect(await L.kioskLive("AAAAAA", KEY)).toEqual({ kind: "gone" })
    expect(await L.officerLive("AAAAAA", KEY)).toEqual({ kind: "gone" })
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")))
    try {
      expect(await L.kioskLive("AAAAAA", KEY)).toEqual({ kind: "offline" })
      expect(await L.officerLive("AAAAAA", KEY)).toEqual({ kind: "offline" })
      expect(await L.openKiosk("AAAAAA", KEY)).toEqual({ kind: "offline" })
    } finally {
      route()
    }
  })
})

describe("poll", () => {
  afterEach(() => vi.useRealTimers())

  it("asks now, then again a while after each answer, until an answer says stop", async () => {
    vi.useFakeTimers()
    const answers = [true, true, false]
    let asked = 0
    L.poll(1000, async () => answers[asked++] ?? true)
    await vi.advanceTimersByTimeAsync(10_000)
    expect(asked).toBe(3)
  })

  it("never asks twice at once: a slow answer holds back the next ask", async () => {
    vi.useFakeTimers()
    let asked = 0
    let open = 0
    let most = 0
    L.poll(1000, async () => {
      asked++
      most = Math.max(most, ++open)
      await new Promise((r) => setTimeout(r, 3500))
      open--
      return true
    })
    await vi.advanceTimersByTimeAsync(10_000)
    expect(most).toBe(1)
    // asked at 0, 4.5 s and 9 s
    expect(asked).toBe(3)
  })

  it("stops when the screen that started it says so", async () => {
    vi.useFakeTimers()
    let asked = 0
    const stop = L.poll(1000, async () => (asked++, true))
    await vi.advanceTimersByTimeAsync(2500)
    stop()
    const then = asked
    await vi.advanceTimersByTimeAsync(10_000)
    expect(asked).toBe(then)
  })

  it("keeps asking when an answer goes wrong", async () => {
    vi.useFakeTimers()
    let asked = 0
    L.poll(1000, async () => {
      asked++
      throw new Error("no")
    })
    await vi.advanceTimersByTimeAsync(2500)
    expect(asked).toBe(3)
  })
})
