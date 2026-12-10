/*
  Her phone's side of what to explain again (src/lib/kept.ts), against the real server on a spare
  port: keeping it with her yes, reading it with her key, her changes, and deleting it, which also
  clears it from her phone. Her key is kept only in her own phone's storage, and her link carries
  it to her phone from a shared screen. No server reads as offline: nothing is lost or invented.
*/
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import type { AddressInfo } from "node:net"
import { server } from "../../server/index.mjs"
import type { Needs } from "@/lib/needs"

let K: typeof import("@/lib/kept")
let origin = ""
const realFetch = globalThis.fetch
let down = false
// the app asks "/api/...": send that to this server, or to no server at all
const route = () =>
  vi.stubGlobal("fetch", (u: RequestInfo | URL, init?: RequestInit) =>
    down ? Promise.reject(new TypeError("Failed to fetch")) : realFetch(typeof u === "string" && u.startsWith("/") ? origin + u : u, init),
  )
const store = new Map<string, string>()
const localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k) }

beforeAll(async () => {
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  route()
  vi.stubGlobal("window", { location: { origin: "https://samjha.example", pathname: "/" } })
  vi.stubGlobal("localStorage", localStorage)
  K = await import("@/lib/kept")
})
beforeEach(() => {
  down = false
  store.clear()
})
afterAll(() => {
  vi.unstubAllGlobals()
  return new Promise<void>((ok) => server.close(() => ok()))
})

const needs: Needs = { inHand: "shown", monthly: "shown", total: "notYet", lateFee: "again", earlyPayoff: "notYet" }

describe("kept with her yes, opened with her key", () => {
  it("keeping gives a key; her key reads her words back; another key reads nothing", async () => {
    const k = (await K.keepNeeds("hi", needs))!
    expect(k.id).toMatch(/^[0-9a-f]{24}$/)
    expect(await K.readKept(k)).toMatchObject({ kind: "ok", kept: { lang: "hi", needs } })
    expect(await K.readKept({ id: k.id, key: "f".repeat(32) })).toEqual({ kind: "gone" })
  })

  it("her change is kept; deleting it leaves nothing, on the server or on her phone", async () => {
    const k = (await K.keepNeeds("en", needs))!
    K.saveOnPhone(k)
    expect((await K.changeKept(k, { ...needs, lateFee: "shown" }))?.needs.lateFee).toBe("shown")
    // a new check on the same phone, in another language: the same record, brought up to date
    expect(await K.changeKept(k, needs, "ta")).toMatchObject({ lang: "ta", needs })
    expect(await K.forgetKept(k)).toBe(true)
    expect(await K.readKept(k)).toEqual({ kind: "gone" })
    expect(K.keyOnPhone()).toBeNull()
  })

  it("no server: offline, never a made-up answer, and her phone keeps its key to try again", async () => {
    const k = (await K.keepNeeds("hi", needs))!
    K.saveOnPhone(k)
    down = true
    expect(await K.keepNeeds("hi", needs)).toBeNull()
    expect(await K.readKept(k)).toEqual({ kind: "offline" })
    expect(await K.forgetKept(k)).toBe(false)
    expect(K.keyOnPhone()).toEqual(k)
  })
})

describe("her key on her own phone", () => {
  it("is kept in her phone's storage, and read back only if it looks like a key", () => {
    expect(K.keyOnPhone()).toBeNull()
    K.saveOnPhone({ id: "a".repeat(24), key: "b".repeat(32) })
    expect(K.keyOnPhone()).toEqual({ id: "a".repeat(24), key: "b".repeat(32) })
    store.set("samjha.needs", JSON.stringify({ id: "x", key: "y" }))
    expect(K.keyOnPhone()).toBeNull()
    store.set("samjha.needs", "not json")
    expect(K.keyOnPhone()).toBeNull()
  })

  it("from a shared screen, a link carries it to her phone: her page, then the id and key", () => {
    const k = { id: "a".repeat(24), key: "b".repeat(32) }
    const link = K.linkFor(k)
    expect(link).toBe(`https://samjha.example/#/mine/${"a".repeat(24)}.${"b".repeat(32)}`)
    expect(K.fromLink(link.split("/mine/")[1])).toEqual(k)
    expect(K.fromLink("short.key")).toBeNull()
    expect(K.fromLink("")).toBeNull()
  })
})
