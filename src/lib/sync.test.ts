/*
  The phone's outboxes (sync.ts). What Samjha's server refuses for good (a 4xx with its own error,
  such as 422 hash_mismatch) leaves its outbox and is set aside, so it can't hold up what waits
  behind it. What failed for a reason that can pass (no connection, a server error, 408, 429, or an
  answer that isn't from Samjha's server) waits, in order, for the next try.
*/
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import type { AddressInfo } from "node:net"
import { server } from "../../server/index.mjs"
import { DEMO_LOAN, FACTS } from "./kfs"
import { buildRecord, type FactRecord } from "./record"
import type { SessionPayload } from "./sync"

let S: typeof import("./sync")
const store = new Map<string, string>()
const realFetch = globalThis.fetch

beforeAll(async () => {
  // cloud.ts asks window whether this is the Android app; the outboxes live in localStorage
  vi.stubGlobal("window", {})
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
  S = await import("./sync")
})
afterAll(() => vi.unstubAllGlobals())
beforeEach(() => {
  store.clear()
  tried = []
})

const JSON_TYPE = { "content-type": "application/json; charset=utf-8" }
/** Samjha's server says no as server/index.mjs does: a status, and JSON with an error */
const no = (status: number, error: string) => new Response(JSON.stringify({ error }), { status, headers: JSON_TYPE })
const yes = (body: object = { ok: true }) => new Response(JSON.stringify(body), { status: 200, headers: JSON_TYPE })
/** an answer from something that isn't Samjha's server: a static host, a tunnel that is down */
const page = (status: number) => new Response(`<html><body><h1>${status}</h1></body></html>`, { status, headers: { "content-type": "text/html" } })
const OFFLINE = "offline"

type Sent = { id?: string; sessionId?: string; reason?: string; items?: unknown[] }
/** what the phone tried to send, in order: a session's id, an ask's session and reason, or a batch's size */
let tried: string[] = []
const label = (b: Sent) => b.id ?? (b.sessionId ? `${b.sessionId} ${b.reason}` : `batch of ${b.items?.length}`)

type Reply = Response | typeof OFFLINE
/** the network, as a table: what each send is answered with */
function answer(by: (b: Sent) => Reply) {
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) => {
    const b = JSON.parse(String(init?.body)) as Sent
    tried.push(label(b))
    const a = by(b)
    if (a === OFFLINE) throw new TypeError("Failed to fetch")
    return a
  })
}

const session = (id: string, more: object = {}) => ({ id, loanId: "L-1", outcome: "incomplete", facts: [], ...more }) as unknown as SessionPayload
/** sessions finished with no connection: each waits in the outbox */
async function queued(...ps: SessionPayload[]) {
  answer(() => OFFLINE)
  for (const p of ps) expect(await S.sendSession(p)).toBeNull()
  expect(S.outboxCount()).toBe(ps.length)
  tried = []
}
const rejected = () => JSON.parse(store.get("samjha.rejected") ?? "[]") as Array<{ kind: string; status: number; error: string; item: { id?: string } }>

describe("the session outbox", () => {
  it("a session the server refuses (422 hash_mismatch) leaves, and the ones behind it go", async () => {
    await queued(session("sid-2"), session("sid-3"), session("sid-4"))
    answer((b) => (b.id === "sid-2" ? no(422, "hash_mismatch") : yes({ id: b.id, signed: false })))
    await S.flushOutbox()
    expect(tried).toEqual(["sid-2", "sid-3", "sid-4"])
    expect(S.outboxCount()).toBe(0)
    // the next flush has nothing to send: the refused one isn't tried again and again
    tried = []
    await S.flushOutbox()
    expect(tried).toEqual([])
  })

  it("no connection: every session stays, the flush stops at the first, and they go later in order", async () => {
    await queued(session("a"), session("b"), session("c"))
    answer(() => OFFLINE)
    await S.flushOutbox()
    expect(tried).toEqual(["a"])
    expect(S.outboxCount()).toBe(3)
    expect(rejected()).toEqual([])

    tried = []
    answer((b) => yes({ id: b.id, signed: false }))
    await S.flushOutbox()
    expect(tried).toEqual(["a", "b", "c"])
    expect(S.outboxCount()).toBe(0)
  })

  // 408 and 429 mean "later" even when Samjha's server sends its own error with them
  it.each([
    [500, "server_error"],
    [502, "bad_gateway"],
    [503, "busy"],
    [408, "timeout"],
    [429, "too_many"],
  ])("%i keeps the session and stops; it goes once the server takes it", async (status, error) => {
    await queued(session("a"), session("b"))
    answer(() => no(status, error))
    await S.flushOutbox()
    expect(tried).toEqual(["a"])
    expect(S.outboxCount()).toBe(2)
    expect(rejected()).toEqual([])

    tried = []
    answer((b) => yes({ id: b.id, signed: false }))
    await S.flushOutbox()
    expect(tried).toEqual(["a", "b"])
  })

  it.each([
    ["a static host's 405 (GitHub Pages)", () => page(405)],
    ["a tunnel that is down: a 404 page", () => page(404)],
    ["a proxy's 403 in JSON with no error of Samjha's", () => new Response(JSON.stringify({ message: "Forbidden" }), { status: 403, headers: JSON_TYPE })],
  ])("an answer that isn't Samjha's server refusing it keeps the session: %s", async (_what, reply) => {
    await queued(session("a"), session("b"))
    answer(reply)
    await S.flushOutbox()
    expect(tried).toEqual(["a"])
    expect(S.outboxCount()).toBe(2)
    expect(rejected()).toEqual([])
  })

  it("the order is kept: what is sent or refused leaves, and the rest wait in their order", async () => {
    await queued(session("a"), session("b"), session("c"), session("d"))
    answer((x) => (x.id === "b" ? no(422, "hash_mismatch") : x.id === "c" ? no(503, "busy") : yes({ id: x.id, signed: false })))
    await S.flushOutbox()
    expect(tried).toEqual(["a", "b", "c"])
    expect(S.outboxCount()).toBe(2)

    tried = []
    answer((x) => yes({ id: x.id, signed: false }))
    await S.flushOutbox()
    expect(tried).toEqual(["c", "d"])
    expect(S.outboxCount()).toBe(0)
  })

  it("sending now: a session the server refuses is reported refused, isn't put in the outbox, and one waiting there leaves", async () => {
    answer(() => no(400, "bad_session"))
    expect(await S.sendSession(session("s-1"))).toBe("refused")
    expect(S.outboxCount()).toBe(0)

    await queued(session("s-2"))
    answer(() => no(422, "hash_mismatch"))
    expect(await S.sendSession(session("s-2"))).toBe("refused")
    expect(S.outboxCount()).toBe(0)
  })

  it("what is refused is set aside on the phone with the server's reason, apart from the outbox: the last ten", async () => {
    await queued(session("sid-2"))
    answer(() => no(422, "hash_mismatch"))
    await S.flushOutbox()
    expect(rejected()).toMatchObject([{ kind: "session", status: 422, error: "hash_mismatch", item: { id: "sid-2", loanId: "L-1" } }])

    answer(() => no(400, "bad_session"))
    for (let i = 1; i <= 11; i++) await S.sendSession(session(`x-${i}`))
    expect(rejected().map((r) => r.item.id)).toEqual(["x-2", "x-3", "x-4", "x-5", "x-6", "x-7", "x-8", "x-9", "x-10", "x-11"])
  })
})

describe("the session outbox, against the real server", () => {
  let origin = ""
  let seen: string[] = []
  beforeAll(async () => {
    await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok))
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })
  afterAll(() => new Promise<void>((ok) => server.close(() => ok())))
  const sessionsOnServer = async () => ((await (await realFetch(`${origin}/api/health`)).json()) as { sessions: number }).sessions

  it("its 422 hash_mismatch is a refusal: the sessions behind it reach the server, and it isn't sent again", async () => {
    // a sealed session whose record doesn't match its code, as the stale one seen in the app
    const facts = Object.fromEntries(FACTS.map((f) => [f, { fact: f, status: "passed", tries: 1, attempts: [{ q: f, heard: "", value: 1, ok: true, grade: "exact", via: "voice", at: 0, ms: 1 }] }]))
    const record = buildRecord("hi", 1, facts as unknown as Record<(typeof FACTS)[number], FactRecord>, DEMO_LOAN, { voice: false, keepAudio: false }, { sid: "sid-2", kfs: "k", consentAt: 1, disclosed: [...FACTS] }, 2)
    await queued(session("sid-2", { outcome: "sealed", record, hash: "0".repeat(64) }), session("sid-3"), session("sid-4"))
    const before = await sessionsOnServer()
    vi.stubGlobal("fetch", async (u: string, init?: RequestInit) => {
      const r = await realFetch(origin + u, init)
      seen.push(`${(JSON.parse(String(init?.body)) as Sent).id} ${r.status}`)
      return r
    })
    await S.flushOutbox()
    expect(seen).toEqual(["sid-2 422", "sid-3 200", "sid-4 200"])
    expect(S.outboxCount()).toBe(0)
    expect(await sessionsOnServer()).toBe(before + 2)
    expect(rejected()).toMatchObject([{ kind: "session", status: 422, error: "hash_mismatch", item: { id: "sid-2" } }])

    seen = []
    await S.flushOutbox()
    expect(seen).toEqual([])
  })
})

describe("the support outbox (Sarathi: a person calls her)", () => {
  const ask = (reason: string, sessionId = "s-1") => ({ loanId: "L-1", lang: "hi", reason, sessionId })

  it("an ask the server refuses (400 bad_support) is reported unsent and isn't sent again with each new ask", async () => {
    answer(() => OFFLINE)
    expect(await S.sendSupport(ask("bogus"))).toBe(false)

    answer((b) => (b.reason === "bogus" ? no(400, "bad_support") : yes({ ok: true, id: "x" })))
    expect(await S.sendSupport(ask("sarathi"))).toBe(true)
    expect(rejected()).toMatchObject([{ kind: "support", status: 400, error: "bad_support", item: { sessionId: "s-1" } }])

    tried = []
    expect(await S.sendSupport(ask("twoLate", "s-2"))).toBe(true)
    expect(tried).toEqual(["s-2 twoLate"])
  })

  it("an ask refused when first sent is reported unsent", async () => {
    answer(() => no(400, "bad_support"))
    expect(await S.sendSupport(ask("bogus"))).toBe(false)
    tried = []
    answer(() => yes({ ok: true, id: "x" }))
    expect(await S.sendSupport(ask("noMoney", "s-2"))).toBe(true)
    expect(tried).toEqual(["s-2 noMoney"])
  })

  it.each<[string, () => Reply]>([["no connection", () => OFFLINE], ["a server error", () => no(503, "busy")], ["429", () => no(429, "too_many")]])(
    "%s: the ask waits and goes, in order, with the next one",
    async (_what, failure) => {
      answer(failure)
      expect(await S.sendSupport(ask("sarathi"))).toBe(false)
      tried = []
      answer(() => yes({ ok: true, id: "x" }))
      expect(await S.sendSupport(ask("noMoney", "s-2"))).toBe(true)
      expect(tried).toEqual(["s-1 sarathi", "s-2 noMoney"])
      expect(rejected()).toEqual([])
    },
  )
})

describe("the tally outbox (running totals by kind of work)", () => {
  const count = { archetype: "dairy", sealed: true }
  const fill = async (n: number) => {
    for (let i = 0; i < n; i++) await S.queueTally(count)
  }

  it("a batch the server refuses isn't kept and sent again with every new count", async () => {
    // today's server takes every batch; this is the rule if it ever says no
    answer(() => no(400, "bad_tally"))
    await fill(S.TALLY_BATCH)
    expect(tried).toEqual([`batch of ${S.TALLY_BATCH}`])
    expect(rejected()).toMatchObject([{ kind: "tally", status: 400, error: "bad_tally" }])

    tried = []
    answer(() => yes())
    await fill(S.TALLY_BATCH - 1)
    expect(tried).toEqual([])
    await fill(1)
    expect(tried).toEqual([`batch of ${S.TALLY_BATCH}`])
  })

  it.each<[string, () => Reply]>([["no connection", () => OFFLINE], ["a server error", () => no(500, "server_error")], ["a static host's 405", () => page(405)]])(
    "%s: the batch waits and goes with the next count",
    async (_what, failure) => {
      answer(failure)
      await fill(S.TALLY_BATCH)
      tried = []
      answer(() => yes())
      await fill(1)
      expect(tried).toEqual([`batch of ${S.TALLY_BATCH + 1}`])
      expect(rejected()).toEqual([])
    },
  )
})
