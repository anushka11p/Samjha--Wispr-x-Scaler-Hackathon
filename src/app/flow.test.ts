/*
  One borrower's whole session, run end to end with the voice switched off (she taps), to check
  what each step costs her. Her user has had little schooling and may not follow an idea even
  when it is repeated, so:
  - after the five facts the session ends: no extra questions
  - saying yes to everything still can't pass: of her two yes-or-no questions, one always has
    "no" for its answer, and a retry keeps that answer
  - "not sure" twice on one question: the officer explains it in person, no endless loop
  - she hears money, never a percentage or "APR"; the fee is explained once
*/
import { describe, expect, it, vi } from "vitest"
import { DEMO_LOAN, FACTS, KIND, terms, type Loan } from "@/lib/kfs"
import { LANGS, PACKS } from "@/lib/i18n"
import { SAKHI } from "@/lib/sakhi"
import type { Lang } from "@/lib/numbers"
import type { Question } from "@/lib/questions"
import { rupees } from "@/lib/utils"

const heard = vi.hoisted(() => ({ lines: [] as Array<{ text: string; phase: string }>, phase: (): string => "" }))

vi.mock("@/voice/speech", () => ({
  say: async (text: string) => {
    heard.lines.push({ text, phase: heard.phase() })
    return true
  },
  listen: async () => ({ alts: [], confidence: 0 }),
  canListen: () => false,
  mic: { stream: null, open: async () => false, startMeter() {}, stopMeter() {}, startClip() {}, stopClip: async () => null },
  hush: () => {},
  abortListening: () => {},
  stopListening: () => {},
  setVoicePrefs: () => {},
  setVoiceRate: () => {},
  usingNaturalVoice: () => false,
  voiceIssue: () => null,
  voiceStore: { get: () => ({ interim: "" }) },
  DEFAULT_SPEAKER: "test",
}))
vi.mock("@/voice/cloud", () => ({
  checkCloud: async () => {},
  API: "/api",
  cloudStore: { get: () => ({ server: false, agent: null }), subscribe: () => () => {} },
  recheckCloud: async () => {
    heard.lines.push({ text: "(server checked again)", phase: "" })
  },
}))
vi.mock("@/lib/sync", () => ({ sendSession: async () => null, flushOutbox: async () => {} }))
vi.stubGlobal("window", globalThis)

const { flow } = await import("./flow")
heard.phase = () => flow.get().phase

const t = terms(DEMO_LOAN)
const tick = () => new Promise((r) => setTimeout(r, 0))
async function settle() {
  for (let i = 0; i < 30; i++) await tick()
}

/** Officer hands over, she says yes to listening, skips her life's questions and goes through the five cards. */
async function start(loan: Loan = DEMO_LOAN, lang: Lang = "hi") {
  flow.restart()
  flow.setLoan(loan)
  flow.setLang(lang)
  await flow.beginSession()
  flow.officerStepsAway()
  flow.borrowerStart()
  await settle()
  flow.consentAnswer(true)
  await settle()
  flow.alone(true)
  await settle()
  flow.profileSkip()
  await settle()
  for (let i = 0; i < FACTS.length; i++) {
    flow.nextCard()
    await settle()
  }
}

/** Answer every question with pick(q) until the session ends; returns the questions she was asked. */
async function answerAll(pick: (q: Question) => number | boolean) {
  const asked: Question[] = []
  for (let guard = 0; guard < 40; guard++) {
    const s = flow.get()
    if (s.phase === "sealed" || s.phase === "handback") break
    expect(s.phase).toBe("pictures")
    asked.push(s.q!)
    flow.pickPicture(pick(s.q!))
    await settle()
  }
  return asked
}

describe("her session costs her no more than it must", () => {
  it("ends after the five facts: no extra questions", async () => {
    await start()
    const asked = await answerAll((q) => q.expected)
    expect(flow.get().phase).toBe("sealed")
    expect(asked.map((q) => q.fact).sort()).toEqual([...FACTS].sort())
    expect(asked).toHaveLength(FACTS.length)
  })

  it("saying yes to everything doesn't pass, and costs no extra question", async () => {
    for (let run = 0; run < 8; run++) {
      await start()
      const asked = await answerAll((q) => (q.kind === "yesno" ? true : q.expected))
      const s = flow.get()
      // one of her two yes-or-no questions has "no" for its answer…
      const yn = FACTS.filter((f) => KIND[f] === "yesno")
      const first = yn.map((f) => asked.find((q) => q.fact === f)!)
      expect(first.map((q) => q.expected).sort()).toEqual([false, true])
      const noFact = first.find((q) => q.expected === false)!.fact
      // …asked again the same way after a wrong answer, so a second yes is wrong too: the officer explains it
      expect(asked.filter((q) => q.fact === noFact).map((q) => q.expected)).toEqual([false, false])
      expect(s.facts[noFact].status).toBe("help")
      expect(s.phase).toBe("handback")
      expect(asked).toHaveLength(FACTS.length + 1)
      // the lender sees that she agreed when the answer was no
      expect(s.checks.trap).toEqual({ fact: noFact, agreed: true })
    }
    // eight whole sessions through the real store: about 5 s on a quiet machine, so the default limit failed it when busy
  }, 20_000)

  it("a second miss goes to the officer at once: the same explanation is not told a third time", async () => {
    heard.lines.length = 0
    await start()
    await answerAll((q) => (q.kind === "yesno" ? true : q.expected))
    const misses = heard.lines.filter((l) => l.phase === "reexplain").map((l) => l.text)
    expect(misses).toHaveLength(2)
    // first miss: told a simpler way, then asked again
    expect(misses[0].startsWith(PACKS.hi.say.wrong)).toBe(true)
    // second miss: the officer explains it in person
    expect(misses[1]).toBe(SAKHI.hi.officerNoted)
  })

  it("a borrower who catches the 'no' is recorded as not just agreeing", async () => {
    await start()
    await answerAll((q) => q.expected)
    const trap = flow.get().checks.trap
    expect(trap?.agreed).toBe(false)
    expect(["total", "earlyPayoff"]).toContain(trap?.fact)
  })

  it("'not sure' twice on one question: the officer explains it, and she moves on", async () => {
    await start()
    const first = flow.get().q!
    flow.pickNotSure()
    await settle()
    // thanked, explained a simpler way, asked again
    expect(flow.get().q!.id).toBe(first.id)
    expect(flow.get().phase).toBe("pictures")
    flow.pickNotSure()
    await settle()
    const s = flow.get()
    expect(s.facts[first.fact].status).toBe("help")
    expect(s.facts[first.fact].unsure).toBe(2)
    expect(s.q!.fact).not.toBe(first.fact)
    expect(s.checks.notSure).toBe(2)
  })
})

describe("what she hears is money, not finance", () => {
  it("no percentage and no 'APR' anywhere, in every language, even when the printed APR is wrong", async () => {
    for (const lang of LANGS) {
      heard.lines.length = 0
      await start({ ...DEMO_LOAN, printedApr: 20 }, lang)
      await answerAll((q) => q.expected)
      for (const l of heard.lines) expect(l.text, `${lang}: ${l.text}`).not.toMatch(/%|APR/)
    }
  }, 60_000)

  it("a printed APR that doesn't match is still raised, in plain words, on the total card", async () => {
    heard.lines.length = 0
    await start({ ...DEMO_LOAN, printedApr: 20 })
    const withGap = heard.lines.find((l) => l.phase === "explain" && l.text.includes(rupees(t.total)))!.text
    heard.lines.length = 0
    await start(DEMO_LOAN)
    const noGap = heard.lines.find((l) => l.phase === "explain" && l.text.includes(rupees(t.total)))!.text
    expect(withGap.length).toBeGreaterThan(noGap.length)
    expect(withGap).toMatch(/अधिकारी/)
  })

  it("the early-payoff charge is said in rupees: ₹2 on every ₹100 still owed", async () => {
    heard.lines.length = 0
    await start()
    const card = heard.lines.filter((l) => l.phase === "explain").map((l) => l.text)
    const payoff = card.find((x) => x.includes(rupees(100)))
    expect(payoff).toBeDefined()
    expect(payoff).toContain(rupees(2))
  })

  it("the fee is explained once on its card, not twice", async () => {
    heard.lines.length = 0
    await start()
    const card = heard.lines.find((l) => l.phase === "explain" && l.text.includes(rupees(t.inHand)))!.text
    expect(card.split(rupees(t.processingFee)).length - 1).toBe(1)
  })
})

describe("the officer's Check again button", () => {
  // the server's own check only knows the key is set, not whether Sarvam has credits left
  it("speaks a line after checking the server, so Sarvam itself is asked", async () => {
    flow.restart()
    await settle()
    const from = heard.lines.length
    await flow.checkVoiceAgain()
    await settle()
    const lines = heard.lines.slice(from).map((l) => l.text)
    expect(lines).toHaveLength(2)
    expect(lines[0]).toBe("(server checked again)")
    expect(lines[1]).not.toBe("")
  })
})
