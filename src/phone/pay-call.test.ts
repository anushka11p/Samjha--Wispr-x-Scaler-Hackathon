/*
  "पैसा दे दूँ?" on the reminder call: Sakhi works it out with her own numbers, the same rule as
  in the app (sarathi.ts), by voice or keypad. A red day asks whether to tell the officer; only her
  yes sends the support request, and nothing about her money is in it.
*/
import { describe, expect, it } from "vitest"
import { DEMO_LOAN } from "@/lib/kfs"
import { CALL_LINES, type CallEvent, type CallLang } from "./reminder"
import { PAY_LANGS, payStep, startPayCall, type PayCtx, type PayEffect, type PayState } from "./pay-call"

const ctx = (lang: CallLang = "hi"): PayCtx => ({ loan: { ...DEMO_LOAN, graceDays: 5 }, lang, daysToDue: 2, weak: [], callId: "call-1" })

/** a whole call: her answers in order; what Sakhi said, what was done, and the end */
function call(answers: CallEvent[], c = ctx()) {
  let { state, effects } = startPayCall(c)
  const all: PayEffect[] = [...effects]
  for (const a of answers) {
    if (state.step === "done") break
    ;({ state, effects } = payStep(state, a, c))
    all.push(...effects)
  }
  const said = all.flatMap((e) => (e.kind === "say" ? [e.text] : []))
  return { state: state as PayState, all, said, support: all.filter((e) => e.kind === "support") }
}
const keys = (digits: string): CallEvent => ({ type: "keys", digits })
const words = (t: string): CallEvent => ({ type: "heard", alts: [t] })

describe("'paisa de doon?' on the call", () => {
  it("asks her numbers one at a time, voice or keypad, and says each back", () => {
    const { said } = call([keys("1000"), words("पाँच सौ")])
    expect(said[0]).toContain("अभी हाथ में कितने पैसे हैं?")
    expect(said[0]).toContain("हैश")
    expect(said[1]).toContain("₹1,000")
    expect(said[1]).toContain("ज़रूरी खर्च")
    expect(said[2]).toContain("₹500")
  })

  it("red: the late fee from her paper, then whether to tell the officer; her yes (1) sends support, said as help, not collections", () => {
    const { state, said, support, all } = call([keys("1000"), keys("500"), words("कुछ नहीं"), keys("1")])
    expect(state.light).toBe("red")
    expect(said.some((x) => x.includes("₹250") && x.includes(CALL_LINES.hi.handoffAsk))).toBe(true)
    expect(support).toEqual([{ kind: "support", request: { loanId: DEMO_LOAN.id, lang: "hi", reason: "sarathi", sessionId: "call-1" } }])
    expect(said.at(-1)).toContain("वसूली के लिए नहीं")
    expect(all.at(-1)).toEqual({ kind: "hangup" })
  })

  it("red, and her no: nothing is sent", () => {
    const { support, said } = call([keys("1000"), keys("500"), keys("0"), words("नहीं")])
    expect(support).toEqual([])
    expect(said.at(-1)).toContain(CALL_LINES.hi.handoffNo.split("।")[0])
  })

  it("green: pay, and what is left; no officer, nothing sent", () => {
    const { state, said, support } = call([keys("6000"), keys("1000"), keys("0")])
    expect(state.light).toBe("green")
    expect(said.some((x) => x.includes("₹2,140"))).toBe(true)
    expect(support).toEqual([])
    expect(state.step).toBe("done")
  })

  it("amber: money she is sure of comes inside the grace days on her paper", () => {
    const { state, support } = call([keys("1000"), keys("0"), keys("3000"), keys("4"), keys("1")])
    expect(state.light).toBe("amber")
    expect(support).toEqual([])
  })

  it("money she isn't sure of isn't counted", () => {
    const { state } = call([keys("1000"), keys("0"), keys("3000"), keys("4"), keys("2")])
    expect(state.light).toBe("red")
  })

  it("not heard: the question once more, then goodbye, nothing sent", () => {
    const { said, state, support } = call([{ type: "silence" }, { type: "silence" }])
    expect(said[1]).toContain("अभी हाथ में कितने पैसे हैं?")
    expect(state.step).toBe("done")
    expect(support).toEqual([])
  })

  it("in five languages, and never a percentage", () => {
    expect(PAY_LANGS).toEqual(["hi", "mr", "ta", "kn", "en"])
    for (const lang of PAY_LANGS) {
      const { said } = call([keys("1000"), keys("500"), keys("0"), keys("1")], ctx(lang))
      expect(said.length, lang).toBeGreaterThan(3)
      for (const x of said) expect(x, lang).not.toMatch(/%|APR/)
    }
  })
})
