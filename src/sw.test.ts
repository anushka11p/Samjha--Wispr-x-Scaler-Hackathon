/*
  The service worker (public/sw.js) keeps the app's own files for a weak signal. It must never keep
  an answer from Samjha's server: the officer's console asks for her status every two seconds, and
  a kept answer froze it at "waiting" forever (her call opened the session; the console never knew).
*/
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

type FetchEvent = { request: { method: string; url: string; mode: string }; respondWith: (r: unknown) => void }

/** sw.js run against a stand-in `self`; returns how it answers one fetch */
function worker() {
  const handlers: Record<string, (e: FetchEvent) => void> = {}
  const caches = { match: () => Promise.resolve(undefined), open: () => Promise.resolve({ put: () => {}, addAll: () => Promise.resolve() }), keys: () => Promise.resolve([]) }
  const self = { addEventListener: (k: string, f: (e: FetchEvent) => void) => (handlers[k] = f), location: { origin: "https://samjha.test" } }
  new Function("self", "location", "caches", "fetch", readFileSync("public/sw.js", "utf8"))(self, self.location, caches, () => Promise.resolve(new Response("")))
  return (url: string, mode = "cors", method = "GET") => {
    let answered = false
    handlers.fetch({ request: { method, url, mode }, respondWith: () => (answered = true) })
    return answered
  }
}

describe("the service worker", () => {
  const takes = worker()

  it("never answers for Samjha's server: status, the dashboard, her session, the voice", () => {
    for (const path of ["/api/live/ABC123/status", "/api/live/ABC123", "/api/sessions", "/api/me/x", "/api/health"]) {
      expect(takes(`https://samjha.test${path}`), path).toBe(false)
    }
  })

  it("still keeps the app's own files, and pages fall back to the kept copy", () => {
    expect(takes("https://samjha.test/assets/index-abc.js")).toBe(true)
    expect(takes("https://samjha.test/", "navigate")).toBe(true)
  })

  it("leaves other sites and anything but GET alone", () => {
    expect(takes("https://fonts.example/x.woff2")).toBe(false)
    expect(takes("https://samjha.test/assets/index-abc.js", "cors", "POST")).toBe(false)
  })
})
