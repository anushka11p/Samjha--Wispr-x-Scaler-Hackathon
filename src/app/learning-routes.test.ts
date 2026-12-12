/*
  Her store of what to explain again (server/learning.mjs), over HTTP against the real server on a
  spare port. Kept only with her yes, apart from the lender's records: her key alone reads,
  changes or deletes it; nothing lists records; none of the lender's routes ever shows one.
  Every request here comes from 127.0.0.1, so the limit on new records is tested last.
*/
import fs from "node:fs"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { AddressInfo } from "node:net"
import { server } from "../../server/index.mjs"

let base = ""
beforeAll(async () => {
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok))
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
})
afterAll(() => new Promise<void>((ok) => server.close(() => ok())))

const needs = { inHand: "shown", monthly: "shown", total: "notYet", lateFee: "again", earlyPayoff: "notYet" }
const send = (method: string, p: string, body?: unknown, key?: string) =>
  fetch(base + p, { method, headers: { "content-type": "application/json", ...(key ? { "x-me-key": key } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })

async function keep(body: unknown = { lang: "hi", needs }) {
  const r = await send("POST", "/me", body)
  expect(r.status).toBe(200)
  return (await r.json()) as { id: string; key: string }
}

describe("her record: her key reads, changes and deletes it", () => {
  it("keeping it gives her phone an id and a key, and nothing else", async () => {
    const k = await keep()
    expect(Object.keys(k).sort()).toEqual(["id", "key"])
    expect(k.id).toMatch(/^[0-9a-f]{24}$/)
    expect(k.key).toMatch(/^[0-9a-f]{32}$/)
  })

  it("with her key: her language and her five words, never the key's hash", async () => {
    const { id, key } = await keep()
    const r = await send("GET", `/me/${id}`, undefined, key)
    expect(r.status).toBe(200)
    const v = await r.json()
    expect(Object.keys(v).sort()).toEqual(["at", "lang", "needs", "updated"])
    expect(v).toMatchObject({ lang: "hi", needs })
  })

  it("without her key, or with another, it looks like there is no record at all", async () => {
    const { id } = await keep()
    const other = await keep()
    expect((await send("GET", `/me/${id}`)).status).toBe(404)
    expect((await send("GET", `/me/${id}`, undefined, other.key)).status).toBe(404)
    expect((await send("GET", `/me/${"0".repeat(24)}`, undefined, other.key)).status).toBe(404)
    expect((await send("PUT", `/me/${id}`, { needs }, other.key)).status).toBe(404)
    expect((await send("DELETE", `/me/${id}`, undefined, other.key)).status).toBe(404)
  })

  it("she changes a word; anything but five facts with the three words is refused", async () => {
    const { id, key } = await keep()
    const changed = { ...needs, lateFee: "shown" }
    const r = await send("PUT", `/me/${id}`, { needs: changed }, key)
    expect(r.status).toBe(200)
    expect((await r.json()).needs).toEqual(changed)
    expect((await send("PUT", `/me/${id}`, { needs: { ...needs, lateFee: 2 } }, key)).status).toBe(400)
    expect((await send("PUT", `/me/${id}`, { needs: { lateFee: "again" } }, key)).status).toBe(400)
    expect((await (await send("GET", `/me/${id}`, undefined, key)).json()).needs).toEqual(changed)
  })

  it("she deletes it: gone for good, from the file too", async () => {
    const { id, key } = await keep()
    expect((await send("DELETE", `/me/${id}`, undefined, key)).status).toBe(200)
    expect((await send("GET", `/me/${id}`, undefined, key)).status).toBe(404)
    expect(fs.readFileSync(path.join(process.env.DATA_DIR!, "learning.json"), "utf8")).not.toContain(id)
  })
})

describe("only what is needed, and nothing the lender can reach", () => {
  it("keeps her language and the five words only: a name, a loan or a phone sent along is dropped", async () => {
    const { id, key } = await keep({ lang: "mr", needs, name: "Mohana Devi", loanId: "LN-2041", phone: "9876543210" })
    const file = fs.readFileSync(path.join(process.env.DATA_DIR!, "learning.json"), "utf8")
    expect(file).toContain(id)
    for (const s of ["Mohana", "LN-2041", "9876543210", key]) expect(file).not.toContain(s)
    expect(Object.keys(await (await send("GET", `/me/${id}`, undefined, key)).json()).sort()).toEqual(["at", "lang", "needs", "updated"])
  })

  it("refuses words that aren't hers to give: a score, a missing fact, an unknown language", async () => {
    expect((await send("POST", "/me", { lang: "hi", needs: { ...needs, lateFee: 0.4 } })).status).toBe(400)
    expect((await send("POST", "/me", { lang: "hi", needs: { lateFee: "again" } })).status).toBe(400)
    expect((await send("POST", "/me", { lang: "xx", needs })).status).toBe(400)
    expect((await send("POST", "/me", { needs })).status).toBe(400)
  })

  it("nothing lists records, and the lender's dashboard routes never show one", async () => {
    const { id } = await keep({ lang: "hi", needs: { ...needs, total: "again" } })
    expect((await send("GET", "/me")).status).toBe(405)
    for (const p of ["/stats", "/support", "/export.csv", "/lookup?q=again"]) {
      const body = await (await fetch(base + p)).text()
      expect(body).not.toContain(id)
      expect(body).not.toContain('"needs"')
    }
  })
})

describe("a limit on keeping", () => {
  it("twenty new records from one address in ten minutes, then no more for a while", async () => {
    let last = 200
    for (let i = 0; i < 25 && last === 200; i++) last = (await send("POST", "/me", { lang: "en", needs })).status
    expect(last).toBe(429)
  })
})
