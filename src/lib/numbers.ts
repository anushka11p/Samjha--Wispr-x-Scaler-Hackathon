/*
  Spoken-number understanding for Hindi, Marathi, Tamil, Kannada, English and Hinglish.

  This is the deterministic half of Samjha: whatever the speech recogniser hands us
  ("ढाई सौ", "two fifty", "अट्ठाईस सौ साठ", "₹29,400", "दोनशे पन्नास", "இருநூற்று ஐம்பது"),
  the same words always become the same number. No model decides whether she was right.
*/

export type Lang = "hi" | "mr" | "ta" | "kn" | "en"

type Item =
  | { t: "num"; v: number; digits?: true }
  | { t: "mul"; v: number }
  | { t: "frac"; k: "sawa" | "saadhe" | "paune" }
  | { t: "join" }
  | { t: "cur" }
  | { t: "break" }

/** Lower-case, unify Devanagari spellings (nukta and chandrabindu are dropped/merged). */
export function normText(s: string): string {
  return s
    .normalize("NFC")
    .replace(/़/g, "") // nukta: ज़ → ज, ड़ → ड
    .replace(/ँ/g, "ं") // chandrabindu → anusvara: पाँच → पांच
    .toLowerCase()
}

// ---------- word tables ----------

/** Hindi 0–99. The first spelling of each entry is the one used when we speak numbers. */
const HI_WORDS: string[] = [
  "शून्य|ज़ीरो", "एक", "दो", "तीन", "चार", "पांच", "छह|छः|छे|छै", "सात", "आठ", "नौ",
  "दस", "ग्यारह", "बारह", "तेरह", "चौदह", "पंद्रह|पन्द्रह", "सोलह", "सत्रह", "अठारह", "उन्नीस",
  "बीस", "इक्कीस", "बाईस", "तेईस", "चौबीस", "पच्चीस", "छब्बीस", "सत्ताईस", "अट्ठाईस|अठाईस", "उनतीस",
  "तीस", "इकतीस|इकत्तीस", "बत्तीस", "तैंतीस|तेंतीस|तेतीस", "चौंतीस|चौतीस", "पैंतीस", "छत्तीस", "सैंतीस", "अड़तीस", "उनतालीस|उनचालीस",
  "चालीस", "इकतालीस", "बयालीस", "तैंतालीस|तिरालीस", "चवालीस|चौवालीस", "पैंतालीस", "छियालीस", "सैंतालीस", "अड़तालीस", "उनचास",
  "पचास", "इक्यावन", "बावन", "तिरेपन|तिरपन", "चौवन|चव्वन", "पचपन", "छप्पन", "सत्तावन", "अट्ठावन|अठावन", "उनसठ",
  "साठ", "इकसठ", "बासठ", "तिरसठ|तिरेसठ", "चौंसठ", "पैंसठ", "छियासठ", "सड़सठ|सरसठ", "अड़सठ", "उनहत्तर",
  "सत्तर", "इकहत्तर", "बहत्तर", "तिहत्तर", "चौहत्तर", "पचहत्तर", "छिहत्तर", "सतहत्तर", "अठहत्तर", "उन्यासी|उनासी",
  "अस्सी", "इक्यासी", "बयासी", "तिरासी", "चौरासी", "पचासी", "छियासी", "सत्तासी", "अट्ठासी", "नवासी",
  "नब्बे", "इक्यानवे", "बानवे", "तिरानवे", "चौरानवे", "पचानवे", "छियानवे", "सत्तानवे", "अट्ठानवे", "निन्यानवे",
]

/** Marathi 0–99. */
const MR_WORDS: string[] = [
  "शून्य", "एक", "दोन", "तीन", "चार", "पाच", "सहा", "सात", "आठ", "नऊ",
  "दहा", "अकरा", "बारा", "तेरा", "चौदा", "पंधरा", "सोळा", "सतरा", "अठरा", "एकोणीस",
  "वीस", "एकवीस", "बावीस", "तेवीस", "चोवीस", "पंचवीस", "सव्वीस", "सत्तावीस", "अठ्ठावीस|अठ्ठाविस", "एकोणतीस",
  "तीस", "एकतीस", "बत्तीस", "तेहतीस", "चौतीस|चौथीस", "पस्तीस", "छत्तीस", "सदतीस", "अडतीस", "एकोणचाळीस",
  "चाळीस", "एक्केचाळीस", "बेचाळीस", "त्रेचाळीस", "चव्वेचाळीस", "पंचेचाळीस", "सेहेचाळीस", "सत्तेचाळीस", "अठ्ठेचाळीस", "एकोणपन्नास",
  "पन्नास", "एक्कावन्न", "बावन्न", "त्रेपन्न", "चोपन्न", "पंचावन्न", "छप्पन्न", "सत्तावन्न", "अठ्ठावन्न", "एकोणसाठ",
  "साठ", "एकसष्ट", "बासष्ट", "त्रेसष्ट", "चौसष्ट", "पासष्ट", "सहासष्ट", "सदुसष्ट", "अडुसष्ट", "एकोणसत्तर",
  "सत्तर", "एकाहत्तर", "बाहत्तर", "त्र्याहत्तर", "चौऱ्याहत्तर", "पंच्याहत्तर", "शहात्तर", "सत्याहत्तर", "अठ्ठ्याहत्तर", "एकोणऐंशी",
  "ऐंशी", "एक्क्याऐंशी", "ब्याऐंशी", "त्र्याऐंशी", "चौऱ्याऐंशी", "पंच्याऐंशी", "शहाऐंशी", "सत्त्याऐंशी", "अठ्ठ्याऐंशी", "एकोणनव्वद",
  "नव्वद", "एक्क्याण्णव", "ब्याण्णव", "त्र्याण्णव", "चौऱ्याण्णव", "पंच्याण्णव", "शहाण्णव", "सत्त्याण्णव", "अठ्ठ्याण्णव", "नव्व्याण्णव",
]

const EN_ONES = [
  "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen",
]
const EN_TENS: Record<string, number> = {
  twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
}

/** Hindi as people type it in Latin script (what an English recogniser writes for Hinglish). */
const HINGLISH: Record<string, number> = {
  ek: 1, do: 2, teen: 3, tin: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, che: 6, chhah: 6,
  saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11, gyara: 11, barah: 12, bara: 12, terah: 13, chaudah: 14,
  pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnees: 19, unnis: 19, bees: 20, bis: 20,
  pachchees: 25, pachees: 25, pachis: 25, athais: 28, atthais: 28, atthaees: 28, untees: 29, unatees: 29,
  tees: 30, chauntees: 34, chautees: 34, chautis: 34, chalees: 40, chalis: 40, pachaas: 50, pachas: 50,
  saath: 60, sath: 60, sattar: 70, assi: 80, nabbe: 90, dedh: 1.5, dedha: 1.5, dhai: 2.5, dhaai: 2.5,
}

const TA_UNITS: Array<[number, string]> = [
  [0, "பூஜ்யம்"], [1, "ஒன்று|ஒண்ணு|ஒரு"], [2, "இரண்டு|ரெண்டு"], [3, "மூன்று|மூணு"], [4, "நான்கு|நாலு"],
  [5, "ஐந்து|அஞ்சு"], [6, "ஆறு"], [7, "ஏழு"], [8, "எட்டு"], [9, "ஒன்பது"], [10, "பத்து"],
  [11, "பதினொன்று|பதினொண்ணு"], [12, "பன்னிரண்டு|பனிரெண்டு"], [13, "பதின்மூன்று"], [14, "பதினான்கு|பதினாலு"],
  [15, "பதினைந்து|பதினஞ்சு"], [16, "பதினாறு"], [17, "பதினேழு"], [18, "பதினெட்டு"], [19, "பத்தொன்பது"],
  [20, "இருபது|இருபத்து|இருபத்தி"], [29, "இருபத்தொன்பது"], [30, "முப்பது|முப்பத்து|முப்பத்தி"],
  [40, "நாற்பது|நாற்பத்து"], [50, "ஐம்பது|ஐம்பத்து"], [60, "அறுபது|அறுபத்து"], [70, "எழுபது|எழுபத்து"],
  [80, "எண்பது|எண்பத்து"], [90, "தொண்ணூறு|தொண்ணூற்று"],
]
/** Tamil fuses hundreds and thousands into one word: இருநூற்று = 2 × 100, இரண்டாயிரத்து = 2 × 1000. */
const TA_FUSED: Array<[number, number, string]> = [
  [1, 100, "நூறு|நூற்று"], [2, 100, "இருநூறு|இருநூற்று"], [3, 100, "முந்நூறு|முன்னூறு|முந்நூற்று|முன்னூற்று"],
  [4, 100, "நானூறு|நானூற்று"], [5, 100, "ஐநூறு|ஐந்நூறு|ஐநூற்று|ஐந்நூற்று"], [6, 100, "அறுநூறு|அறுநூற்று"],
  [7, 100, "எழுநூறு|எழுநூற்று"], [8, 100, "எண்ணூறு|எண்ணூற்று"], [9, 100, "தொள்ளாயிரம்|தொள்ளாயிரத்து"],
  [1, 1000, "ஆயிரம்|ஆயிரத்து"], [2, 1000, "இரண்டாயிரம்|இரண்டாயிரத்து|ரெண்டாயிரம்"],
  [3, 1000, "மூவாயிரம்|மூன்றாயிரம்|மூவாயிரத்து"], [4, 1000, "நாலாயிரம்|நான்காயிரம்|நாலாயிரத்து|நான்காயிரத்து"],
  [5, 1000, "ஐயாயிரம்|ஐந்தாயிரம்|ஐயாயிரத்து|ஐந்தாயிரத்து"], [6, 1000, "ஆறாயிரம்|ஆறாயிரத்து"],
  [7, 1000, "ஏழாயிரம்|ஏழாயிரத்து"], [8, 1000, "எட்டாயிரம்|எட்டாயிரத்து"], [9, 1000, "ஒன்பதாயிரம்|ஒன்பதாயிரத்து"],
  [10, 1000, "பத்தாயிரம்|பத்தாயிரத்து"], [20, 1000, "இருபதாயிரம்|இருபதாயிரத்து"],
  [29, 1000, "இருபத்தொன்பதாயிரம்|இருபத்தொன்பதாயிரத்து"], [30, 1000, "முப்பதாயிரம்|முப்பதாயிரத்து"],
]

/**
  Tamil also joins whole number words into one: the final "ு" of the first gives way to the
  vowel of the next. ஐம்பது + ஆயிரம் = ஐம்பதாயிரம், நாற்பத்து + ஏழு = நாற்பத்தேழு,
  இருநூற்று + ஐம்பது = இருநூற்றைம்பது. Rather than list every pair, we undo the join.
*/
const TA_VOWEL: Record<string, string> = {
  "ா": "ஆ", "ி": "இ", "ீ": "ஈ", "ு": "உ", "ூ": "ஊ",
  "ெ": "எ", "ே": "ஏ", "ை": "ஐ", "ொ": "ஒ", "ோ": "ஓ",
}
const TA_U = "ு" // ு
const TA_I = "ி" // ி
/** Number words that end in ு, without it: இருபத்து → இருபத்த. Longest first. */
const TA_JOINERS = [
  ...TA_UNITS.flatMap(([value, s]) => s.split("|").map((word) => ({ word, value }))),
  ...TA_FUSED.flatMap(([n, m, s]) => s.split("|").map((word) => ({ word, value: n * m }))),
]
  .map(({ word, value }) => ({ word: word.normalize("NFC"), value }))
  .filter(({ word }) => word.endsWith(TA_U) && word.length >= 3)
  .map(({ word, value }) => ({ base: word.slice(0, -1), word, value }))
  .sort((a, b) => b.base.length - a.base.length)

const KN_UNITS: Array<[number, string]> = [
  [0, "ಸೊನ್ನೆ"], [1, "ಒಂದು|ಒಂದ"], [2, "ಎರಡು"], [3, "ಮೂರು"], [4, "ನಾಲ್ಕು|ನಾಕು"], [5, "ಐದು"], [6, "ಆರು"],
  [7, "ಏಳು"], [8, "ಎಂಟು"], [9, "ಒಂಬತ್ತು|ಒಂಭತ್ತು"], [10, "ಹತ್ತು"], [11, "ಹನ್ನೊಂದು"], [12, "ಹನ್ನೆರಡು"],
  [13, "ಹದಿಮೂರು"], [14, "ಹದಿನಾಲ್ಕು|ಹದಿನಾಕು"], [15, "ಹದಿನೈದು"], [16, "ಹದಿನಾರು"], [17, "ಹದಿನೇಳು"],
  [18, "ಹದಿನೆಂಟು"], [19, "ಹತ್ತೊಂಬತ್ತು|ಹತ್ತೊಂಭತ್ತು"], [20, "ಇಪ್ಪತ್ತು"], [30, "ಮೂವತ್ತು"], [40, "ನಲವತ್ತು|ನಲ್ವತ್ತು"],
  [50, "ಐವತ್ತು"], [60, "ಅರವತ್ತು"], [70, "ಎಪ್ಪತ್ತು"], [80, "ಎಂಬತ್ತು|ಎಂಭತ್ತು"], [90, "ತೊಂಬತ್ತು|ತೊಂಭತ್ತು"],
]
/** Kannada hundreds are one word (ಇನ್ನೂರು = 200); before more numbers they end in ನೂರ / ನೂರಾ (ಇನ್ನೂರ ಐವತ್ತು). */
const KN_HUNDREDS: Array<[number, string]> = [
  [1, "ನೂರು"], [2, "ಇನ್ನೂರು"], [3, "ಮುನ್ನೂರು"], [4, "ನಾನೂರು|ನಾಲ್ಕುನೂರು|ನಾನ್ನೂರು"], [5, "ಐನೂರು|ಐದುನೂರು"],
  [6, "ಆರುನೂರು|ಆರ್ನೂರು"], [7, "ಏಳುನೂರು|ಏಳ್ನೂರು"], [8, "ಎಂಟುನೂರು|ಎಂಟ್ನೂರು"], [9, "ಒಂಬೈನೂರು|ಒಂಬತ್ತುನೂರು|ಒಂಭೈನೂರು"],
]
/** Kannada vowel → its sign after a consonant, for the joined tens: ಇಪ್ಪತ್ತ + ಒಂದು = ಇಪ್ಪತ್ತೊಂದು. */
const KN_SIGN: Record<string, string> = { "ಅ": "", "ಆ": "ಾ", "ಇ": "ಿ", "ಈ": "ೀ", "ಉ": "ು", "ಎ": "ೆ", "ಏ": "ೇ", "ಐ": "ೈ", "ಒ": "ೊ", "ಓ": "ೋ" }
/** Every way 21–99 is written: ಇಪ್ಪತ್ತೊಂದು, ಇಪ್ಪತ್ಮೂರು, ಇಪ್ಪತ್ತಮೂರು, ಇಪ್ಪತ್ತುಮೂರು (the spaced form needs no entry). */
function knCompounds(): Array<[number, string]> {
  const out: Array<[number, string]> = []
  for (const [tv, tw] of KN_UNITS.filter(([v]) => v >= 20)) {
    for (const tens of tw.split("|")) {
      const stem = tens.slice(0, -1) // ಇಪ್ಪತ್ತು → ಇಪ್ಪತ್ತ
      for (const [uv, uw] of KN_UNITS.filter(([v]) => v >= 1 && v <= 9)) {
        for (const unit of uw.split("|")) {
          const first = unit[0]
          if (first in KN_SIGN) out.push([tv + uv, stem + KN_SIGN[first] + unit.slice(1)])
          else out.push([tv + uv, stem.slice(0, -1) + unit], [tv + uv, stem + unit], [tv + uv, tens + unit])
        }
      }
    }
  }
  return out
}

const CURRENCY = [
  "₹", "rs", "inr", "rupee", "rupees", "rupaye", "rupaiya", "rupay", "rupiya", "रुपये", "रुपए", "रुपया", "रुपय",
  "रूपये", "रूपए", "रुपैया", "रुपयांचा", "रुपयांची", "रुपयांना", "रु", "ரூபாய்", "ரூ",
  "ರೂಪಾಯಿ", "ರೂಪಾಯಿಗಳು", "ರುಪಾಯಿ", "ರೂ",
]
const JOIN = ["and", "aur", "और", "व", "आणि", "மற்றும்", "ಮತ್ತು", "&"]

// ---------- lexicon build ----------

type Lexicon = Map<string, Item[]>

function addAll(lex: Lexicon, spellings: string, items: Item[]) {
  for (const s of spellings.split("|")) lex.set(normText(s), items)
}

function common(lex: Lexicon) {
  EN_ONES.forEach((w, i) => lex.set(w, [{ t: "num", v: i }]))
  for (const [w, v] of Object.entries(EN_TENS)) lex.set(w, [{ t: "num", v }])
  for (const [w, v] of Object.entries({ hundred: 100, hundreds: 100, thousand: 1000, thousands: 1000, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, crore: 1e7, crores: 1e7, million: 1e6 }))
    lex.set(w, [{ t: "mul", v }])
  for (const w of CURRENCY) lex.set(normText(w), [{ t: "cur" }])
  for (const w of JOIN) lex.set(normText(w), [{ t: "join" }])
}

function hindi(lex: Lexicon) {
  HI_WORDS.forEach((s, i) => addAll(lex, s, [{ t: "num", v: i }]))
  addAll(lex, "डेढ़|डेड़", [{ t: "num", v: 1.5 }])
  addAll(lex, "ढाई|अढ़ाई", [{ t: "num", v: 2.5 }])
  addAll(lex, "सवा", [{ t: "frac", k: "sawa" }])
  addAll(lex, "साढ़े|साढे", [{ t: "frac", k: "saadhe" }])
  addAll(lex, "पौने", [{ t: "frac", k: "paune" }])
  addAll(lex, "सौ", [{ t: "mul", v: 100 }])
  addAll(lex, "हज़ार|हजार", [{ t: "mul", v: 1000 }])
  addAll(lex, "लाख", [{ t: "mul", v: 1e5 }])
  addAll(lex, "करोड़", [{ t: "mul", v: 1e7 }])
}

function hinglish(lex: Lexicon) {
  for (const [w, v] of Object.entries(HINGLISH)) lex.set(w, [{ t: "num", v }])
  for (const w of ["sawa", "sava"]) lex.set(w, [{ t: "frac", k: "sawa" }])
  for (const w of ["saadhe", "sadhe", "saade", "sade"]) lex.set(w, [{ t: "frac", k: "saadhe" }])
  for (const w of ["paune", "pone"]) lex.set(w, [{ t: "frac", k: "paune" }])
  lex.set("sau", [{ t: "mul", v: 100 }])
  for (const w of ["hazaar", "hazar", "hajar", "hajaar"]) lex.set(w, [{ t: "mul", v: 1000 }])
}

function marathi(lex: Lexicon) {
  MR_WORDS.forEach((s, i) => addAll(lex, s, [{ t: "num", v: i }]))
  addAll(lex, "दीड", [{ t: "num", v: 1.5 }])
  addAll(lex, "अडीच|अडिच", [{ t: "num", v: 2.5 }])
  addAll(lex, "अडीशे|अडिशे", [{ t: "num", v: 2.5 }, { t: "mul", v: 100 }]) // how the recogniser spells अडीचशे
  addAll(lex, "सव्वा", [{ t: "frac", k: "sawa" }])
  addAll(lex, "साडे|साडेतीन", [{ t: "frac", k: "saadhe" }])
  addAll(lex, "पावणे", [{ t: "frac", k: "paune" }])
  addAll(lex, "शे|शंभर", [{ t: "mul", v: 100 }])
  addAll(lex, "हजार|हज़ार", [{ t: "mul", v: 1000 }])
  addAll(lex, "लाख", [{ t: "mul", v: 1e5 }])
  addAll(lex, "कोटी", [{ t: "mul", v: 1e7 }])
}

function tamil(lex: Lexicon) {
  for (const [v, s] of TA_UNITS) addAll(lex, s, [{ t: "num", v }])
  for (const [n, m, s] of TA_FUSED) addAll(lex, s, n === 1 ? [{ t: "mul", v: m }] : [{ t: "num", v: n }, { t: "mul", v: m }])
  addAll(lex, "இலட்சம்|லட்சம்", [{ t: "mul", v: 1e5 }])
  addAll(lex, "கோடி", [{ t: "mul", v: 1e7 }])
}

function kannada(lex: Lexicon) {
  for (const [v, s] of [...KN_UNITS, ...knCompounds()]) addAll(lex, s, [{ t: "num", v }])
  for (const [n, s] of KN_HUNDREDS) {
    const forms = s.split("|").flatMap((w) => [w, w.slice(0, -1), w.slice(0, -1) + "ಾ"]) // ನೂರು, ನೂರ, ನೂರಾ
    addAll(lex, forms.join("|"), n === 1 ? [{ t: "mul", v: 100 }] : [{ t: "num", v: n }, { t: "mul", v: 100 }])
  }
  addAll(lex, "ಸಾವಿರ|ಸಾವಿರದ|ಸಾವಿರಾ|ಸಾವಿರಗಳು", [{ t: "mul", v: 1000 }])
  addAll(lex, "ಲಕ್ಷ|ಲಕ್ಷದ|ಲಕ್ಷಾ", [{ t: "mul", v: 1e5 }])
  addAll(lex, "ಕೋಟಿ", [{ t: "mul", v: 1e7 }])
}

const LEXICONS: Record<Lang, Lexicon> = (() => {
  const build = (...parts: Array<(l: Lexicon) => void>) => {
    const lex: Lexicon = new Map()
    for (const p of parts) p(lex) // later parts win on clashes
    return lex
  }
  return {
    hi: build(common, hinglish, marathi, hindi),
    mr: build(common, hinglish, hindi, marathi),
    ta: build(common, hinglish, tamil),
    kn: build(common, hinglish, kannada),
    en: build(common, marathi, hindi, hinglish),
  }
})()

// ---------- tokenising ----------

function toLatinDigits(s: string) {
  return s
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966)) // Devanagari ०–९
    .replace(/[௦-௯]/g, (d) => String(d.charCodeAt(0) - 0x0be6)) // Tamil ௦–௯
    .replace(/[೦-೯]/g, (d) => String(d.charCodeAt(0) - 0x0ce6)) // Kannada ೦–೯
}

/** The words of a sentence after normalising script, digits and punctuation (shared with the dictation parser). */
export function tokens(text: string): string[] {
  let s = toLatinDigits(normText(text))
  s = s.replace(/(\d),(?=\d)/g, "$1") // 29,400 and 1,29,400 → plain digits (a spoken pause comes with a space)
  s = s.replace(/(\d)\.(\d)/g, "$1․$2") // keep decimal points
  s = s.replace(/₹/g, " ₹ ").replace(/\brs\.?(?=\d)/g, "rs ")
  s = s.replace(/(\d)(?=[^\d\s․])/g, "$1 ").replace(/([^\d\s․₹])(?=\d)/g, "$1 ")
  return s
    .split(/[\s.,;:!?।॥()"“”'‘’\-–—/]+/)
    .map((t) => t.replace(/․/g, "."))
    .filter(Boolean)
}

function expand(tok: string, lex: Lexicon, depth = 0): Item[] {
  if (/^\d+(\.\d+)?$/.test(tok)) return [{ t: "num", v: parseFloat(tok), digits: true }]
  const hit = lex.get(tok)
  if (hit) return hit
  if (depth > 1) return [{ t: "break" }]
  // Marathi fuses hundreds: दोनशे, अडीचशे, साडेसातशे, अठ्ठावीसशे
  if (tok.endsWith("शे") && tok.length > 2) {
    const head = expand(tok.slice(0, -2), lex, depth + 1)
    if (head.length && head.every((x) => x.t === "num" || x.t === "frac")) return [...head, { t: "mul", v: 100 }]
  }
  // fused fraction prefixes: साडेसात, पावणेतीन, सव्वादोन
  for (const [pre, k] of [["साडे", "saadhe"], ["साढे", "saadhe"], ["पावणे", "paune"], ["सव्वा", "sawa"]] as const) {
    if (tok.startsWith(pre) && tok.length > pre.length) {
      const rest = expand(tok.slice(pre.length), lex, depth + 1)
      if (rest.length && rest[0].t === "num") return [{ t: "frac", k }, ...rest]
    }
  }
  // Tamil joined words: ஐம்பதாயிரம், நாற்பத்தேழு, இருநூற்றைம்பது, and the spoken எழுநூற்றி
  for (const j of TA_JOINERS) {
    if (!tok.startsWith(j.base) || tok.length <= j.base.length) continue
    const head = lex.get(j.word)
    if (!head) continue
    const sign = tok[j.base.length]
    const tail = tok.slice(j.base.length + 1)
    const connective = sign === TA_U || sign === TA_I
    if (connective && !tail) {
      if (j.value >= 20) return head // இருபத்தி, எழுநூற்றி: the joining form said on its own
      continue
    }
    const tries = connective ? [tail, TA_VOWEL[sign] + tail] : TA_VOWEL[sign] ? [TA_VOWEL[sign] + tail] : []
    for (const t of tries) {
      const rest = expand(t, lex, depth + 1)
      if (rest.length && rest.every((x) => x.t === "num" || x.t === "mul")) return [...head, ...rest]
    }
  }
  return [{ t: "break" }]
}

// ---------- the number machine ----------

export type FoundNumber = { value: number; currency: boolean; index: number }

function applyFrac(k: "sawa" | "saadhe" | "paune", v: number) {
  // a recogniser that writes digits leaves "साढ़े 47,000": the half belongs to the thousand
  const unit = v >= 100 ? ([1e7, 1e5, 1000, 100].find((u) => v % u === 0) ?? 1) : 1
  return k === "sawa" ? v + 0.25 * unit : k === "saadhe" ? v + 0.5 * unit : v - 0.25 * unit
}

/** Every number spoken in the text, in order, with whether a currency word was attached. */
export function extractNumbers(text: string, lang: Lang = "hi"): FoundNumber[] {
  const lex = LEXICONS[lang]
  const items: Item[] = []
  for (const tok of tokens(text)) items.push(...expand(tok, lex))

  const out: FoundNumber[] = []
  let total = 0
  let current = 0
  let active = false
  let lastWasUnit = false
  let lastDigits = false
  let lastMul = Infinity
  let frac: "sawa" | "saadhe" | "paune" | null = null
  let curBefore = false

  const flush = (curAfter = false) => {
    if (active) out.push({ value: Math.round((total + current) * 100) / 100, currency: curAfter || curBefore, index: out.length })
    total = 0
    current = 0
    active = false
    lastWasUnit = false
    lastMul = Infinity
    curBefore = false
  }

  for (const it of items) {
    if (it.t === "num") {
      let v = it.v
      if (frac) {
        v = applyFrac(frac, v)
        frac = null
      }
      if (!active) {
        active = true
        current = v
      } else if (lastWasUnit) {
        // spoken pairs combine ("twenty five", "two fifty"); written digits never do ("2 6" is two numbers)
        const spoken = !it.digits && !lastDigits
        if (spoken && current >= 20 && current < 100 && current % 10 === 0 && v > 0 && v < 10) current += v // twenty five
        else if (spoken && current > 0 && current < 100 && v < 100 && Number.isInteger(current)) current = current * 100 + v // two fifty, twenty eight sixty
        else {
          flush()
          active = true
          current = v
        }
      } else if (v < lastMul) current += v // after a multiplier: दो हज़ार आठ सौ साठ
      else {
        flush()
        active = true
        current = v
      }
      lastWasUnit = true
      lastDigits = Boolean(it.digits)
    } else if (it.t === "mul") {
      if (frac) {
        current = applyFrac(frac, 1) // सवा सौ = 125, पौने हज़ार = 750
        frac = null
        active = true
      }
      if (!active) {
        active = true
        current = 1
      }
      if (it.v === 100) current = (current || 1) * 100
      else {
        total += (current || 1) * it.v
        current = 0
      }
      lastWasUnit = false
      lastMul = it.v
    } else if (it.t === "frac") {
      if (active && lastWasUnit) flush()
      frac = it.k
    } else if (it.t === "cur") {
      if (active) flush(true)
      else curBefore = true
    } else if (it.t === "break") {
      flush()
      frac = null
    }
    // join: keep going ("two hundred and fifty", "दो हज़ार और पांच सौ")
  }
  flush()
  return out
}

/**
  The number she meant as her answer. Numbers that were part of the question
  (the "2" in "2 किश्त देर से") are skipped when something else was said, and a
  number with a currency word attached wins over a bare one.
*/
export function pickAnswer(text: string, lang: Lang = "hi", exclude: number[] = []): number | null {
  const all = extractNumbers(text, lang)
  if (!all.length) return null
  const rest = all.filter((n) => !exclude.includes(n.value))
  const pool = rest.length ? rest : all
  const withCur = pool.filter((n) => n.currency)
  const pick = (withCur.length ? withCur : pool)[(withCur.length ? withCur : pool).length - 1]
  return pick.value
}

/** Several recogniser guesses for the same utterance: first one that contains a number wins. */
export function pickFromAlternatives(alts: string[], lang: Lang, exclude: number[] = []): { value: number; text: string } | null {
  for (const text of alts) {
    const value = pickAnswer(text, lang, exclude)
    if (value !== null) return { value, text }
  }
  return null
}

// ---------- speaking numbers in Hindi ----------

const hiWord = (n: number) => HI_WORDS[n].split("|")[0]

/** 29400 → "उनतीस हज़ार चार सौ". Hindi voices read these far more naturally than digits. */
export function hindiWords(n: number): string {
  n = Math.round(n)
  if (n === 0) return hiWord(0)
  const parts: string[] = []
  const crore = Math.floor(n / 1e7)
  const lakh = Math.floor((n % 1e7) / 1e5)
  const thousand = Math.floor((n % 1e5) / 1000)
  const hundred = Math.floor((n % 1000) / 100)
  const rest = n % 100
  if (crore) parts.push(hindiWords(crore), "करोड़")
  if (lakh) parts.push(hiWord(lakh), "लाख")
  if (thousand) parts.push(hiWord(thousand), "हज़ार")
  if (hundred) parts.push(hiWord(hundred), "सौ")
  if (rest) parts.push(hiWord(rest))
  return parts.join(" ")
}

const mrWord = (n: number) => MR_WORDS[n].split("|")[0]

/** 29400 → "एकोणतीस हजार चारशे". */
export function marathiWords(n: number): string {
  n = Math.round(n)
  if (n === 0) return mrWord(0)
  const parts: string[] = []
  const lakh = Math.floor(n / 1e5)
  const thousand = Math.floor((n % 1e5) / 1000)
  const hundred = Math.floor((n % 1000) / 100)
  const rest = n % 100
  if (lakh) parts.push(marathiWords(lakh), "लाख")
  if (thousand) parts.push(mrWord(thousand), "हजार")
  if (hundred) parts.push(hundred === 1 ? "एकशे" : mrWord(hundred) + "शे")
  if (rest) parts.push(mrWord(rest))
  return parts.join(" ")
}
