/*
  The callback after her missed call (callback.ts). A missed call asks for a call back, nothing
  more: until she says she can talk alone and says yes to talking about her loan, nothing about a
  loan is said, and the call holds no loan to say. Then the six digits her officer gave her, typed
  on the keypad, link the call to her session once; the check goes on with the same machine as the
  browser, her two answers carried in. Every way out ends the call with nothing about her said.
*/
import { describe, expect, it } from "vitest"
import { CALLBACK_LINES, callbackStep, NATIVE_REVIEW_CALLBACK, startCallback, type CallbackEffect, type CallbackEvent, type CallbackState } from "./callback"
import { runCallback } from "./adapter"
import type { CallEvent, CallLang } from "./reminder"

const FIVE: CallLang[] = ["hi", "mr", "ta", "kn", "en"]
const ctx = (lang: CallLang = "hi") => ({ lang, callId: "call-0001-aaaa" })
const keys = (digits: string): CallbackEvent => ({ type: "keys", digits })
const heard = (...alts: string[]): CallbackEvent => ({ type: "heard", alts })
const ok: CallbackEvent = { type: "redeemed", r: { result: "ok", code: "ACDEFH", key: "k".repeat(32) } }

/** A call from its start, through these events: every effect, and the state at the end. */
function call(events: CallbackEvent[], lang: CallLang = "hi") {
  let { state, effects } = startCallback(ctx(lang))
  const all: CallbackEffect[] = [...effects]
  for (const ev of events) {
    ;({ state, effects } = callbackStep(state, ev, ctx(lang)))
    all.push(...effects)
  }
  return { state, effects: all, said: all.flatMap((e) => (e.kind === "say" ? [e.text] : [])), kinds: all.map((e) => e.kind) }
}

// words that would tell whoever picked up that she has a loan
const LOAN_WORDS: Record<CallLang, string[]> = {
  hi: ["लोन", "कर्ज", "क़र्ज़", "किश्त", "ऋण"],
  mr: ["कर्ज", "हप्ता", "लोन"],
  ta: ["கடன்", "தவணை", "லோன்"],
  kn: ["ಸಾಲ", "ಕಂತು", "ಲೋನ್"],
  en: ["loan", "instalment", "lender"],
}
const private_ = (text: string, lang: CallLang) => !text.includes("₹") && !LOAN_WORDS[lang].some((w) => text.toLowerCase().includes(w))

describe("before she says she is alone: nothing about a loan", () => {
  it("the first lines name only Samjha and ask whether she can talk alone, in five languages", () => {
    for (const lang of FIVE) {
      const c = call([], lang)
      expect(c.said).toEqual([CALLBACK_LINES[lang].hello, CALLBACK_LINES[lang].private])
      for (const t of c.said) expect(private_(t, lang), `${lang}: ${t}`).toBe(true)
      expect(c.kinds).toEqual(["say", "say", "listen"])
    }
  })

  it("not alone: a safer time or the branch, then goodbye; nothing about a loan, in five languages", () => {
    for (const lang of FIVE) {
      const c = call([keys("2"), keys("2")], lang)
      expect(c.effects).toContainEqual({ kind: "callBack", at: "evening" })
      expect(c.kinds[c.kinds.length - 1]).toBe("hangup")
      expect(c.state.outcome).toBe("later")
      for (const t of c.said) expect(private_(t, lang), `${lang}: ${t}`).toBe(true)
      expect(c.kinds).not.toContain("redeem")
    }
  })

  it("the three safer times, by key or said aloud", () => {
    expect(call([keys("2"), keys("1")]).effects).toContainEqual({ kind: "callBack", at: "hour" })
    expect(call([keys("2"), keys("3")]).effects).toContainEqual({ kind: "callBack", at: "morning" })
    expect(call([heard("नहीं, अभी नहीं"), heard("तीन")]).effects).toContainEqual({ kind: "callBack", at: "morning" })
  })

  it("silence: asked once more, then goodbye, with no call back set", () => {
    const c = call([{ type: "silence" }, { type: "silence" }])
    expect(c.said.filter((t) => t === CALLBACK_LINES.hi.private)).toHaveLength(2)
    expect(c.said[c.said.length - 1]).toBe(CALLBACK_LINES.hi.silenceBye)
    expect(c.kinds).not.toContain("callBack")
    expect(c.state.outcome).toBe("silent")
  })

  it("a hang-up at any step: nothing set, nothing sent", () => {
    for (const before of [[], [keys("1")], [keys("1"), keys("1")], [keys("2")]]) {
      const c = call([...before, { type: "hangup" }])
      expect(c.state.step).toBe("done")
      expect(c.kinds.filter((k) => k !== "say" && k !== "listen")).toEqual([])
    }
  })

  it("'don't call me', said or 9 on a menu, stops the calls", () => {
    for (const ev of [heard("फ़ोन मत करना"), keys("9")]) {
      const c = call([ev])
      expect(c.effects).toContainEqual({ kind: "optOut", callId: "call-0001-aaaa" })
      expect(c.said[c.said.length - 1]).toBe(CALLBACK_LINES.hi.stopped)
      expect(c.state.outcome).toBe("stopped")
    }
  })
})

describe("alone: her yes, then the six digits", () => {
  it("her no to talking about her loan ends the call; nothing is asked or sent", () => {
    const c = call([keys("1"), keys("2")])
    expect(c.said).toContain(CALLBACK_LINES.hi.consent)
    expect(c.said[c.said.length - 1]).toBe(CALLBACK_LINES.hi.declined)
    expect(c.kinds).not.toContain("redeem")
    expect(c.state.outcome).toBe("declined")
  })

  it("the consent says she is listened to only to understand her, and nothing is recorded", () => {
    expect(CALLBACK_LINES.en.consent).toMatch(/only to understand/)
    expect(CALLBACK_LINES.en.consent).toMatch(/nothing is recorded/)
  })

  it("yes by voice too: हाँ / yes", () => {
    expect(call([heard("हाँ"), heard("हाँ जी")]).said).toContain(CALLBACK_LINES.hi.code)
    expect(call([heard("yes"), heard("yes")], "en").said).toContain(CALLBACK_LINES.en.code)
  })

  it("six digits and #: checked once, for this call; then the same check as the browser, her answers carried in", () => {
    const c = call([keys("1"), keys("1"), keys("482913#")])
    expect(c.effects).toContainEqual({ kind: "redeem", digits: "482913", callId: "call-0001-aaaa" })
    expect(c.state.step).toBe("checking")
    const d = callbackStep(c.state, ok, ctx())
    expect(d.state).toMatchObject({ step: "linked", outcome: "linked" })
    expect(d.effects).toEqual([
      { kind: "say", text: CALLBACK_LINES.hi.linked, lang: "hi" },
      { kind: "begin", code: "ACDEFH", key: "k".repeat(32), alone: true, consent: { voice: true, keepAudio: false } },
    ])
  })

  it("said aloud, the digits are not taken: she is asked to press them", () => {
    const c = call([keys("1"), keys("1"), heard("चार आठ दो नौ एक तीन")])
    expect(c.said[c.said.length - 1]).toBe(CALLBACK_LINES.hi.typeIt)
    expect(c.kinds).not.toContain("redeem")
  })

  it("not six digits: asked again; three tries in all, then the officer", () => {
    const c = call([keys("1"), keys("1"), keys("4829#"), keys("1#"), keys("#")])
    expect(c.said.filter((t) => t === CALLBACK_LINES.hi.codeShape)).toHaveLength(2)
    expect(c.said[c.said.length - 1]).toBe(CALLBACK_LINES.hi.noCode)
    expect(c.kinds).not.toContain("redeem")
  })

  it("digits that don't match: three tries, then the officer; expired, spent, locked or offline end the call with why", () => {
    const none: CallbackEvent = { type: "redeemed", r: { result: "none" } }
    const c = call([keys("1"), keys("1"), keys("111111#"), none, keys("222222#"), none, keys("333333#"), none])
    expect(c.said.filter((t) => t === CALLBACK_LINES.hi.codeAgain)).toHaveLength(2)
    expect(c.said[c.said.length - 1]).toBe(CALLBACK_LINES.hi.noCode)
    expect(c.kinds[c.kinds.length - 1]).toBe("hangup")
    expect(c.state.outcome).toBe("noCode")
    for (const [result, line] of [["expired", "expired"], ["used", "used"], ["locked", "noCode"], ["offline", "offline"]] as const) {
      const e = call([keys("1"), keys("1"), keys("482913#"), { type: "redeemed", r: { result } }])
      expect(e.said[e.said.length - 1]).toBe(CALLBACK_LINES.hi[line])
      expect(e.kinds[e.kinds.length - 1]).toBe("hangup")
      expect(e.kinds).not.toContain("begin")
    }
  })

  it("on the code step a 9 is a digit, not a stop", () => {
    const c = call([keys("1"), keys("1"), keys("999999#")])
    expect(c.effects).toContainEqual({ kind: "redeem", digits: "999999", callId: "call-0001-aaaa" })
  })
})

describe("over a line", () => {
  it("runs the call; the server is asked once; the check takes the line over when the session opens", async () => {
    const said: string[] = []
    const answers: CallEvent[] = [{ type: "keys", digits: "1" }, { type: "keys", digits: "1" }, { type: "keys", digits: "482913#" }]
    let hungUp = false
    const asked: string[] = []
    const end: CallbackState = await runCallback(
      { say: async (t) => void said.push(t), listen: async () => answers.shift() ?? { type: "hangup" }, hangup: () => void (hungUp = true) },
      ctx(),
      { redeem: async (d) => (asked.push(d), { result: "ok", code: "ACDEFH", key: "k".repeat(32) }) },
    )
    expect(asked).toEqual(["482913"])
    expect(end.step).toBe("linked")
    expect(said[said.length - 1]).toBe(CALLBACK_LINES.hi.linked)
    expect(hungUp).toBe(false)
  })
})

describe("lines", () => {
  it("every line in five languages; Marathi, Tamil and Kannada need native review", () => {
    const keysOf = (l: CallLang) => Object.keys(CALLBACK_LINES[l]).sort()
    for (const lang of FIVE) {
      expect(keysOf(lang)).toEqual(keysOf("en"))
      for (const [k, v] of Object.entries(CALLBACK_LINES[lang])) if (typeof v === "string") expect(v.trim(), `${lang}.${k}`).not.toBe("")
    }
    expect(NATIVE_REVIEW_CALLBACK).toEqual(["mr", "ta", "kn"])
  })
})
