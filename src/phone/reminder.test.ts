/*
  The reminder call two days before her first instalment: ONE question, "कल / परसों किश्त है,
  कितना देना है?", by voice or by the phone's keypad. Right or wrong, she hears the amount; a fact
  she missed in her check (the late fee) is said again; "पैसा नहीं है" can reach a person, only
  with her yes, through the support queue (never collections).
*/
import { describe, expect, it } from "vitest"
import { CALL_LINES, callStep, NATIVE_REVIEW_CALL, startCall, whenWord, type CallCtx, type CallEffect, type CallEvent, type CallState } from "./reminder"
import { saysNoMoney } from "@/lib/intent"
import { DEMO_LOAN, type Loan } from "@/lib/kfs"
import { rupees } from "@/lib/utils"

const LOAN: Loan = { ...DEMO_LOAN, graceDays: 5 }
const FIVE = ["hi", "mr", "ta", "kn", "en"] as const
type L5 = (typeof FIVE)[number]

const ctxOf = (lang: L5, o: Partial<CallCtx> = {}): CallCtx => ({ loan: LOAN, lang, daysToDue: 2, weak: [], callId: "call-1", ...o })
const heard = (...alts: string[]): CallEvent => ({ type: "heard", alts })
const keys = (digits: string): CallEvent => ({ type: "keys", digits })

function call(ctx: CallCtx, events: CallEvent[]) {
  const effects: CallEffect[] = []
  let out = startCall(ctx)
  let s: CallState = out.state
  effects.push(...out.effects)
  for (const ev of events) {
    out = callStep(s, ev, ctx)
    s = out.state
    effects.push(...out.effects)
  }
  const said = effects.flatMap((e) => (e.kind === "say" ? [e.text] : []))
  return { s, effects, said }
}

describe("one question, two days before", () => {
  it("says who is calling, that it isn't recorded, then asks the instalment without saying it", () => {
    for (const lang of FIVE) {
      const { s, said, effects } = call(ctxOf(lang), [])
      expect(said[0]).toBe(CALL_LINES[lang].hello(LOAN.lender))
      expect(said[1]).toBe(CALL_LINES[lang].ask(whenWord(2, lang)))
      expect(said.join(" ")).not.toContain(rupees(LOAN.emi))
      expect(effects[effects.length - 1]).toEqual({ kind: "listen" })
      expect(s.step).toBe("ask")
    }
  })

  it("'when' is today, tomorrow, the day after, or in N days", () => {
    expect([0, 1, 2, 3].map((d) => whenWord(d, "hi"))).toEqual(["आज", "कल", "परसों", "3 दिन बाद"])
    expect([0, 1, 2, 5].map((d) => whenWord(d, "en"))).toEqual(["today", "tomorrow", "the day after tomorrow", "in 5 days"])
    for (const lang of FIVE) for (const d of [0, 1, 2, 4]) expect(whenWord(d, lang).length).toBeGreaterThan(1)
  })
})

describe("her answer", () => {
  const RIGHT: Record<L5, string> = { hi: "दो हज़ार आठ सौ साठ", mr: "दोन हजार आठशे साठ", ta: "இரண்டாயிரத்து எண்ணூற்று அறுபது", kn: "ಎರಡು ಸಾವಿರದ ಎಂಟುನೂರ ಅರವತ್ತು", en: "twenty eight sixty" }

  it("the right amount, spoken, in five languages: she hears it's right, then 'is the money ready?'", () => {
    for (const lang of FIVE) {
      const { s, said } = call(ctxOf(lang), [heard(RIGHT[lang])])
      expect(s.outcome).toBe("right")
      expect(said).toContain(CALL_LINES[lang].right(rupees(LOAN.emi)))
      expect(said[said.length - 1]).toBe(CALL_LINES[lang].ready)
      expect(s.step).toBe("ready")
    }
  })

  it("on the keypad: 2860 then #", () => {
    expect(call(ctxOf("hi"), [keys("2860#")]).s.outcome).toBe("right")
  })

  it("a wrong amount: she is told the right one, and nothing is held against her", () => {
    const { s, said } = call(ctxOf("hi"), [heard("दो हज़ार छह सौ")])
    expect(s.outcome).toBe("wrong")
    expect(said).toContain(CALL_LINES.hi.wrong(rupees(2600), rupees(LOAN.emi)))
  })

  it("a fact she missed in her check comes back: the late fee, with the grace days", () => {
    const { said } = call(ctxOf("hi", { weak: ["lateFee"] }), [heard("2860")])
    expect(said).toContain(CALL_LINES.hi.late(rupees(LOAN.lateFee), 5))
    // not weak: not said
    expect(call(ctxOf("hi"), [heard("2860")]).said.some((l) => l === CALL_LINES.hi.late(rupees(LOAN.lateFee), 5))).toBe(false)
  })

  it("not understood: asked once more, then simply told; never guessed", () => {
    const one = call(ctxOf("hi"), [heard("हम्म")])
    expect(one.said[one.said.length - 1]).toBe(CALL_LINES.hi.again)
    expect(one.s.step).toBe("ask")
    const two = call(ctxOf("hi"), [heard("हम्म"), { type: "silence" }])
    expect(two.s.outcome).toBe("told")
    expect(two.said).toContain(CALL_LINES.hi.tell(rupees(LOAN.emi)))
    expect(two.s.step).toBe("ready")
  })
})

describe("'paisa nahi hai': a person, only with her yes", () => {
  it("is understood in five languages", () => {
    for (const t of ["पैसा नहीं है", "paisa nahi hai", "पैसे नाहीत", "பணம் இல்லை", "ಹಣ ಇಲ್ಲ", "I don't have the money", "no money"]) expect(saysNoMoney(t)).toBe(true)
    for (const t of ["हाँ, पैसा है", "पैसा तैयार है", "2860", "yes"]) expect(saysNoMoney(t)).toBe(false)
  })

  it("her yes sends only the loan, her language and the reason, to support", () => {
    for (const lang of FIVE) {
      const no = lang === "hi" ? "पैसा नहीं है" : lang === "mr" ? "पैसे नाहीत" : lang === "ta" ? "பணம் இல்லை" : lang === "kn" ? "ಹಣ ಇಲ್ಲ" : "no money"
      const { s, effects, said } = call(ctxOf(lang), [heard("2860"), heard(no), { type: "keys", digits: "1" }])
      const support = effects.filter((e) => e.kind === "support")
      expect(support).toEqual([{ kind: "support", request: { loanId: LOAN.id, lang, reason: "noMoney", sessionId: "call-1" } }])
      expect(said).toContain(CALL_LINES[lang].handoffYes)
      expect(effects[effects.length - 1]).toEqual({ kind: "hangup" })
      expect(s.step).toBe("done")
    }
  })

  it("her no sends nothing", () => {
    const { effects, said } = call(ctxOf("hi"), [heard("2860"), heard("पैसा नहीं है"), heard("नहीं")])
    expect(effects.some((e) => e.kind === "support")).toBe(false)
    expect(said).toContain(CALL_LINES.hi.handoffNo)
  })

  it("said straight away, instead of the amount: asked the same way", () => {
    const { s } = call(ctxOf("hi"), [heard("पैसा नहीं है")])
    expect(s.step).toBe("handoff")
  })

  it("money ready (or the keypad's 1, or quiet): thanks, and the call ends", () => {
    for (const ev of [heard("हाँ, तैयार है"), keys("1"), { type: "silence" } as CallEvent]) {
      const { s, effects } = call(ctxOf("hi"), [heard("2860"), ev])
      expect(s.step).toBe("done")
      expect(effects.some((e) => e.kind === "support")).toBe(false)
      expect(effects[effects.length - 1]).toEqual({ kind: "hangup" })
    }
  })

  it("the keypad's 2 on 'is the money ready?' means no money", () => {
    expect(call(ctxOf("hi"), [heard("2860"), keys("2")]).s.step).toBe("handoff")
  })
})

describe("the lines", () => {
  it("are there in five languages; Marathi, Tamil and Kannada need native review", () => {
    for (const lang of FIVE) {
      const L = CALL_LINES[lang]
      for (const line of [L.hello("Dhara"), L.ask("x"), L.right("₹1"), L.wrong("₹1", "₹2"), L.again, L.tell("₹1"), L.late("₹1", 5), L.late("₹1", null), L.ready, L.handoffAsk, L.handoffYes, L.handoffNo, L.bye]) expect(line.trim().length).toBeGreaterThan(3)
    }
    expect([...NATIVE_REVIEW_CALL].sort()).toEqual(["kn", "mr", "ta"])
  })
})

describe("she can stop these calls (DPDP: withdrawing is as easy as agreeing)", () => {
  it("9 on a menu, or 'don't call', in five languages: no more calls, and nothing else is sent", () => {
    const STOP: Record<L5, string> = { hi: "आगे से फ़ोन मत करना", mr: "पुन्हा फोन करू नका", ta: "இனிமே போன் பண்ணாதீங்க", kn: "ಮತ್ತೆ ಫೋನ್ ಮಾಡಬೇಡಿ", en: "please stop calling me" }
    for (const lang of FIVE) {
      for (const tail of [[keys("9")], [heard(STOP[lang])]]) {
        const { s, effects, said } = call(ctxOf(lang), [heard("2860"), ...tail])
        expect(effects.filter((e) => e.kind === "optOut")).toEqual([{ kind: "optOut", request: { loanId: LOAN.id, callId: "call-1" } }])
        expect(effects.some((e) => e.kind === "support")).toBe(false)
        expect(said).toContain(CALL_LINES[lang].stopped)
        expect(effects[effects.length - 1]).toEqual({ kind: "hangup" })
        expect(s.step).toBe("done")
      }
    }
  })

  it("said instead of the amount, too; and the 'is the money ready?' menu says how", () => {
    expect(call(ctxOf("hi"), [heard("फ़ोन मत करो")]).effects.some((e) => e.kind === "optOut")).toBe(true)
    for (const lang of FIVE) expect(CALL_LINES[lang].ready).toContain("9")
  })
})
