import { describe, expect, it } from "vitest"
import { extractNumbers, hindiWords, marathiWords, pickAnswer } from "./numbers"
import { command, yesNo } from "./intent"

describe("Hindi number words", () => {
  it("round-trips every number from 0 to 99", () => {
    for (let n = 0; n < 100; n++) expect(pickAnswer(hindiWords(n), "hi")).toBe(n)
  })
  it("round-trips the loan's amounts and more", () => {
    for (const n of [100, 125, 250, 500, 600, 750, 1000, 2860, 4920, 29400, 30000, 34320, 99999, 100000, 250000, 1234567])
      expect(pickAnswer(hindiWords(n), "hi")).toBe(n)
  })
  it("speaks the loan's numbers the way people say them", () => {
    expect(hindiWords(29400)).toBe("उनतीस हज़ार चार सौ")
    expect(hindiWords(34320)).toBe("चौंतीस हज़ार तीन सौ बीस")
    expect(hindiWords(2860)).toBe("दो हज़ार आठ सौ साठ")
  })
})

describe("colloquial Hindi and Hinglish", () => {
  const cases: Array<[string, number]> = [
    ["ढाई सौ", 250],
    ["ढाई सौ रुपये", 250],
    ["साढ़े सात सौ", 750],
    ["पौने तीन सौ", 275],
    ["सवा सौ", 125],
    ["डेढ़ हज़ार", 1500],
    ["अट्ठाईस सौ साठ", 2860],
    ["29 हज़ार 400", 29400],
    ["₹29,400", 29400],
    ["34,320 रुपये", 34320],
    ["५००", 500],
    ["पाँच सौ रुपए", 500],
    ["do sau pachaas", 250],
    ["dhai sau", 250],
    ["paanch sau rupaye", 500],
    ["2860", 2860],
    ["हर महीने 2860", 2860],
  ]
  for (const [text, n] of cases) it(`"${text}" → ${n}`, () => expect(pickAnswer(text, "hi")).toBe(n))

  it("skips the number that was part of the question", () => {
    expect(pickAnswer("दो किश्त के पांच सौ रुपये", "hi", [2])).toBe(500)
    expect(pickAnswer("2 किश्त देर से तो 500", "hi", [2])).toBe(500)
  })
  it("prefers the number with a currency word", () => {
    expect(pickAnswer("12 महीने तक 2860 रुपये", "hi")).toBe(2860)
  })
  it("finds nothing when nothing numeric was said", () => {
    expect(pickAnswer("पता नहीं", "hi")).toBeNull()
  })
})

describe("English", () => {
  const cases: Array<[string, number]> = [
    ["two fifty", 250],
    ["seven fifty", 750],
    ["two hundred and fifty rupees", 250],
    ["twenty eight sixty", 2860],
    ["twenty nine thousand four hundred", 29400],
    ["thirty four thousand three hundred and twenty", 34320],
    ["Rs. 500", 500],
  ]
  for (const [text, n] of cases) it(`"${text}" → ${n}`, () => expect(pickAnswer(text, "en")).toBe(n))
})

describe("Marathi", () => {
  const cases: Array<[string, number]> = [
    ["दोनशे पन्नास", 250],
    ["दोन शे पन्नास", 250],
    ["अडीचशे", 250],
    ["साडेसातशे", 750],
    ["पाचशे रुपये", 500],
    ["एकोणतीस हजार चारशे", 29400],
    ["चौतीस हजार तीनशे वीस", 34320],
    ["दोन हजार आठशे साठ", 2860],
    ["अठ्ठावीसशे साठ", 2860],
  ]
  for (const [text, n] of cases) it(`"${text}" → ${n}`, () => expect(pickAnswer(text, "mr")).toBe(n))
  it("round-trips its own words", () => {
    for (const n of [250, 500, 750, 2860, 29400, 34320]) expect(pickAnswer(marathiWords(n), "mr")).toBe(n)
  })
})

describe("Tamil", () => {
  const cases: Array<[string, number]> = [
    ["ஐநூறு ரூபாய்", 500],
    ["இருநூற்று ஐம்பது", 250],
    ["எழுநூற்று ஐம்பது", 750],
    ["இரண்டாயிரத்து எண்ணூற்று அறுபது", 2860],
    ["இருபத்தொன்பதாயிரத்து நானூறு", 29400],
    ["முப்பத்து நான்காயிரத்து முந்நூற்று இருபது", 34320],
    ["500 ரூபாய்", 500],
  ]
  for (const [text, n] of cases) it(`"${text}" → ${n}`, () => expect(pickAnswer(text, "ta")).toBe(n))
})

// Exactly what Sarvam's speech model wrote down in the finale voice test (4 voices x 18 answers),
// where our grammar failed to read a transcript that was actually right.
describe("what the natural-voice recogniser writes", () => {
  const cases: Array<[string, "hi" | "mr" | "ta", number]> = [
    // Tamil fuses the number into "thousand": ஐம்பது + ஆயிரம் = ஐம்பதாயிரம்
    ["ஐம்பதாயிரம்", "ta", 50000],
    ["ரெண்டாயிரத்து ஐநூறு ரூபாய்", "ta", 2500],
    ["நாற்பத்தேழாயிரத்து ஐநூறு", "ta", 47500],
    ["அறுபதாயிரம் ரூபாய்", "ta", 60000],
    ["பன்னிரண்டாயிரத்து ஐநூறு", "ta", 12500],
    ["இருபத்தைந்தாயிரம்", "ta", 25000],
    // tens fused with units, and the spoken -றி / -த்தி connectives
    ["இருபத்தைந்து", "ta", 25],
    ["நாற்பத்தேழு", "ta", 47],
    ["இருபத்திமூணு", "ta", 23],
    ["எழுநூற்றி ஐம்பது ரூபாய்", "ta", 750],
    ["இருநூற்றைம்பது", "ta", 250],
    // Marathi spellings of अडीच (2½) the recogniser uses
    ["अडिशे", "mr", 250],
    ["अडीशे.", "mr", 250],
    ["अडिच हजार", "mr", 2500],
    // "साढ़े" left as a word in front of a number already written in digits
    ["साढ़े 47,000 हाथ में आएंगे।", "hi", 47500],
    ["सवा 2,000", "hi", 2250],
    ["पौने 3,000", "hi", 2750],
    ["साढ़े 2 हज़ार", "hi", 2500],
  ]
  for (const [text, lang, n] of cases) it(`${lang} "${text}" → ${n}`, () => expect(pickAnswer(text, lang)).toBe(n))

  it("does not invent numbers from ordinary Tamil words", () => {
    for (const w of ["பத்திரம்", "ஆறுதல்", "ஆறாக", "நூற்றாண்டு"]) expect(pickAnswer(w, "ta")).toBeNull()
  })
})

describe("several numbers in one sentence", () => {
  it("keeps them apart", () => {
    expect(extractNumbers("2 किश्त के 500 रुपये", "hi").map((n) => n.value)).toEqual([2, 500])
  })
  it("a second thousand after a thousand is a second number, with or without 'and'", () => {
    const values = (text: string, lang: "hi" | "mr" | "ta" | "kn" | "en") => extractNumbers(text, lang).map((n) => n.value)
    expect(values("बारह हज़ार और सात हज़ार", "hi")).toEqual([12000, 7000])
    expect(values("बारह हज़ार सात हज़ार", "hi")).toEqual([12000, 7000])
    expect(values("बारा हजार आणि सात हजार", "mr")).toEqual([12000, 7000])
    expect(values("பன்னிரண்டாயிரம் ஏழாயிரம்", "ta")).toEqual([12000, 7000])
    expect(values("ಹನ್ನೆರಡು ಸಾವಿರ ಏಳು ಸಾವಿರ", "kn")).toEqual([12000, 7000])
    expect(values("twelve thousand and seven thousand", "en")).toEqual([12000, 7000])
  })
  it("a smaller step after a bigger one is still the same number", () => {
    expect(extractNumbers("एक लाख और बीस हज़ार", "hi").map((n) => n.value)).toEqual([120000])
    expect(extractNumbers("दो हज़ार और पांच सौ", "hi").map((n) => n.value)).toEqual([2500])
    expect(extractNumbers("one lakh twenty thousand", "en").map((n) => n.value)).toEqual([120000])
  })
})

describe("yes / no", () => {
  const yes = ["हाँ", "हां लगेगा", "haan lagega", "हो, लागेल", "ஆமாம்", "yes", "जी हाँ"]
  const no = ["नहीं", "नहीं लगेगा", "कोई charge नहीं लगेगा", "नाही", "लागणार नाही", "இல்லை", "no", "nahi lagega", "ना"]
  for (const t of yes) it(`"${t}" is yes`, () => expect(yesNo(t)).toBe(true))
  for (const t of no) it(`"${t}" is no`, () => expect(yesNo(t)).toBe(false))
  it("treats 'I don't know' as unsure, not as no", () => {
    expect(yesNo("पता नहीं")).toBeNull()
    expect(command("पता नहीं")?.cmd).toBe("notUnderstood")
  })
  it("returns null for unrelated speech", () => expect(yesNo("पांच सौ")).toBeNull())
})

describe("commands", () => {
  it("knows again / next / not understood / language", () => {
    expect(command("फिर से")?.cmd).toBe("repeat")
    expect(command("एक बार फिर से बताइए")?.cmd).toBe("repeat")
    expect(command("आगे")?.cmd).toBe("next")
    expect(command("पुढे")?.cmd).toBe("next")
    expect(command("समझ नहीं आया")?.cmd).toBe("notUnderstood")
    expect(command("समजलं नाही")?.cmd).toBe("notUnderstood")
    expect(command("Marathi में बोलिए")).toEqual({ cmd: "switchLang", lang: "mr" })
    expect(command("தமிழில் பேசுங்கள்")).toEqual({ cmd: "switchLang", lang: "ta" })
    expect(command("पांच सौ")).toBeNull()
  })
})

describe("Kannada", () => {
  const cases: Array<[string, number]> = [
    ["ಇಪ್ಪತ್ತೊಂಬತ್ತು ಸಾವಿರದ ನಾನೂರು ರೂಪಾಯಿ", 29400],
    ["ಎರಡು ಸಾವಿರದ ಎಂಟುನೂರ ಅರವತ್ತು", 2860],
    ["ಎರಡು ಸಾವಿರ ಎಂಟು ನೂರು ಅರವತ್ತು", 2860],
    ["ಇನ್ನೂರಾ ಐವತ್ತು", 250],
    ["ಇನ್ನೂರ ಐವತ್ತು ರೂಪಾಯಿ", 250],
    ["ಮೂವತ್ತು ಸಾವಿರ", 30000],
    ["ಆರುನೂರು", 600],
    ["ಇಪ್ಪತ್ಮೂರು", 23],
    ["ಇಪ್ಪತ್ತು ಮೂರು", 23],
    ["ನಲವತ್ತೈದು ಸಾವಿರ", 45000],
    ["ಒಂದು ಲಕ್ಷದ ಇಪ್ಪತ್ತು ಸಾವಿರ", 120000],
    ["ಸಾವಿರದ ಐನೂರು", 1500],
    ["೨೮೬೦ ರೂಪಾಯಿ", 2860],
  ]
  for (const [text, value] of cases) it(text, () => expect(pickAnswer(text, "kn")).toBe(value))
  // exactly what Sarvam's recogniser wrote for Sarvam's own Kannada voice (both of its readings)
  for (const [text, value] of [["ಇಪ್ಪತ್ತೊಂಬತ್ತು ಸಾವಿರದ ನಾನ್ನೂರು", 29400], ["29,400.", 29400], ["2,860 ರೂಪಾಯಿ.", 2860], ["ಇನ್ನೂರ ಐವತ್ತು ರೂಪಾಯಿ", 250]] as const)
    it(`Sarvam wrote: ${text}`, () => expect(pickAnswer(text, "kn")).toBe(value))
  it("hears yes in what Sarvam wrote", () => expect(yesNo("ಹೌದು ಶುಲ್ಕ ಇದೆ")).toBe(true))
  it("keeps two numbers apart", () => expect(extractNumbers("ಹನ್ನೆರಡು ತಿಂಗಳು ಎರಡು ಸಾವಿರದ ಎಂಟುನೂರ ಅರವತ್ತು", "kn").map((n) => n.value)).toEqual([12, 2860]))
})

describe("Kannada intents", () => {
  it("hears yes and no", () => {
    expect(yesNo("ಹೌದು")).toBe(true)
    expect(yesNo("ಹೌದು, ಶುಲ್ಕ ಇದೆ")).toBe(true)
    expect(yesNo("ಇಲ್ಲ")).toBe(false)
    expect(yesNo("ಶುಲ್ಕ ಇಲ್ಲ")).toBe(false)
    expect(yesNo("ಗೊತ್ತಿಲ್ಲ")).toBe(null)
  })
  it("hears the commands", () => {
    expect(command("ಮತ್ತೊಮ್ಮೆ")?.cmd).toBe("repeat")
    expect(command("ಅರ್ಥ ಆಗಲಿಲ್ಲ")?.cmd).toBe("notUnderstood")
    expect(command("ಮುಂದೆ")?.cmd).toBe("next")
    expect(command("ಕನ್ನಡದಲ್ಲಿ ಹೇಳಿ")).toEqual({ cmd: "switchLang", lang: "kn" })
  })
})
