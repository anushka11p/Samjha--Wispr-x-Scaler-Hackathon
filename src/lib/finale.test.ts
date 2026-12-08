import { describe, expect, it } from "vitest"
import { answerFor, matchIntent } from "./ask"
import { DEMO_LOAN, FACTS, terms, type FactId } from "./kfs"
import { buildRecord, canonical, type FactRecord } from "./record"
// the server's copy of the canonical form, and its dashboard maths (plain JS modules)
import { canonical as serverCanonical } from "../../server/canonical.mjs"
import { sampleSessions } from "../../server/samples.mjs"

describe("Ask Samjha: her question, in her words", () => {
  const cases: Array<[string, string]> = [
    ["अगर मैं एक किश्त नहीं दे पाई तो?", "missPayment"],
    ["what if I miss a payment", "missPayment"],
    ["क्या मैं लोन जल्दी चुका सकती हूँ", "repayEarly"],
    ["शिकायत कहाँ करूँ", "complaint"],
    ["कुल कितना ब्याज लगेगा", "totalCost"],
    ["फीस क्यों कटी", "fee"],
    ["हप्ता उशिरा भरला तर", "missPayment"],
    ["தாமதமா கட்டினா என்ன ஆகும்", "missPayment"],
    ["மொத்தம் எவ்வளவு செலவு", "totalCost"],
  ]
  for (const [text, intent] of cases) it(`“${text}” → ${intent}`, () => expect(matchIntent(text)).toBe(intent))

  it("doesn't guess when it doesn't know", () => {
    expect(matchIntent("मौसम कैसा है")).toBeNull()
    expect(answerFor(null, "hi", terms(DEMO_LOAN))).toContain("अधिकारी")
  })

  it("answers only with her own loan's numbers, in every language", () => {
    const t = terms({ ...DEMO_LOAN, lateFee: 400, foreclosure: { pct: 3, withinMonths: 9 } })
    for (const lang of ["hi", "mr", "ta", "en"] as const) {
      expect(answerFor("missPayment", lang, t)).toContain("₹400")
      expect(answerFor("repayEarly", lang, t)).toContain("3%")
      expect(answerFor("totalCost", lang, t)).toContain("₹34,320")
      expect(answerFor("complaint", lang, t)).toContain(DEMO_LOAN.grievance)
    }
  })
})

describe("the lender's server", () => {
  it("computes the record's code exactly as the app does", () => {
    const facts = Object.fromEntries(
      FACTS.map((f) => [f, { fact: f, status: "passed", tries: 1, attempts: [{ q: f, heard: "x", value: 1, ok: true, via: "voice", at: 0, ms: 1000 }] }]),
    ) as unknown as Record<FactId, FactRecord>
    const r = buildRecord("hi", 1, facts, DEMO_LOAN, { voice: true, keepAudio: false }, 2)
    expect(serverCanonical(r)).toBe(canonical(r))
  })

  it("sample sessions are marked as samples", () => {
    const s = sampleSessions()
    expect(s.length).toBeGreaterThan(20)
    expect(s.every((x: { sample: boolean }) => x.sample)).toBe(true)
  })

  it("the dashboard flags coached sessions and finds the most confusing fee", async () => {
    process.env.DATA_DIR = (await import("node:os")).tmpdir() + "/samjha-test-" + Date.now()
    process.env.SEED_SAMPLES = "0"
    const { stats } = await import("../../server/index.mjs")
    const st = stats(sampleSessions())
    expect(st.flagged.length).toBeGreaterThan(0)
    expect(st.flagged.every((f: { officer: string }) => f.officer === "M. Kumari")).toBe(true)
    expect(["lateFee", "earlyPayoff"]).toContain(st.confusing.fact)
    expect(st.officers[0].score).toBeGreaterThan(0)
  })
})

describe("Ask Samjha in Kannada", () => {
  it("matches the five questions", () => {
    expect(matchIntent("ಕಂತು ತಪ್ಪಿದರೆ ಏನಾಗುತ್ತೆ")).toBe("missPayment")
    expect(matchIntent("ಕಂತು ಕಟ್ಟಲು ಆಗದಿದ್ದರೆ")).toBe("missPayment")
    expect(matchIntent("ಮೊದಲೇ ತೀರಿಸಬಹುದಾ")).toBe("repayEarly")
    expect(matchIntent("ಒಟ್ಟು ಖರ್ಚು ಎಷ್ಟು")).toBe("totalCost")
    expect(matchIntent("ಶುಲ್ಕ ಯಾಕೆ ಕಡಿತ ಆಯ್ತು")).toBe("fee")
    expect(matchIntent("ದೂರು ಎಲ್ಲಿ ಕೊಡಬೇಕು")).toBe("complaint")
  })
})
