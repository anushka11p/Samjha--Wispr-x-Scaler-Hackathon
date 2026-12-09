import { describe, expect, it } from "vitest"
import { parseDictation, applyDictated } from "./dictation"
import { DEMO_LOAN, apr, loanProblems, terms, type Loan } from "./kfs"
import { isCorrect, makeQuestion, payoffMonths } from "./questions"
import { buildRecord, canonical, decodeCopy, encodeCopy, loanFromRecord, sha256, snapshot, verify, type FactRecord } from "./record"
import { PACKS } from "./i18n"
import { FACTS, type FactId } from "./kfs"
import { mulberry32 } from "./utils"

const DEMO = { amount: 30000, fee: 600, months: 12, emi: 2860, lateFee: 250, pct: 2, within: 6 }

const META = { sid: "s1", kfs: "abcd", consentAt: 5, disclosed: [...FACTS] }

describe("officer dictation", () => {
  const cases: Array<[string, string, Partial<typeof DEMO>]> = [
    ["hi", "तीस हज़ार का लोन, छह सौ फीस, बारह महीने, अट्ठाईस सौ साठ की किश्त, लेट फीस ढाई सौ, छह महीने से पहले दो प्रतिशत", DEMO],
    ["hi", "30000 का लोन 600 फीस 12 महीने 2860 की किस्त लेट फीस 250 6 महीने से पहले 2%", DEMO],
    ["hi", "लोन तीस हज़ार, फीस छह सौ, बारह महीने, किश्त अट्ठाईस सौ साठ, लेट फीस ढाई सौ, छह महीने से पहले दो प्रतिशत", DEMO],
    ["hi", "लोन 30,000 रुपये प्रोसेसिंग फीस 600 टेन्योर 12 महीने हर महीने 2860 देरी पर 250 पहले 6 महीने में 2 परसेंट", DEMO],
    ["en", "Loan thirty thousand, fee six hundred, twelve months, EMI two thousand eight hundred sixty, late fee two fifty, two percent foreclosure within six months", DEMO],
    ["en", "Loan 30,000, processing fee 600, 12 months, EMI 2,860, late fee 250, 2% foreclosure within 6 months", DEMO],
    ["mr", "तीस हजार कर्ज, सहाशे फी, बारा महिने, अठ्ठावीसशे साठ हप्ता, उशिरा भरल्यास अडीचशे, सहा महिन्यांच्या आधी दोन टक्के", DEMO],
    ["hi", "पचास हज़ार का लोन और अठारह महीने", { amount: 50000, months: 18 }],
    ["hi", "फीस छह सौ बारह महीने", { fee: 600, months: 12 }],
    ["hi", "एक साल का लोन", { months: 12 }],
    ["en", "no foreclosure charge", { pct: 0 }],
    ["hi", "30000 600 12 2860 250 2 6", DEMO],
  ]
  for (const [lang, text, want] of cases)
    it(`${lang}: “${text}”`, () => {
      const got = parseDictation(text, lang as "hi" | "en" | "mr")
      const map: Record<string, number | undefined> = { amount: got.amount, fee: got.fee, months: got.months, emi: got.emi, lateFee: got.lateFee, pct: got.pct, within: got.within }
      for (const [k, v] of Object.entries(want)) expect(map[k], k).toBe(v)
    })

  it("half a sentence fills only what it heard, without guessing", () => {
    const got = parseDictation("तीस हज़ार का लोन छह सौ", "hi")
    expect(got.amount).toBe(30000)
    expect(got.fee).toBeUndefined()
  })

  it("merges into the loan and keeps what wasn't said", () => {
    const l = applyDictated(DEMO_LOAN, { amount: 50000, months: 18 })
    expect(l.amount).toBe(50000)
    expect(l.months).toBe(18)
    expect(l.emi).toBe(DEMO_LOAN.emi)
  })
})

describe("loan terms", () => {
  it("works out the demo loan the way its KFS states it", () => {
    const t = terms(DEMO_LOAN)
    expect(t.inHand).toBe(29400)
    expect(t.total).toBe(34320)
    expect(t.cost).toBe(4920)
    expect(t.apr).toBeCloseTo(29.6, 1)
  })
  it("APR of a zero-cost loan is zero, and of a pricier one is higher", () => {
    expect(apr(12000, 1000, 12)).toBe(0)
    expect(apr(29400, 3000, 12)).toBeGreaterThan(apr(29400, 2860, 12))
  })
  it("flags numbers that can't be taught", () => {
    expect(loanProblems(DEMO_LOAN)).toEqual([])
    expect(loanProblems({ ...DEMO_LOAN, emi: 100 })).not.toEqual([])
    expect(loanProblems({ ...DEMO_LOAN, foreclosure: { pct: 2, withinMonths: 12 } })).not.toEqual([])
    expect(loanProblems({ ...DEMO_LOAN, foreclosure: { pct: 0, withinMonths: 0 } })).toEqual([])
  })
})

const CUSTOM: Loan = { ...DEMO_LOAN, amount: 50000, processingFee: 0, months: 18, emi: 3400, lateFee: 400, foreclosure: { pct: 3, withinMonths: 9 } }

describe("questions from any loan", () => {
  const t = terms(CUSTOM)
  it("asks about this loan's numbers", () => {
    const rnd = mulberry32(7)
    expect(makeQuestion("inHand", t, rnd).expected).toBe(50000)
    expect(makeQuestion("monthly", t, rnd).expected).toBe(3400)
    // the total is a meaning check: "more than you borrowed?" is yes, "only what you borrowed?" is no
    const tq = makeQuestion("total", t, rnd)
    expect(tq.kind).toBe("yesno")
    expect(tq.expected).toBe(tq.variant === 0)
    expect(makeQuestion("total", t, rnd, tq).expected).toBe(tq.variant !== 0)
    const late = makeQuestion("lateFee", t, rnd)
    expect(late.expected).toBe(400 * (late.n ?? 0))
  })
  it("picture choices are distinct and include the right answer", () => {
    const rnd = mulberry32(3)
    for (const f of ["inHand", "monthly", "total", "lateFee"] as FactId[]) {
      for (let i = 0; i < 20; i++) {
        const q = makeQuestion(f, t, rnd)
        expect(new Set(q.choices).size).toBe(q.choices.length)
        expect(q.choices).toContain(q.expected)
      }
    }
  })
  it("early payoff: the window comes from the loan, and a wrong answer flips the side", () => {
    const { before, after } = payoffMonths(t)
    expect(before).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(after[0]).toBe(10)
    const rnd = mulberry32(11)
    for (let i = 0; i < 30; i++) {
      const q = makeQuestion("earlyPayoff", t, rnd)
      expect(q.month).not.toBe(9)
      expect(q.expected).toBe((q.month ?? 0) < 9)
      const again = makeQuestion("earlyPayoff", t, rnd, q)
      expect((again.month ?? 0) < 9).not.toBe((q.month ?? 0) < 9)
      expect(isCorrect(q, q.expected)).toBe(true)
    }
  })
  it("no early-payoff charge: the answer is always no", () => {
    const free = terms({ ...CUSTOM, foreclosure: { pct: 0, withinMonths: 9 } })
    for (let i = 0; i < 10; i++) expect(makeQuestion("earlyPayoff", free, mulberry32(i)).expected).toBe(false)
  })
  it("every language explains this loan with its own numbers", () => {
    for (const lang of ["hi", "mr", "ta", "en"] as const) {
      const fx = PACKS[lang].facts(t)
      expect(fx.monthly.explain).toContain("₹3,400")
      expect(fx.total.explain).toContain("₹61,200")
      expect(fx.earlyPayoff.explain).toContain("3%")
      expect(fx.earlyPayoff.explain).toContain("9")
      expect(fx.inHand.explain).not.toContain("₹0")
    }
  })
})

describe("the record and her copy", () => {
  const passed = (f: FactId, value: number | boolean): FactRecord => ({
    fact: f,
    status: "passed",
    tries: 1,
    attempts: [{ q: f + "-1", heard: String(value), value, ok: true, via: "voice", at: 1000, ms: 2000 }],
  })
  const facts = Object.fromEntries(FACTS.map((f) => [f, passed(f, f === "earlyPayoff" ? true : 1)])) as Record<FactId, FactRecord>

  it("keeps only her first name, the loan's numbers and her consent", () => {
    const r = buildRecord("hi", 1, facts, DEMO_LOAN, { voice: true, keepAudio: false }, META, 2)
    expect(r.borrower).toBe("Sunita")
    expect(r.loan.emi).toBe(2860)
    expect(r.consent).toEqual({ voice: 1, keepAudio: 0, at: 5 })
    expect(loanFromRecord(r).foreclosure).toEqual(DEMO_LOAN.foreclosure)
  })

  it("round-trips through the QR link, and any edit breaks the integrity code", async () => {
    const r = buildRecord("ta", 1, facts, CUSTOM, { voice: true, keepAudio: true }, META, 2)
    const h = await sha256(canonical(r))
    const back = decodeCopy(encodeCopy(r, h))
    expect(back).not.toBeNull()
    expect(await verify(back!.r, back!.h)).toBe(true)
    const edited = { ...back!.r, loan: { ...back!.r.loan, late: 100 } }
    expect(await verify(edited, back!.h)).toBe(false)
  })

  it("v3 carries no transcript, only grades, disclosure and the KFS fingerprint", () => {
    const withApprox = { ...facts, monthly: { ...facts.monthly, attempts: [{ ...facts.monthly.attempts[0], value: 2850, grade: "approx" as const }] } }
    const r = buildRecord("hi", 1, withApprox, DEMO_LOAN, { voice: true, keepAudio: false }, META, 2)
    expect(r.v).toBe(3)
    expect(JSON.stringify(r)).not.toContain('"heard"')
    expect(r.kfs).toBe("abcd")
    expect(r.facts.find((f) => f.f === "monthly")?.g).toBe("approx")
    expect(r.facts.find((f) => f.f === "inHand")?.g).toBe("exact")
    expect(r.facts.every((f) => f.d === 1)).toBe(true)
  })

  it("old v2 copies still verify", async () => {
    const v2 = {
      v: 2 as const,
      loan: snapshot(DEMO_LOAN),
      borrower: "Sunita",
      lang: "hi" as const,
      consent: { voice: 1 as const, keepAudio: 0 as const },
      started: 1,
      sealed: 2,
      facts: FACTS.map((f) => ({ f, ok: 1 as const, n: 1, heard: "x", val: 1, via: "voice" as const })),
    }
    const h = await sha256(canonical(v2))
    const back = decodeCopy(encodeCopy(v2, h))
    expect(back).not.toBeNull()
    expect(await verify(back!.r, h)).toBe(true)
  })

  it("rejects links from the old format or garbage", () => {
    expect(decodeCopy("not-a-copy")).toBeNull()
  })
})

describe("officer dictation in more languages", () => {
  const base = { amount: 30000, fee: 600, months: 12, emi: 2860, lateFee: 250 }
  const cases: Array<[string, "te" | "bn" | "gu"]> = [
    ["లోన్ ముప్పై వేలు, ఫీజు ఆరు వందలు, పన్నెండు నెలలు, నెలకు రెండు వేల ఎనిమిది వందల అరవై, ఆలస్య రుసుము రెండు వందల యాభై", "te"],
    ["లోన్ 30000, ఫీజు 600, 12 నెలలు, వాయిదా 2860, ఆలస్య రుసుము 250", "te"],
    ["লোন ত্রিশ হাজার, ফি ছয়শো, বারো মাস, কিস্তি দুই হাজার আটশো ষাট, দেরির ফি আড়াইশো", "bn"],
    ["લોન 30000, ફી 600, 12 મહિના, હપ્તો 2860, મોડું ફી 250", "gu"],
  ]
  for (const [text, lang] of cases) it(`${lang}: ${text.slice(0, 24)}…`, () => expect(parseDictation(text, lang)).toMatchObject(base))
})

describe("officer dictation in Tamil and Kannada", () => {
  const all = { amount: 30000, fee: 600, months: 12, emi: 2860, lateFee: 250, within: 6, pct: 2 }
  const cases: Array<[string, "ta" | "kn"]> = [
    ["முப்பதாயிரம் கடன், அறுநூறு கட்டணம், பன்னிரண்டு மாசம், இரண்டாயிரத்து எண்ணூற்று அறுபது தவணை, தாமதக் கட்டணம் இருநூற்று ஐம்பது, ஆறு மாசத்துக்குள்ள இரண்டு சதவீதம்", "ta"],
    ["கடன் 30000, பிராசஸிங் ஃபீஸ் 600, 12 மாசம், தவணை 2860, தாமதம் 250, 6 மாசத்துக்குள் 2 சதவீதம்", "ta"],
    ["ಮೂವತ್ತು ಸಾವಿರ ಸಾಲ, ಆರುನೂರು ಶುಲ್ಕ, ಹನ್ನೆರಡು ತಿಂಗಳು, ಎರಡು ಸಾವಿರದ ಎಂಟುನೂರ ಅರವತ್ತು ಕಂತು, ತಡವಾದರೆ ಇನ್ನೂರ ಐವತ್ತು, ಆರು ತಿಂಗಳೊಳಗೆ ಎರಡು ಶೇಕಡಾ", "kn"],
    ["ಸಾಲ 30000, ಪ್ರೊಸೆಸಿಂಗ್ ಫೀ 600, 12 ತಿಂಗಳು, ಕಂತು 2860, ತಡ ಶುಲ್ಕ 250, 6 ತಿಂಗಳ ಮೊದಲು 2 ಶೇಕಡಾ", "kn"],
  ]
  for (const [text, lang] of cases) it(`${lang}: ${text.slice(0, 24)}…`, () => expect(parseDictation(text, lang)).toEqual(all))
})
