/*
  The reliability items from the spec that aren't covered elsewhere: speech failures, API
  failures, interrupted and duplicate sessions, escalation to the officer, consent and
  language switching. (Exact / approximate / incorrect / ambiguous, numbering, lakhs, decimals,
  APR and the numeracy breakdowns are in grade.test.ts; QR verification in loan.test.ts.)
*/
import { afterEach, describe, expect, it, vi } from "vitest"
import { factStatus, gradeHeard, gradeQuestion, TRIES_PER_ROUND } from "./grade"
import { issueFromError } from "@/voice/support"
import { command } from "./intent"
import { pickFromAlternatives } from "./numbers"
import { makeQuestion } from "./questions"
import { DEMO_LOAN, FACTS, terms } from "./kfs"
import { buildRecord, type FactRecord } from "./record"
import { sampleSessions } from "../../server/samples.mjs"

// the server module is imported for its pure helpers: keep it away from the repo's data folder
process.env.DATA_DIR = (process.env.TMPDIR || "/tmp") + "/samjha-reliability-" + Date.now()
process.env.SEED_SAMPLES = "0"

const memStore = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
}

describe("speech recognition failure is never her failure", () => {
  it("browser speech errors are recognised as the engine's problem", () => {
    expect(issueFromError("not-allowed")).toBe("denied")
    expect(issueFromError("network")).toBe("service")
    expect(issueFromError("audio-capture")).toBe("busy")
    // silence or a cancelled listen is not an engine fault either: she is simply asked again
    expect(issueFromError("no-speech")).toBeNull()
  })

  it("an empty or unreadable transcript is ambiguous, never incorrect", () => {
    expect(pickFromAlternatives(["", "   ", "hmm"], "hi")).toBeNull()
    expect(gradeHeard("monthly", 2860, [])).toBe("ambiguous")
    const t = terms(DEMO_LOAN)
    const q = makeQuestion("monthly", t)
    expect(gradeQuestion(q, null, t)).toBe("ambiguous")
    expect(factStatus("ambiguous", 5)).toBe("pending")
  })

  it("regional-language amounts grade like any other: Tamil, Telugu, Kannada", () => {
    const t = terms(DEMO_LOAN)
    const q = makeQuestion("monthly", t)
    for (const [text, lang] of [
      ["இரண்டாயிரத்து எண்ணூற்று அறுபது", "ta"],
      ["రెండు వేల ఎనిమిది వందల అరవై", "te"],
      ["ಎರಡು ಸಾವಿರದ ಎಂಟು ನೂರ ಅರವತ್ತು", "kn"],
    ] as const) {
      const hit = pickFromAlternatives([text], lang)
      expect(hit?.value, `${lang}: ${text}`).toBe(2860)
      expect(gradeQuestion(q, hit!.value, t)).toBe("exact")
    }
  })
})

describe("human-assistance escalation", () => {
  it("a second wrong answer in a round goes to the officer; no endless loop", () => {
    expect(TRIES_PER_ROUND).toBe(2)
    expect(factStatus("incorrect", 1)).toBe("pending")
    expect(factStatus("incorrect", 2)).toBe("help")
    expect(factStatus("approx", 2)).toBe("passed")
    expect(factStatus("exact", 1)).toBe("passed")
  })
})

describe("API failure and the outbox", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it("a failed send is kept, retried later, and never duplicated", async () => {
    vi.stubGlobal("window", {})
    vi.stubGlobal("localStorage", memStore())
    const fetchMock = vi.fn().mockRejectedValue(new Error("offline"))
    vi.stubGlobal("fetch", fetchMock)
    const { sendSession, flushOutbox, outboxCount } = await import("./sync")
    const p = { id: "s-1", loanId: "L1" } as unknown as Parameters<typeof sendSession>[0]

    expect(await sendSession(p)).toBeNull()
    expect(outboxCount()).toBe(1)
    // the same session sent again while offline replaces itself in the outbox
    expect(await sendSession(p)).toBeNull()
    expect(outboxCount()).toBe(1)

    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: "s-1", signed: false }) })
    await flushOutbox()
    expect(outboxCount()).toBe(0)
  })

  it("a server error (500) is treated like being offline", async () => {
    vi.stubGlobal("window", {})
    vi.stubGlobal("localStorage", memStore())
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }))
    const { sendSession, outboxCount } = await import("./sync")
    expect(await sendSession({ id: "s-2", loanId: "L2" } as never)).toBeNull()
    expect(outboxCount()).toBe(1)
  })
})

describe("interrupted and duplicate sessions on the server", () => {
  const base = {
    id: "x-1",
    loanId: "L9",
    lang: "te",
    consentVoice: true,
    keepAudio: false,
    consentAt: "2026-12-08T10:00:00.000Z",
    kfs: "abcd1234",
    started: 1,
    ended: 2,
    facts: FACTS.map((f) => ({ f, tries: 1, firstTry: true, passed: true, grade: "exact", heard: "transcript must not be kept" })),
  }

  it("an interrupted session is incomplete and needs review, never completed", async () => {
    const { normalizeSession, stats } = await import("../../server/index.mjs")
    const e = normalizeSession({ ...base, outcome: "incomplete" })
    expect(e.outcome).toBe("incomplete")
    expect(e.needsReview).toBe(true)
    const st = stats([e])
    expect(st.completed).toBe(0)
    expect(st.incomplete).toBe(1)
  })

  it("a 'sealed' session with an unresolved fact is not counted as completed", async () => {
    const { normalizeSession } = await import("../../server/index.mjs")
    const facts = base.facts.map((f, i) => (i === 3 ? { ...f, passed: false, grade: null } : f))
    const e = normalizeSession({ ...base, facts, outcome: "sealed" })
    expect(e.outcome).toBe("handback")
    expect(e.needsReview).toBe(true)
  })

  it("the server keeps no transcript, only numbers and flags", async () => {
    const { normalizeSession } = await import("../../server/index.mjs")
    const e = normalizeSession({ ...base, outcome: "sealed" })
    expect(JSON.stringify(e)).not.toContain("transcript must not be kept")
    expect(e.facts[0]).toMatchObject({ grade: "exact", passed: true, unclear: 0 })
  })

  it("the same session id sent twice is stored once, the newer one winning", async () => {
    const { normalizeSession, upsertSession } = await import("../../server/index.mjs")
    let list: unknown[] = []
    list = upsertSession(list, normalizeSession({ ...base, outcome: "handback" }))
    list = upsertSession(list, normalizeSession({ ...base, outcome: "sealed" }))
    expect(list).toHaveLength(1)
    expect((list[0] as { outcome: string }).outcome).toBe("sealed")
  })

  it("sample sessions carry the same fields as real ones", () => {
    const s = sampleSessions()[0]
    expect(s).toHaveProperty("consentAt")
    expect(s.facts[0]).toHaveProperty("grade")
    expect(s.facts[0]).toHaveProperty("unclear")
  })
})

describe("consent", () => {
  const facts = Object.fromEntries(FACTS.map((f) => [f, { fact: f, status: "passed", tries: 1, attempts: [{ q: f, heard: "", value: 1, ok: true, grade: "exact", via: "voice", at: 0, ms: 1 }] }])) as unknown as Record<
    (typeof FACTS)[number],
    FactRecord
  >

  it("the record keeps what she agreed to, and when", () => {
    const r = buildRecord("kn", 1, facts, DEMO_LOAN, { voice: false, keepAudio: false }, { sid: "s", kfs: "k", consentAt: 12345, disclosed: [...FACTS] }, 2)
    expect(r.consent).toEqual({ voice: 0, keepAudio: 0, at: 12345 })
  })

  it("the server records consent status and time per session", async () => {
    const { normalizeSession } = await import("../../server/index.mjs")
    const e = normalizeSession({ id: "c", loanId: "L", consentVoice: false, keepAudio: true, consentAt: "2026-12-08T10:00:00Z", facts: [] })
    expect(e.consentVoice).toBe(false)
    expect(e.consentAt).toBe("2026-12-08T10:00:00Z")
  })
})

describe("language switching", () => {
  it("she can ask for Telugu or Kannada in her own words", () => {
    expect(command("తెలుగులో చెప్పండి")).toEqual({ cmd: "switchLang", lang: "te" })
    expect(command("ಕನ್ನಡ")).toEqual({ cmd: "switchLang", lang: "kn" })
    expect(command("Tamil please")).toEqual({ cmd: "switchLang", lang: "ta" })
  })

  it("asking for an example is its own command in every script", () => {
    for (const w of ["उदाहरण दीजिए", "give me an example", "உதாரணம் சொல்லுங்க", "ఉదాహరణ చెప్పండి", "ಉದಾಹರಣೆ ಕೊಡಿ"]) expect(command(w)?.cmd, w).toBe("example")
  })
})
