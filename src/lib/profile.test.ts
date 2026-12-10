import { describe, expect, it } from "vitest"
import { amountsOf, archetypeOf, emptyProfile, herUnits, lowMonthsOf, obligationsOf, partOf, rhythmOf, unitMath, type Archetype, type Profile, type Rhythm } from "./profile"
import { NATIVE_REVIEW, PROFILE_LANGS, PROFILE_LINES, hasProfile, readBack, unitLine } from "./profile-lines"
import { DEMO_LOAN, terms } from "./kfs"
import type { Lang } from "./numbers"

const t = terms(DEMO_LOAN) // EMI ₹2,860, 12 months

const dairy: Profile = { ...emptyProfile(), archetype: "dairy", rhythm: "daily", good: 15000, bad: 9000, lowMonths: [4, 5, 6], other: { kinds: ["chit"], monthly: 1000 } }

describe("what work she does, in her own words", () => {
  const cases: Array<[string, Archetype]> = [
    ["मैं दूध बेचती हूँ", "dairy"],
    ["दो भैंस हैं", "dairy"],
    ["सब्ज़ी का ठेला लगाती हूँ", "vendor"],
    ["घर पर सिलाई करती हूँ", "tailoring"],
    ["मज़दूरी करती हूँ", "dailyWage"],
    ["खेत में मज़दूरी", "dailyWage"],
    ["खेती करते हैं", "farming"],
    ["किराने की दुकान है", "kirana"],
    ["दूध की दुकान है", "dairy"],
    ["स्कूल में नौकरी है", "salaried"],
    ["doodh ka kaam", "dairy"],
    ["sabzi bechti hoon", "vendor"],
    ["दुधाचा व्यवसाय आहे", "dairy"],
    ["भाजी विकते", "vendor"],
    ["शिवणकाम करते", "tailoring"],
    ["मजुरी करते", "dailyWage"],
    ["शेती करतो", "farming"],
    ["किराणा दुकान", "kirana"],
    ["பால் வியாபாரம்", "dairy"],
    ["மாடு வளர்க்கிறேன்", "dairy"],
    ["காய்கறி விற்கிறேன்", "vendor"],
    ["தையல் வேலை", "tailoring"],
    ["கூலி வேலை", "dailyWage"],
    ["விவசாயம்", "farming"],
    ["மளிகை கடை", "kirana"],
    ["ಹಾಲು ಮಾರುತ್ತೇನೆ", "dairy"],
    ["ತರಕಾರಿ ಮಾರಾಟ", "vendor"],
    ["ಹೊಲಿಗೆ ಕೆಲಸ", "tailoring"],
    ["ಕೂಲಿ ಕೆಲಸ", "dailyWage"],
    ["ವ್ಯವಸಾಯ", "farming"],
    ["ಕಿರಾಣಿ ಅಂಗಡಿ", "kirana"],
    ["I sell milk", "dairy"],
    ["a vegetable cart", "vendor"],
    ["tailoring at home", "tailoring"],
    ["daily wage work", "dailyWage"],
    ["farming", "farming"],
    ["I run a small shop", "kirana"],
    ["I have a salaried job", "salaried"],
  ]
  for (const [text, a] of cases) it(`"${text}" → ${a}`, () => expect(archetypeOf(text)).toBe(a))

  it("hears nothing it knows as null, never a guess", () => {
    for (const text of ["", "हाँ", "पता नहीं", "yes", "ಹೌದು"]) expect(archetypeOf(text)).toBeNull()
  })
  it("doesn't hear a farm field inside 'stitching', or a cow inside 'missing'", () => {
    expect(archetypeOf("ಹೊಲಿಗೆ")).toBe("tailoring") // ಹೊಲ (field) is inside ಹೊಲಿಗೆ (stitching)
    expect(archetypeOf("पैसे गायब हो जाते हैं")).toBeNull() // गाय (cow) is inside गायब (missing)
  })
})

describe("when the money comes", () => {
  const cases: Array<[string, Lang, Rhythm]> = [
    ["रोज़ आता है", "hi", "daily"],
    ["हर हफ़्ते", "hi", "weekly"],
    ["दस दिन में दूध का पैसा आता है", "hi", "weekly"],
    ["हर महीने तनख्वाह", "hi", "monthly"],
    ["फसल पर", "hi", "seasonal"],
    ["कभी-कभी, एक साथ", "hi", "lump"],
    ["रोज़ आता है, गर्मी के महीनों में कम", "hi", "daily"],
    ["रोज", "mr", "daily"],
    ["दर आठवड्याला", "mr", "weekly"],
    ["दर महिन्याला पगार", "mr", "monthly"],
    ["हंगामात", "mr", "seasonal"],
    ["தினமும்", "ta", "daily"],
    ["வாரா வாரம்", "ta", "weekly"],
    ["மாதா மாதம்", "ta", "monthly"],
    ["அறுவடையில்", "ta", "seasonal"],
    ["ಪ್ರತಿದಿನ", "kn", "daily"],
    ["ವಾರಕ್ಕೊಮ್ಮೆ", "kn", "weekly"],
    ["ಪ್ರತಿ ತಿಂಗಳು", "kn", "monthly"],
    ["ಸುಗ್ಗಿಯಲ್ಲಿ", "kn", "seasonal"],
    ["every day", "en", "daily"],
    ["every 15 days", "en", "weekly"],
    ["once a month, salary", "en", "monthly"],
    ["at harvest", "en", "seasonal"],
    ["sometimes, all at once", "en", "lump"],
  ]
  for (const [text, lang, r] of cases) it(`${lang} "${text}" → ${r}`, () => expect(rhythmOf(text, lang)).toBe(r))

  it("'the summer months' is when it is less, not that it comes monthly", () => {
    expect(rhythmOf("गर्मी के महीनों में कम आता है", "hi")).toBeNull()
  })
  it("a family isn't a week (ವಾರ is inside ಪರಿವಾರ)", () => {
    expect(rhythmOf("ಪರಿವಾರ", "kn")).toBeNull()
  })
})

describe("the months when less comes", () => {
  it("hears seasons in all five languages", () => {
    expect(lowMonthsOf("गर्मी में कम", "hi")).toEqual([4, 5, 6])
    expect(lowMonthsOf("बरसात में", "hi")).toEqual([7, 8, 9])
    expect(lowMonthsOf("पावसाळ्यात कमी", "mr")).toEqual([7, 8, 9])
    expect(lowMonthsOf("கோடையில் குறைவு", "ta")).toEqual([4, 5, 6])
    expect(lowMonthsOf("ಚಳಿಗಾಲದಲ್ಲಿ ಕಡಿಮೆ", "kn")).toEqual([1, 2, 12])
    expect(lowMonthsOf("less in the monsoon", "en")).toEqual([7, 8, 9])
  })
  it("hears month names, sorted, once each", () => {
    expect(lowMonthsOf("जून और जुलाई में", "hi")).toEqual([6, 7])
    expect(lowMonthsOf("ஜூன், ஜூலை", "ta")).toEqual([6, 7])
    expect(lowMonthsOf("ಜೂನ್ ಜುಲೈ", "kn")).toEqual([6, 7])
    expect(lowMonthsOf("June, July and the monsoon", "en")).toEqual([6, 7, 8, 9])
  })
  it("hears Marathi मे as May, but not a Hindi में with its dot dropped", () => {
    expect(lowMonthsOf("मे आणि जून", "mr")).toEqual([5, 6])
    expect(lowMonthsOf("घर मे पैसा", "hi")).toEqual([])
  })
  it("hears nothing as no months", () => {
    expect(lowMonthsOf("रोज़ आता है", "hi")).toEqual([])
  })
})

describe("a good month and a hard month", () => {
  it("takes the larger as the good month, whichever order she says them in", () => {
    expect(amountsOf("अच्छे महीने में पंद्रह हज़ार, मुश्किल महीने में आठ हज़ार", "hi")).toEqual({ good: 15000, bad: 8000 })
    expect(amountsOf("मुश्किल में 8000, अच्छे में 15000", "hi")).toEqual({ good: 15000, bad: 8000 })
    expect(amountsOf("चांगल्या महिन्यात पंधरा हजार, वाईट महिन्यात आठ हजार", "mr")).toEqual({ good: 15000, bad: 8000 })
    expect(amountsOf("நல்ல மாதம் பதினைந்தாயிரம், கஷ்டமான மாதம் எட்டாயிரம்", "ta")).toEqual({ good: 15000, bad: 8000 })
    expect(amountsOf("ಒಳ್ಳೆ ತಿಂಗಳು ಹದಿನೈದು ಸಾವಿರ, ಕಷ್ಟದ ತಿಂಗಳು ಎಂಟು ಸಾವಿರ", "kn")).toEqual({ good: 15000, bad: 8000 })
    expect(amountsOf("fifteen thousand in a good month and eight thousand in a bad month", "en")).toEqual({ good: 15000, bad: 8000 })
  })
  it("one amount is the good month; the hard month is still to ask", () => {
    expect(amountsOf("दस हज़ार", "hi")).toEqual({ good: 10000, bad: null })
  })
  it("'the same every month' fills both", () => {
    expect(amountsOf("हर महीने दस हज़ार, एक जैसा", "hi")).toEqual({ good: 10000, bad: 10000 })
    expect(amountsOf("about 12000, same every month", "en")).toEqual({ good: 12000, bad: 12000 })
  })
  it("'nothing in a hard month' is zero, not unknown", () => {
    expect(amountsOf("अच्छे में बीस हज़ार, मुश्किल में कुछ नहीं", "hi")).toEqual({ good: 20000, bad: 0 })
    expect(amountsOf("twenty thousand, and nothing in the hard months", "en")).toEqual({ good: 20000, bad: 0 })
  })
  it("ignores small numbers that aren't a month's money (two buffaloes, ten days)", () => {
    expect(amountsOf("दो भैंस, दस दिन में बारह हज़ार", "hi")).toEqual({ good: 12000, bad: null })
    expect(amountsOf("हाँ", "hi")).toEqual({ good: null, bad: null })
  })
})

describe("her other payments", () => {
  it("names a chit fund, a loan and her group, with what she pays a month", () => {
    expect(obligationsOf("हर महीने एक हज़ार चिट फंड में", "hi")).toEqual({ kinds: ["chit"], monthly: 1000, none: false })
    expect(obligationsOf("भिशी, दर महिन्याला पाचशे", "mr")).toEqual({ kinds: ["chit"], monthly: 500, none: false })
    expect(obligationsOf("சீட்டு மாதம் ஆயிரம்", "ta")).toEqual({ kinds: ["chit"], monthly: 1000, none: false })
    expect(obligationsOf("ಸ್ವಸಹಾಯ ಸಂಘಕ್ಕೆ ಐನೂರು", "kn")).toEqual({ kinds: ["shg"], monthly: 500, none: false })
    expect(obligationsOf("a loan instalment of 2000 and 500 to my self help group", "en")).toEqual({ kinds: ["loan", "shg"], monthly: 2500, none: false })
  })
  it("adds up what she pays, but not the size of a loan", () => {
    expect(obligationsOf("पचास हज़ार का लोन है, किश्त दो हज़ार", "hi")).toEqual({ kinds: ["loan"], monthly: 2000, none: false })
  })
  it("'none' is zero", () => {
    for (const [text, lang] of [["कोई नहीं", "hi"], ["काही नाही", "mr"], ["இல்லை", "ta"], ["ಇಲ್ಲ", "kn"], ["none", "en"]] as const)
      expect(obligationsOf(text, lang)).toEqual({ kinds: [], monthly: 0, none: true })
  })
  it("a kind without an amount is kept, the amount left to ask", () => {
    expect(obligationsOf("समूह में भरती हूँ", "hi")).toEqual({ kinds: ["shg"], monthly: null, none: false })
  })
  it("a loan's ಸಾಲ is not 'not enough' (ಸಾಲದು)", () => {
    expect(obligationsOf("ಸಾಲದು", "kn").kinds).toEqual([])
  })
})

describe("which part of the read-back to change", () => {
  it("hears the part she names", () => {
    expect(partOf("काम गलत है", "hi")).toBe("work")
    expect(partOf("पैसा कब आता है वो", "hi")).toBe("timing")
    expect(partOf("कितना आता है", "hi")).toBe("amounts")
    expect(partOf("बारह हज़ार", "hi")).toBe("amounts")
    expect(partOf("दूसरी किश्त", "hi")).toBe("other")
    expect(partOf("the amounts", "en")).toBe("amounts")
    expect(partOf("எவ்வளவு", "ta")).toBe("amounts")
    expect(partOf("ಕೆಲಸ", "kn")).toBe("work")
    expect(partOf("हाँ", "hi")).toBeNull()
  })
})

describe("her units: the instalment in the money she earns", () => {
  it("one instalment as days of a hard month's money, rounded up", () => {
    // ₹9,000 in a hard month is ₹300 a day; ₹2,860 is 9.5 days of it
    expect(herUnits(t, dairy).kishtDays).toBe(10)
  })
  it("plans on the hard month, or the only month she gave", () => {
    expect(herUnits(t, { ...dairy, bad: null }).kishtDays).toBe(6) // ₹15,000 → ₹500 a day
    expect(herUnits(t, { ...dairy, good: null, bad: null }).kishtDays).toBeNull()
  })
  it("a hard month with nothing in it is planned on the good month", () => {
    expect(herUnits(t, { ...dairy, bad: 0 }).kishtDays).toBe(6)
  })
  it("a weekly earner sees the instalment as a week's share, rounded up to ₹5", () => {
    expect(herUnits(t, dairy).perWeek).toBe(715)
    expect(herUnits({ ...t, emi: 2901 }, dairy).perWeek).toBe(730)
  })
  it("a seasonal earner sees the six instalments until the next harvest, never more than the loan has", () => {
    const farm = { ...dairy, archetype: "farming" as const, rhythm: "seasonal" as const }
    expect(herUnits(t, farm).perHarvest).toEqual({ kishts: 6, amount: 17160 })
    expect(herUnits({ ...t, months: 4 }, farm).perHarvest).toEqual({ kishts: 4, amount: 11440 })
    expect(herUnits(t, dairy).perHarvest).toBeNull()
  })
})

describe("the sum behind her units, shown on the card", () => {
  it("which month, what it leaves a day, and the instalment as days of it", () => {
    expect(unitMath(t, dairy)).toEqual({ kind: "days", on: "hard", base: 9000, perDay: 300, emi: 2860, days: 10, perWeek: null })
    expect(unitMath(t, { ...dairy, bad: null })).toMatchObject({ kind: "days", on: "usual", base: 15000, perDay: 500, days: 6 })
    expect(unitMath(t, { ...dairy, rhythm: "weekly" })).toMatchObject({ perWeek: 715 })
  })
  it("a seasonal earner: the instalments until the next harvest, and the six months it assumes", () => {
    const farm = { ...dairy, archetype: "farming" as const, rhythm: "seasonal" as const }
    expect(unitMath(t, farm)).toEqual({ kind: "harvest", emi: 2860, kishts: 6, amount: 17160 })
  })
  it("never invents a conversion: no amount from her, no units", () => {
    expect(unitMath(t, { ...dairy, good: null, bad: null })).toBeNull()
    expect(unitMath(t, { ...dairy, good: 0, bad: 0 })).toBeNull()
    for (const l of PROFILE_LANGS) expect(unitLine(t, { ...dairy, good: null, bad: null }, l)).toBe("")
  })
})

describe("what she hears", () => {
  it("says one instalment in her own work's money, which month it is from, and that it is a rough picture", () => {
    expect(unitLine(t, dairy, "hi")).toBe("खर्च निकालकर, आपके मुश्किल महीने के हिसाब से, एक किश्त यानी लगभग 10 दिन की दूध की कमाई। यह बस एक अंदाज़ा है, समझाने के लिए।")
    expect(unitLine(t, dairy, "en")).toBe("Going by what a hard month leaves after costs, one instalment is about 10 days of your milk money. It is only a rough picture, to explain.")
  })
  it("is a picture, never a verdict or advice: in every language it ends by saying so, and tells her to keep nothing aside", () => {
    for (const l of PROFILE_LANGS) {
      const L = PROFILE_LINES[l]
      for (const p of [dairy, { ...dairy, rhythm: "weekly" as const }, { ...dairy, archetype: "farming" as const, rhythm: "seasonal" as const }, { ...dairy, bad: 2000 }]) {
        const line = unitLine(t, p, l)
        expect(line.endsWith(L.guess), `${l} ${p.rhythm}`).toBe(true)
      }
    }
    expect(unitLine(t, { ...dairy, rhythm: "weekly" }, "en")).not.toMatch(/keep|aside/i)
    expect(unitLine(t, { ...dairy, rhythm: "weekly" }, "hi")).not.toContain("अलग रखिए")
  })
  it("says the harvest sum as a picture, saying what it assumes", () => {
    const farm = { ...dairy, archetype: "farming" as const, rhythm: "seasonal" as const }
    expect(unitLine(t, farm, "hi")).toContain("₹17,160")
    expect(unitLine(t, farm, "hi")).toContain("छह महीने")
    expect(unitLine(t, farm, "hi")).not.toContain("अलग रखिए")
  })
  it("says it plainly when one instalment is more than a hard month leaves", () => {
    expect(unitLine(t, { ...dairy, bad: 2000 }, "en")).toBe("One instalment is more than everything a hard month of your milk money leaves after costs. It is only a rough picture, to explain.")
  })
  it("asks for what is left after the work's costs, and reads it back that way", () => {
    const cost: Record<string, RegExp> = { hi: /खर्च/, en: /costs/, mr: /खर्च/, ta: /செலவு/, kn: /ಖರ್ಚು/ }
    for (const l of PROFILE_LANGS) {
      expect(PROFILE_LINES[l].amountsAsk, l).toMatch(cost[l])
      expect(PROFILE_LINES[l].badAsk, l).toMatch(cost[l])
      expect(readBack(dairy, l), l).toMatch(cost[l])
    }
  })
  it("says nothing when she gave no amount", () => {
    expect(unitLine(t, { ...dairy, good: null, bad: null, rhythm: "daily" }, "hi")).toBe("")
  })

  it("reads the whole profile back, with every amount, and asks if it is right", () => {
    const hi = readBack(dairy, "hi")
    expect(hi).toContain("दूध")
    expect(hi).toContain("रोज़")
    expect(hi).toContain("गर्मी")
    expect(hi).toContain("₹15,000")
    expect(hi).toContain("₹9,000")
    expect(hi).toContain("₹1,000")
    expect(hi.endsWith("सही है?")).toBe(true)
    expect(readBack(dairy, "en")).toBe(
      "I heard: you work with milk and cattle. Money comes every day, less in the summer. After costs, a good month leaves about ₹15,000, a hard month about ₹9,000. ₹1,000 every month to a chit fund. Is that right?",
    )
  })
  it("with someone else listening, reads it back without a single amount", () => {
    for (const l of PROFILE_LANGS) {
      const quiet = readBack(dairy, l, { amounts: false })
      expect(quiet).not.toMatch(/₹|\d/)
      expect(quiet.length).toBeGreaterThan(20)
    }
  })
  it("leaves out what she skipped", () => {
    const skipped = { ...emptyProfile(), archetype: "vendor" as const }
    expect(readBack(skipped, "en")).toBe("I heard: you sell vegetables or goods. Is that right?")
  })
  it("says 'no other instalments' for none, and a hard month with nothing", () => {
    const p = { ...dairy, bad: 0, other: { kinds: [], monthly: 0 } }
    expect(readBack(p, "en")).toContain("a hard month nothing")
    expect(readBack(p, "en")).toContain("After costs")
    expect(readBack(p, "en")).toContain("No other instalments")
  })

  it("every line exists in all five languages, and three are marked for a native speaker's review", () => {
    expect(PROFILE_LANGS).toEqual(["hi", "mr", "ta", "kn", "en"])
    expect(NATIVE_REVIEW).toEqual(["mr", "ta", "kn"])
    for (const l of PROFILE_LANGS) {
      const L = PROFILE_LINES[l]
      for (const s of [L.workAsk, L.timingAsk, L.amountsAsk, L.badAsk, L.otherAsk, L.otherHowMuch, L.fixAsk, L.thanks, L.unclear]) expect(s.trim().length).toBeGreaterThan(5)
      for (const s of [readBack(dairy, l), unitLine(t, { ...dairy, rhythm: "seasonal", archetype: "farming" }, l)]) expect(s).toMatch(/₹/)
      for (const s of [L.ui.units.title, L.ui.units.aDay, L.ui.units.days, L.ui.units.base(true), L.ui.units.base(false), L.ui.units.harvest, L.ui.units.guess, L.guess]) expect(s.trim().length).toBeGreaterThan(1)
      // her units are days of her own money, not rupees: what she earns is never said out loud
      expect(unitLine(t, dairy, l)).toContain("10")
      expect(unitLine(t, dairy, l)).not.toMatch(/₹/)
      // the promise that it is never used to decide the loan is said in the first question itself
      expect(L.workAsk).toContain(L.promise)
    }
  })
  it("the five languages have it; the other six ask nothing about her money", () => {
    for (const l of ["hi", "mr", "ta", "kn", "en"] as Lang[]) expect(hasProfile(l)).toBe(true)
    for (const l of ["bn", "te", "gu", "pa", "ml", "or"] as Lang[]) expect(hasProfile(l)).toBe(false)
  })
})
