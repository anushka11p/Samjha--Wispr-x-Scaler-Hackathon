import { describe, expect, it } from "vitest"
import { parseDictation, applyDictated } from "./dictation"
import { DEMO_LOAN, apr, loanProblems, terms, type Loan } from "./kfs"
import { isCorrect, makeQuestion, payoffMonths } from "./questions"
import { buildRecord, canonical, decodeCopy, encodeCopy, loanFromRecord, sha256, snapshot, verify, type FactRecord } from "./record"
import { PACKS } from "./i18n"
import { FACTS, type FactId } from "./kfs"
import { mulberry32 } from "./utils"
import type { Lang } from "./numbers"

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
    // a retry keeps its right answer, so saying "yes" again can't pass the "no" question
    expect(makeQuestion("total", t, rnd, tq).expected).toBe(tq.variant === 0)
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
  it("early payoff: the window comes from the loan, and a retry stays on the same side", () => {
    const { before, after } = payoffMonths(t)
    expect(before).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(after[0]).toBe(10)
    const rnd = mulberry32(11)
    for (let i = 0; i < 30; i++) {
      const q = makeQuestion("earlyPayoff", t, rnd)
      expect(q.month).not.toBe(9)
      expect(q.expected).toBe((q.month ?? 0) < 9)
      const again = makeQuestion("earlyPayoff", t, rnd, q)
      expect((again.month ?? 0) < 9).toBe((q.month ?? 0) < 9)
      expect(again.expected).toBe(q.expected)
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
      // a percentage said as money: ₹3 on every ₹100 still owed
      expect(fx.earlyPayoff.explain).toContain("₹3 ")
      expect(fx.earlyPayoff.explain).toContain("₹100")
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
    expect(r.borrower).toBe("Mohana")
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
      borrower: "Mohana",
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

describe("officer dictation in Punjabi, Malayalam and Odia", () => {
  // Machine-drafted sentences in the shapes a recogniser writes: number words, digits, and the English
  // loan words officers use, in the language's own script or in Latin letters. Native review still needed.
  const all = { amount: 30000, fee: 600, months: 12, emi: 2860, lateFee: 250, within: 6, pct: 2 }
  const cases: Array<[string, string, "pa" | "ml" | "or"]> = [
    ["field word first", "ਲੋਨ ਤੀਹ ਹਜ਼ਾਰ, ਫੀਸ ਛੇ ਸੌ, ਬਾਰਾਂ ਮਹੀਨੇ, ਕਿਸ਼ਤ ਦੋ ਹਜ਼ਾਰ ਅੱਠ ਸੌ ਸੱਠ, ਲੇਟ ਫੀਸ ਢਾਈ ਸੌ, ਛੇ ਮਹੀਨਿਆਂ ਦੇ ਅੰਦਰ ਦੋ ਪ੍ਰਤੀਸ਼ਤ", "pa"],
    ["digits", "ਲੋਨ 30000, ਪ੍ਰੋਸੈਸਿੰਗ ਫੀਸ 600, 12 ਮਹੀਨੇ, ਕਿਸ਼ਤ 2860, ਲੇਟ ਫੀਸ 250, 6 ਮਹੀਨੇ ਤੋਂ ਪਹਿਲਾਂ 2 ਪ੍ਰਤੀਸ਼ਤ", "pa"],
    ["English words in Gurmukhi", "ਤੀਹ ਹਜ਼ਾਰ ਦਾ ਲੋਨ, ਛੇ ਸੌ ਪ੍ਰੋਸੈਸਿੰਗ ਫ਼ੀਸ, ਬਾਰਾਂ ਮਹੀਨੇ, ਈਐਮਆਈ ਦੋ ਹਜ਼ਾਰ ਅੱਠ ਸੌ ਸੱਠ, ਲੇਟ ਫ਼ੀਸ ਢਾਈ ਸੌ, ਛੇ ਮਹੀਨੇ ਤੋਂ ਪਹਿਲਾਂ ਦੋ ਪਰਸੈਂਟ", "pa"],
    ["English words in Latin letters", "loan 30000, processing fee 600, 12 ਮਹੀਨੇ, EMI 2860, late fee 250, 6 ਮਹੀਨੇ ਤੋਂ ਪਹਿਲਾਂ 2%", "pa"],
    ["monthly instalment, fine after the amount", "ਤੀਹ ਹਜ਼ਾਰ ਲੋਨ, ਛੇ ਸੌ ਫੀਸ, ਬਾਰਾਂ ਮਹੀਨੇ, ਮਹੀਨਾਵਾਰ ਕਿਸ਼ਤ ਦੋ ਹਜ਼ਾਰ ਅੱਠ ਸੌ ਸੱਠ, ਦੇਰੀ ਹੋਣ ਤੇ ਢਾਈ ਸੌ ਜੁਰਮਾਨਾ, ਛੇ ਮਹੀਨੇ ਤੋਂ ਪਹਿਲਾਂ ਦੋ ਪ੍ਰਤੀਸ਼ਤ", "pa"],
    ["field word first", "ലോൺ മുപ്പതിനായിരം, ഫീസ് അറുനൂറ്, പന്ത്രണ്ട് മാസം, തവണ രണ്ടായിരത്തി എണ്ണൂറ്റി അറുപത്, പിഴ ഇരുന്നൂറ്റമ്പത്, ആറ് മാസത്തിനുള്ളിൽ രണ്ട് ശതമാനം", "ml"],
    ["digits", "ലോൺ 30000, പ്രോസസ്സിംഗ് ഫീസ് 600, 12 മാസം, തവണ 2860, പിഴ 250, 6 മാസത്തിന് മുൻപ് 2 ശതമാനം", "ml"],
    ["English words in Malayalam script", "മുപ്പതിനായിരം രൂപ ലോൺ, അറുനൂറ് രൂപ പ്രോസസ്സിംഗ് ഫീസ്, പന്ത്രണ്ട് മാസം, ഇഎംഐ രണ്ടായിരത്തി എണ്ണൂറ്റി അറുപത്, ലേറ്റ് ഫീസ് ഇരുന്നൂറ്റമ്പത്, ആറ് മാസത്തിന് മുൻപ് രണ്ട് പെർസെന്റ്", "ml"],
    ["English words in Latin letters", "loan 30000, processing fee 600, 12 മാസം, EMI 2860, late fee 250, 6 മാസത്തിനുള്ളിൽ 2%", "ml"],
    ["monthly instalment, fine after the amount", "ലോൺ 30000, ഫീസ് 600, 12 മാസം, മാസത്തവണ 2860, വൈകിയാൽ 250 പിഴ, 6 മാസത്തിന് മുൻപ് 2 ശതമാനം", "ml"],
    ["field word first", "ଲୋନ ତିରିଶ ହଜାର, ଫି ଛଅଶହ, ବାର ମାସ, କିସ୍ତି ଦୁଇ ହଜାର ଆଠଶହ ଷାଠିଏ, ଜୋରିମାନା ଦୁଇଶହ ପଚାଶ, ଛଅ ମାସ ଭିତରେ ଦୁଇ ପ୍ରତିଶତ", "or"],
    ["digits", "ଲୋନ 30000, ପ୍ରୋସେସିଂ ଫି 600, 12 ମାସ, କିସ୍ତି 2860, ବିଳମ୍ବ ଫି 250, 6 ମାସ ପୂର୍ବରୁ 2 ପ୍ରତିଶତ", "or"],
    ["English words in Odia script", "ତିରିଶ ହଜାର ଟଙ୍କା ଲୋନ, ଛଅଶହ ଟଙ୍କା ପ୍ରୋସେସିଂ ଫି, ବାର ମାସ, ଇଏମଆଇ ଦୁଇ ହଜାର ଆଠଶହ ଷାଠିଏ, ଲେଟ ଫି ଦୁଇଶହ ପଚାଶ, ଛଅ ମାସ ପୂର୍ବରୁ ଦୁଇ ପର୍ସେଣ୍ଟ", "or"],
    ["English words in Latin letters", "loan 30000, processing fee 600, 12 ମାସ, EMI 2860, late fee 250, 6 ମାସ ପୂର୍ବରୁ 2%", "or"],
    ["monthly instalment, fine after the amount", "ଲୋନ 30000, ଫି 600, 12 ମାସ, ମାସିକ କିସ୍ତି 2860, ବିଳମ୍ବ ହେଲେ 250 ଜୋରିମାନା, 6 ମାସ ପୂର୍ବରୁ 2 ପ୍ରତିଶତ", "or"],
  ]
  for (const [shape, text, lang] of cases) it(`${lang}, ${shape}`, () => expect(parseDictation(text, lang)).toEqual(all))

  const partial: Array<[string, string, "pa" | "ml" | "or", Record<string, number>]> = [
    ["a year's loan", "ਇੱਕ ਸਾਲ ਦਾ ਲੋਨ", "pa", { months: 12 }],
    ["no foreclosure charge", "ਫੋਰਕਲੋਜ਼ਰ ਚਾਰਜ ਨਹੀਂ", "pa", { pct: 0 }],
    ["no charge for paying in advance", "ਅਗਾਊਂ ਭੁਗਤਾਨ ਦਾ ਕੋਈ ਚਾਰਜ ਨਹੀਂ", "pa", { pct: 0 }],
    ["a year's loan", "ഒരു വർഷത്തേക്ക് ലോൺ", "ml", { months: 12 }],
    ["no charge for paying in advance", "മുൻകൂർ അടച്ചാൽ ചാർജ് ഇല്ല", "ml", { pct: 0 }],
    ["a year's loan", "ଏକ ବର୍ଷ ପାଇଁ ଲୋନ", "or", { months: 12 }],
    ["no charge for paying in advance", "ଆଗୁଆ ପରିଶୋଧ ପାଇଁ କୌଣସି ଚାର୍ଜ ନାହିଁ", "or", { pct: 0 }],
    ["no foreclosure charge", "ഫോർക്ലോഷർ ചാർജ് ഇല്ല", "ml", { pct: 0 }],
    ["no foreclosure charge", "ଫୋରକ୍ଲୋଜର ଚାର୍ଜ ନାହିଁ", "or", { pct: 0 }],
  ]
  for (const [shape, text, lang, want] of partial) it(`${lang}, ${shape}`, () => expect(parseDictation(text, lang)).toMatchObject(want))
})

describe("the English loan words, written in each language's own script", () => {
  // what a recogniser set to the officer's language writes when he says "loan", "EMI", "late fee", "percent"
  const all = { amount: 30000, fee: 600, months: 12, emi: 2860, lateFee: 250, within: 6, pct: 2 }
  const cases: Array<[string, Lang]> = [
    ["லோன் 30000, ப்ராசஸிங் ஃபீஸ் 600, 12 மாசம், இஎம்ஐ 2860, லேட் ஃபீஸ் 250, 6 மாசத்துக்குள் 2 பர்சென்ட்", "ta"],
    ["లోన్ 30000, ప్రాసెసింగ్ ఫీజు 600, 12 నెలలు, ఈఎంఐ 2860, లేట్ ఫీజు 250, 6 నెలల ముందు 2 పర్సెంట్", "te"],
    ["ಲೋನ್ 30000, ಪ್ರೊಸೆಸಿಂಗ್ ಫೀಸ್ 600, 12 ತಿಂಗಳು, ಇಎಂಐ 2860, ಲೇಟ್ ಫೀ 250, 6 ತಿಂಗಳ ಮೊದಲು 2 ಪರ್ಸೆಂಟ್", "kn"],
    ["লোন 30000, প্রসেসিং ফি 600, 12 মাস, ইএমআই 2860, লেট ফি 250, 6 মাসের আগে 2 পার্সেন্ট", "bn"],
    ["લોન 30000, પ્રોસેસિંગ ફી 600, 12 મહિના, ઈએમઆઈ 2860, લેટ ફી 250, 6 મહિના પહેલાં 2 પર્સેન્ટ", "gu"],
  ]
  for (const [text, lang] of cases) it(lang, () => expect(parseDictation(text, lang)).toEqual(all))
})
