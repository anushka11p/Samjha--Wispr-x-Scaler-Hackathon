/*
  Spoken-number understanding for Hindi, Marathi, Tamil, Kannada, Bengali, Telugu, Gujarati,
  Punjabi, Malayalam, Odia, English and Hinglish.

  This is the deterministic half of Samjha: whatever the speech recogniser hands us
  ("ढाई सौ", "two fifty", "अट्ठाईस सौ साठ", "₹29,400", "दोनशे पन्नास", "இருநூற்று ஐம்பது"),
  the same words always become the same number. No model decides whether she was right.
*/

export type Lang = "hi" | "mr" | "ta" | "kn" | "bn" | "te" | "gu" | "pa" | "ml" | "or" | "en"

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
    .replace(/[\u09BC\u0A3C\u0ABC\u0B3C\u200C\u200D]/g, "") // the same nukta in Bengali, Gurmukhi, Gujarati, Odia; joiners
    .replace(/[\u0981\u0A81\u0B01]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 1)) // their chandrabindu → anusvara
    .replace(/\u0A70/g, "\u0A02") // Gurmukhi tippi → bindi: ਪੰਜ = ਪਂਜ
    .replace(/\u0A71/g, "") // Gurmukhi addak: ਉੱਨੀ = ਉਨੀ
    .replace(/[\u0D7A-\u0D7E]/g, (c) => ML_CHILLU[c]) // Malayalam chillu letters → letter + virama
    .toLowerCase()
}

const ML_CHILLU: Record<string, string> = { "\u0D7A": "\u0D23\u0D4D", "\u0D7B": "\u0D28\u0D4D", "\u0D7C": "\u0D30\u0D4D", "\u0D7D": "\u0D32\u0D4D", "\u0D7E": "\u0D33\u0D4D" }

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
  [40, "நாற்பது|நாற்பத்து|நாப்பது|நாப்பத்தி"], [50, "ஐம்பது|ஐம்பத்து|அம்பது|அம்பத்தி|ஐம்பத்தி"], [60, "அறுபது|அறுபத்து|அறுபத்தி"], [70, "எழுபது|எழுபத்து|எழுவது|எழுபத்தி"],
  [80, "எண்பது|எண்பத்து|எம்பது|எண்பத்தி"], [90, "தொண்ணூறு|தொண்ணூற்று"],
]
/** Tamil fuses hundreds and thousands into one word: இருநூற்று = 2 × 100, இரண்டாயிரத்து = 2 × 1000. */
const TA_FUSED: Array<[number, number, string]> = [
  [1, 100, "நூறு|நூற்று|நூத்து|நூத்தி"], [2, 100, "இருநூறு|இருநூற்று|எரநூறு|எரநூத்து|எரநூத்தி|இருநூத்து|இருநூத்தி"], [3, 100, "முந்நூறு|முன்னூறு|முந்நூற்று|முன்னூற்று|முன்னூத்து|முன்னூத்தி"],
  [4, 100, "நானூறு|நானூற்று|நானூத்து|நானூத்தி"], [5, 100, "ஐநூறு|ஐந்நூறு|ஐநூற்று|ஐந்நூற்று|அஞ்சூறு|ஐநூத்து|ஐநூத்தி"], [6, 100, "அறுநூறு|அறுநூற்று|அறுநூத்து|அறுநூத்தி"],
  [7, 100, "எழுநூறு|எழுநூற்று|எழுநூத்து|எழுநூத்தி"], [8, 100, "எண்ணூறு|எண்ணூற்று|எண்ணூத்து|எண்ணூத்தி"], [9, 100, "தொள்ளாயிரம்|தொள்ளாயிரத்து"],
  [1, 1000, "ஆயிரம்|ஆயிரத்து"], [2, 1000, "இரண்டாயிரம்|இரண்டாயிரத்து|ரெண்டாயிரம்|ரெண்டாயிரத்து|ரெண்டாயிரத்தி"],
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

/** Bengali 0–99, with the spellings Sarvam's recogniser writes. */
const BN_WORDS: string[] = [
  "শূন্য", "এক", "দুই|দু", "তিন", "চার", "পাঁচ", "ছয়|ছয়|ছ", "সাত", "আট", "নয়|নয়|ন",
  "দশ", "এগারো|এগার", "বারো|বার", "তেরো|তের", "চৌদ্দ|চোদ্দ", "পনেরো|পনের", "ষোলো|ষোল|শোল|শোলো", "সতেরো|সতের", "আঠারো|আঠার", "উনিশ",
  "বিশ|কুড়ি", "একুশ", "বাইশ", "তেইশ", "চব্বিশ", "পঁচিশ", "ছাব্বিশ", "সাতাশ", "আঠাশ", "উনত্রিশ|ঊনত্রিশ",
  "ত্রিশ|তিরিশ", "একত্রিশ", "বত্রিশ", "তেত্রিশ", "চৌত্রিশ", "পঁয়ত্রিশ", "ছত্রিশ", "সাঁইত্রিশ", "আটত্রিশ", "উনচল্লিশ|ঊনচল্লিশ",
  "চল্লিশ", "একচল্লিশ", "বিয়াল্লিশ", "তেতাল্লিশ", "চুয়াল্লিশ", "পঁয়তাল্লিশ", "ছেচল্লিশ", "সাতচল্লিশ", "আটচল্লিশ", "ঊনপঞ্চাশ|উনপঞ্চাশ",
  "পঞ্চাশ", "একান্ন", "বাহান্ন|বায়ান্ন", "তিপ্পান্ন", "চুয়ান্ন", "পঞ্চান্ন", "ছাপ্পান্ন", "সাতান্ন", "আটান্ন", "ঊনষাট|উনষাট",
  "ষাট", "একষট্টি", "বাষট্টি", "তেষট্টি", "চৌষট্টি", "পঁয়ষট্টি", "ছেষট্টি", "সাতষট্টি", "আটষট্টি", "ঊনসত্তর|উনসত্তর",
  "সত্তর", "একাত্তর", "বাহাত্তর", "তিয়াত্তর", "চুয়াত্তর", "পঁচাত্তর", "ছিয়াত্তর", "সাতাত্তর", "আটাত্তর", "উনআশি|ঊনআশি|উনাশি",
  "আশি", "একাশি", "বিরাশি", "তিরাশি", "চুরাশি", "পঁচাশি", "ছিয়াশি", "সাতাশি", "অষ্টআশি|আটাশি", "ঊননব্বই|উননব্বই",
  "নব্বই", "একানব্বই", "বিরানব্বই", "তিরানব্বই", "চুরানব্বই", "পঁচানব্বই", "ছিয়ানব্বই", "সাতানব্বই", "আটানব্বই", "নিরানব্বই",
]

/** Gujarati 0–99. */
const GU_WORDS: string[] = [
  "શૂન્ય", "એક", "બે", "ત્રણ", "ચાર", "પાંચ", "છ", "સાત", "આઠ", "નવ",
  "દસ", "અગિયાર", "બાર", "તેર", "ચૌદ", "પંદર", "સોળ", "સત્તર", "અઢાર", "ઓગણીસ",
  "વીસ", "એકવીસ", "બાવીસ", "તેવીસ", "ચોવીસ", "પચ્ચીસ", "છવ્વીસ", "સત્તાવીસ", "અઠ્ઠાવીસ", "ઓગણત્રીસ",
  "ત્રીસ", "એકત્રીસ", "બત્રીસ", "તેત્રીસ", "ચોત્રીસ", "પાંત્રીસ", "છત્રીસ", "સાડત્રીસ", "આડત્રીસ", "ઓગણચાલીસ",
  "ચાલીસ", "એકતાલીસ", "બેતાલીસ", "તેતાલીસ", "ચુંમાલીસ", "પિસ્તાલીસ", "છેતાલીસ", "સુડતાલીસ", "અડતાલીસ", "ઓગણપચાસ",
  "પચાસ", "એકાવન", "બાવન", "ત્રેપન", "ચોપન", "પંચાવન", "છપ્પન", "સત્તાવન", "અઠ્ઠાવન", "ઓગણસાઠ|ઓગણસાંઠ",
  "સાઠ|સાંઠ", "એકસઠ", "બાસઠ", "ત્રેસઠ", "ચોસઠ", "પાંસઠ", "છાસઠ", "સડસઠ", "અડસઠ", "ઓગણસિત્તેર|અગણોસિત્તેર",
  "સિત્તેર", "એકોતેર", "બોતેર|બોંતેર", "તોતેર", "ચુમોતેર", "પંચોતેર", "છોતેર", "સિત્યોતેર|સત્યોતેર", "ઇઠ્યોતેર|અઠ્યોતેર", "ઓગણાએંસી|ઓગણએંસી",
  "એંસી", "એક્યાસી", "બ્યાસી", "ત્યાસી", "ચોર્યાસી", "પંચ્યાસી", "છ્યાસી", "સિત્યાસી|સત્યાસી", "ઇઠ્યાસી|અઠ્યાસી", "નેવ્યાસી",
  "નેવું", "એકાણું", "બાણું", "ત્રાણું", "ચોરાણું", "પંચાણું", "છન્નું", "સત્તાણું|સતાણું", "અઠ્ઠાણું", "નવ્વાણું",
]

/** Punjabi 0–99. ਵੀ (20) is left out: it also means "also". */
const PA_WORDS: string[] = [
  "ਸਿਫ਼ਰ", "ਇੱਕ|ਇਕ", "ਦੋ", "ਤਿੰਨ", "ਚਾਰ", "ਪੰਜ", "ਛੇ", "ਸੱਤ", "ਅੱਠ", "ਨੌਂ|ਨੌ",
  "ਦਸ", "ਗਿਆਰਾਂ|ਗਿਆਰਾ", "ਬਾਰਾਂ|ਬਾਰਾ", "ਤੇਰਾਂ|ਤੇਰਾ", "ਚੌਦਾਂ|ਚੌਦਾ", "ਪੰਦਰਾਂ|ਪੰਦਰਾ", "ਸੋਲਾਂ|ਸੋਲਾ", "ਸਤਾਰਾਂ|ਸਤਾਰਾ", "ਅਠਾਰਾਂ|ਅਠਾਰਾ", "ਉੱਨੀ",
  "ਵੀਹ", "ਇੱਕੀ", "ਬਾਈ", "ਤੇਈ", "ਚੌਵੀ", "ਪੱਚੀ", "ਛੱਬੀ", "ਸਤਾਈ|ਸੱਤਾਈ", "ਅਠਾਈ", "ਉਨੱਤੀ|ਉਣੱਤੀ",
  "ਤੀਹ", "ਇਕੱਤੀ", "ਬੱਤੀ", "ਤੇਤੀ", "ਚੌਂਤੀ", "ਪੈਂਤੀ", "ਛੱਤੀ", "ਸੈਂਤੀ", "ਅਠੱਤੀ", "ਉਨਤਾਲੀ",
  "ਚਾਲੀ", "ਇਕਤਾਲੀ", "ਬਿਆਲੀ", "ਤਰਤਾਲੀ|ਤਿਰਤਾਲੀ", "ਚੁਤਾਲੀ", "ਪੈਂਤਾਲੀ", "ਛਿਆਲੀ", "ਸੰਤਾਲੀ", "ਅਠਤਾਲੀ", "ਉਨੰਜਾ",
  "ਪੰਜਾਹ", "ਇਕਵੰਜਾ", "ਬਵੰਜਾ", "ਤਰਵੰਜਾ", "ਚੁਰੰਜਾ", "ਪਚਵੰਜਾ", "ਛਪੰਜਾ", "ਸਤਵੰਜਾ", "ਅਠਵੰਜਾ", "ਉਨਾਹਠ|ਉਨਾਹਟ",
  "ਸੱਠ", "ਇਕਾਹਠ", "ਬਾਹਠ|ਬਾਹਟ", "ਤਰੇਹਠ", "ਚੌਂਹਠ", "ਪੈਂਹਠ", "ਛਿਆਹਠ", "ਸਤਾਹਠ", "ਅਠਾਹਠ", "ਉਨੱਤਰ",
  "ਸੱਤਰ", "ਇਕਹੱਤਰ", "ਬਹੱਤਰ", "ਤਿਹੱਤਰ", "ਚੁਹੱਤਰ|ਚਹੱਤਰ", "ਪਚਹੱਤਰ", "ਛਿਹੱਤਰ|ਛਿਅੱਤਰ", "ਸਤੱਤਰ", "ਅਠੱਤਰ", "ਉਨਾਸੀ",
  "ਅੱਸੀ", "ਇਕਾਸੀ", "ਬਿਆਸੀ", "ਤਿਰਾਸੀ", "ਚੌਰਾਸੀ", "ਪਚਾਸੀ", "ਛਿਆਸੀ", "ਸਤਾਸੀ", "ਅਠਾਸੀ", "ਉਨਾਨਵੇਂ|ਉਨਾਨਵੇ",
  "ਨੱਬੇ", "ਇਕਾਨਵੇਂ|ਇਕਾਨਵੇ", "ਬਾਨਵੇਂ|ਬਾਨਵੇ", "ਤਿਰਾਨਵੇਂ|ਤਿਰਾਨਵੇ", "ਚੁਰਾਨਵੇਂ|ਚੁਰਾਨਵੇ", "ਪਚਾਨਵੇਂ|ਪਚਾਨਵੇ", "ਛਿਆਨਵੇਂ|ਛਿਆਨਵੇ", "ਸਤਾਨਵੇਂ|ਸਤਾਨਵੇ", "ਅਠਾਨਵੇਂ|ਅਠੱਨਵੇ|ਅਠਾਨਵੇ", "ਨੜਿਨਵੇਂ|ਨਿੜਿਨਵੇਂ|ਨੜਿਨਵੇ",
]

/** Odia 0–99; the recogniser often drops the final ି (ତିରିଶି → ତିରିଶ), so both are listed. */
const OR_WORDS: string[] = [
  "ଶୂନ|ଶୂନ୍ୟ", "ଏକ", "ଦୁଇ", "ତିନି", "ଚାରି", "ପାଞ୍ଚ", "ଛଅ", "ସାତ", "ଆଠ", "ନଅ",
  "ଦଶ", "ଏଗାର", "ବାର", "ତେର", "ଚଉଦ", "ପନ୍ଦର", "ଷୋହଳ|ସୋହଳ", "ସତର", "ଅଠର", "ଊଣେଇଶି|ଅଣେଇଶ|ଉଣେଇଶ",
  "କୋଡ଼ିଏ", "ଏକୋଇଶି|ଏକୋଇଶ", "ବାଇଶି|ବାଇଶ", "ତେଇଶି|ତେଇଶ", "ଚବିଶି|ଚବିଶ", "ପଚିଶି|ପଚିଶ", "ଛବିଶି|ଛବିଶ", "ସତାଇଶି|ସତାଇଶ", "ଅଠାଇଶି|ଅଠାଇଶ", "ଅଣତିରିଶି|ଅଣତିରିଶ",
  "ତିରିଶି|ତିରିଶ", "ଏକତିରିଶି|ଏକତିରିଶ", "ବତିଶି|ବତିଶ", "ତେତିଶି|ତେତିଶ|ତେତିସ୍", "ଚଉତିରିଶି|ଚଉତିରିଶ", "ପଞ୍ଚତିରିଶି|ପଞ୍ଚତିରିଶ", "ଛତିଶି|ଛତିଶ", "ସଇଁତିରିଶି|ସଇଁତିରିଶ", "ଅଠତିରିଶି|ଅଠତିରିଶ", "ଅଣଚାଳିଶି|ଅଣଚାଳିଶ",
  "ଚାଳିଶି|ଚାଳିଶ", "ଏକଚାଳିଶି|ଏକଚାଳିଶ", "ବୟାଳିଶି|ବୟାଳିଶ", "ତେୟାଳିଶି|ତେୟାଳିଶ", "ଚଉରାଳିଶି|ଚଉରାଳିଶ", "ପଞ୍ଚଚାଳିଶି|ପଇଁଚାଳିଶ|ପଞ୍ଚଚାଳିଶ", "ଛୟାଳିଶି|ଛୟାଳିଶ", "ସତଚାଳିଶି|ସତଚାଳିଶ", "ଅଠଚାଳିଶି|ଅଠଚାଳିଶ", "ଅଣଚାଶ",
  "ପଚାଶ", "ଏକାବନ", "ବାଉନ", "ତେପନ", "ଚଉବନ", "ପଞ୍ଚାବନ", "ଛପନ", "ସତାବନ", "ଅଠାବନ", "ଅଣଷଠି",
  "ଷାଠିଏ|ଷାଠି", "ଏକଷଠି", "ବାଷଠି", "ତେଷଠି", "ଚଉଷଠି", "ପଞ୍ଚଷଠି", "ଛଅଷଠି", "ସତଷଠି", "ଅଠଷଠି", "ଅଣସ୍ତରି",
  "ସତୁରି", "ଏକସ୍ତରି", "ବାସ୍ତରି|ବାସ୍ତରୀ", "ତେସ୍ତରି", "ଚଉସ୍ତରି", "ପଞ୍ଚସ୍ତରି|ପଞ୍ଚସ୍ତରୀ", "ଛଅସ୍ତରି", "ସତସ୍ତରି|ସତସ୍ତରୀ", "ଅଠସ୍ତରି|ଅଠସ୍ତରୀ", "ଅଣାଅଶୀ",
  "ଅଶୀ", "ଏକାଅଶୀ", "ବୟାଅଶୀ", "ତେୟାଅଶୀ", "ଚଉରାଅଶୀ", "ପଞ୍ଚାଅଶୀ", "ଛୟାଅଶୀ", "ସତାଅଶୀ", "ଅଠାଅଶୀ", "ଅଣାନବେ",
  "ନବେ", "ଏକାନବେ", "ବୟାନବେ", "ତେୟାନବେ", "ଚଉରାନବେ", "ପଞ୍ଚାନବେ", "ଛୟାନବେ", "ସତାନବେ|ସାତାନବେ", "ଅଠାନବେ", "ଅନେଶତ",
]

/** Telugu units and tens; 21–99 are said as two words (ఇరవై ఐదు), so no compound table is needed. */
const TE_UNITS: Array<[number, string]> = [
  [0, "సున్నా"], [1, "ఒకటి|ఒక|ఒక్క"], [2, "రెండు"], [3, "మూడు"], [4, "నాలుగు"], [5, "ఐదు|అయిదు"], [6, "ఆరు"],
  [7, "ఏడు"], [8, "ఎనిమిది"], [9, "తొమ్మిది"], [10, "పది"], [11, "పదకొండు"], [12, "పన్నెండు"], [13, "పదమూడు"],
  [14, "పద్నాలుగు|పధ్నాలుగు"], [15, "పదిహేను|పదిహేనూ"], [16, "పదహారు|పదహారూ"], [17, "పదిహేడు"], [18, "పద్దెనిమిది"],
  [19, "పందొమ్మిది"], [20, "ఇరవై|ఇరువై"], [30, "ముప్పై|ముప్ఫై"], [40, "నలభై|నలబై"], [50, "యాభై|యాబై"], [60, "అరవై"],
  [70, "డెబ్బై|డెబ్భై"], [80, "ఎనభై|ఎనబై"], [90, "తొంభై|తొంబై"],
]

/** Malayalam units and tens. Compounds are built from their joining forms (ഇരുപത്തി + ഒന്ന് = ഇരുപത്തിയൊന്ന്). */
const ML_UNITS: Array<[number, string]> = [
  [0, "പൂജ്യം"], [1, "ഒന്ന്|ഒരു"], [2, "രണ്ട്"], [3, "മൂന്ന്"], [4, "നാല്"], [5, "അഞ്ച്"], [6, "ആറ്"], [7, "ഏഴ്"],
  [8, "എട്ട്"], [9, "ഒമ്പത്|ഒൻപത്"], [10, "പത്ത്"], [11, "പതിനൊന്ന്"], [12, "പന്ത്രണ്ട്"], [13, "പതിമൂന്ന്"],
  [14, "പതിനാല്"], [15, "പതിനഞ്ച്"], [16, "പതിനാറ്"], [17, "പതിനേഴ്"], [18, "പതിനെട്ട്"], [19, "പത്തൊമ്പത്|പത്തൊൻപത്"],
]
const ML_TENS: Array<[number, string]> = [
  [20, "ഇരുപത്"], [30, "മുപ്പത്"], [40, "നാല്പത്|നാൽപ്പത്|നാല്പ്പത്|നാൽപത്"], [50, "അമ്പത്|അൻപത്"], [60, "അറുപത്"],
  [70, "എഴുപത്"], [80, "എൺപത്|എമ്പത്"], [90, "തൊണ്ണൂറ്"],
]
const ML_HUNDREDS: Array<[number, string]> = [
  [1, "നൂറ്"], [2, "ഇരുന്നൂറ്|ഇരുനൂറ്"], [3, "മുന്നൂറ്"], [4, "നാനൂറ്|നാന്നൂറ്"], [5, "അഞ്ഞൂറ്"], [6, "അറുനൂറ്|അറുന്നൂറ്|ആറുനൂറ്"],
  [7, "എഴുന്നൂറ്|എഴുനൂറ്"], [8, "എണ്ണൂറ്"],
]
const ML_SIGN: Record<string, string> = { "അ": "", "ആ": "ാ", "ഇ": "ി", "ഈ": "ീ", "ഉ": "ു", "എ": "െ", "ഏ": "േ", "ഒ": "ൊ", "ഓ": "ോ" }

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
  "টাকা", "টাকার", "রুপি", "రూపాయలు", "రూపాయి", "రూపాయల", "రూ", "રૂપિયા", "રૂપિયો", "રૂપિયાનો",
  "ਰੁਪਏ", "ਰੁਪਈਏ", "ਰੁਪਿਆ", "ਰੂਪੇ", "രൂപ", "രൂപയാണ്", "ടാക്ക", "ଟଙ୍କା", "ଟୋଙ୍କା",
]
const JOIN = ["and", "aur", "और", "व", "आणि", "மற்றும்", "ಮತ್ತು", "এবং", "మరియు", "અને", "ਅਤੇ", "ഉം", "ଏବଂ", "&"]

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

function bengali(lex: Lexicon) {
  BN_WORDS.forEach((s, i) => addAll(lex, s, [{ t: "num", v: i }]))
  addAll(lex, "দেড়", [{ t: "num", v: 1.5 }])
  addAll(lex, "আড়াই", [{ t: "num", v: 2.5 }])
  addAll(lex, "সোয়া", [{ t: "frac", k: "sawa" }])
  addAll(lex, "সাড়ে", [{ t: "frac", k: "saadhe" }])
  addAll(lex, "পৌনে", [{ t: "frac", k: "paune" }])
  addAll(lex, "শো|শ|শত", [{ t: "mul", v: 100 }])
  addAll(lex, "একশো|একশ", [{ t: "mul", v: 100 }])
  addAll(lex, "দুশো|দুশ", [{ t: "num", v: 2 }, { t: "mul", v: 100 }])
  addAll(lex, "হাজার", [{ t: "mul", v: 1000 }])
  addAll(lex, "লাখ|লক্ষ", [{ t: "mul", v: 1e5 }])
  addAll(lex, "কোটি", [{ t: "mul", v: 1e7 }])
}

function gujarati(lex: Lexicon) {
  GU_WORDS.forEach((s, i) => addAll(lex, s, [{ t: "num", v: i }]))
  addAll(lex, "દોઢ", [{ t: "num", v: 1.5 }])
  addAll(lex, "અઢી", [{ t: "num", v: 2.5 }])
  addAll(lex, "સવા", [{ t: "frac", k: "sawa" }])
  addAll(lex, "સાડા", [{ t: "frac", k: "saadhe" }])
  addAll(lex, "પોણા", [{ t: "frac", k: "paune" }])
  addAll(lex, "સો", [{ t: "mul", v: 100 }])
  addAll(lex, "બસો", [{ t: "num", v: 2 }, { t: "mul", v: 100 }])
  addAll(lex, "હજાર", [{ t: "mul", v: 1000 }])
  addAll(lex, "લાખ", [{ t: "mul", v: 1e5 }])
  addAll(lex, "કરોડ", [{ t: "mul", v: 1e7 }])
}

function punjabi(lex: Lexicon) {
  PA_WORDS.forEach((s, i) => addAll(lex, s, [{ t: "num", v: i }]))
  addAll(lex, "ਡੇਢ", [{ t: "num", v: 1.5 }])
  addAll(lex, "ਢਾਈ", [{ t: "num", v: 2.5 }])
  addAll(lex, "ਸਵਾ", [{ t: "frac", k: "sawa" }])
  addAll(lex, "ਸਾਢੇ", [{ t: "frac", k: "saadhe" }])
  addAll(lex, "ਪੌਣੇ", [{ t: "frac", k: "paune" }])
  addAll(lex, "ਸੌ", [{ t: "mul", v: 100 }])
  addAll(lex, "ਹਜ਼ਾਰ|ਹਜਾਰ", [{ t: "mul", v: 1000 }])
  addAll(lex, "ਲੱਖ", [{ t: "mul", v: 1e5 }])
  addAll(lex, "ਕਰੋੜ", [{ t: "mul", v: 1e7 }])
}

function odia(lex: Lexicon) {
  OR_WORDS.forEach((s, i) => addAll(lex, s, [{ t: "num", v: i }]))
  addAll(lex, "ଦେଢ଼", [{ t: "num", v: 1.5 }])
  addAll(lex, "ଅଢ଼େଇ", [{ t: "num", v: 2.5 }])
  addAll(lex, "ସଉଆ|ସୱା", [{ t: "frac", k: "sawa" }])
  addAll(lex, "ସାଢ଼େ", [{ t: "frac", k: "saadhe" }])
  addAll(lex, "ପାଉଣେ", [{ t: "frac", k: "paune" }])
  addAll(lex, "ଶହ|ଶହେ", [{ t: "mul", v: 100 }])
  addAll(lex, "ହଜାର", [{ t: "mul", v: 1000 }])
  addAll(lex, "ଲକ୍ଷ", [{ t: "mul", v: 1e5 }])
  addAll(lex, "କୋଟି", [{ t: "mul", v: 1e7 }])
}

function telugu(lex: Lexicon) {
  for (const [v, s] of TE_UNITS) addAll(lex, s, [{ t: "num", v }])
  addAll(lex, "వంద|వందలు|వందల|నూరు", [{ t: "mul", v: 100 }])
  addAll(lex, "రెండొందలు|రెండొందల|రెన్నూరు", [{ t: "num", v: 2 }, { t: "mul", v: 100 }])
  addAll(lex, "వెయ్యి|వేయి|వేలు|వేల", [{ t: "mul", v: 1000 }])
  addAll(lex, "పదివేలు|పదివేల", [{ t: "num", v: 10 }, { t: "mul", v: 1000 }])
  addAll(lex, "లక్ష|లక్షా|లక్షల|లక్షలు", [{ t: "mul", v: 1e5 }])
  addAll(lex, "కోటి|కోట్లు", [{ t: "mul", v: 1e7 }])
}

/** Malayalam glues numbers into one word (ഇരുപത്തിയൊമ്പതിനായിരത്തി), so we also register the pieces
    and let expand() split a word into them. */
function malayalam(lex: Lexicon) {
  const num = (v: number): Item[] => [{ t: "num", v }]
  const put = (w: string, items: Item[]) => {
    const k = normText(w)
    if (!lex.has(k)) lex.set(k, items)
  }
  const virama = "്"
  const units = ML_UNITS.flatMap(([v, s]) => s.split("|").map((w) => [v, normText(w)] as const))
  for (const [v, w] of units) {
    put(w, num(v))
    if (w.endsWith(virama)) put(w.slice(0, -1), num(v)) // stem before a suffix: രണ്ട + ായിരം
    const sign = ML_SIGN[w[0]]
    if (sign !== undefined && v > 0 && v < 10) {
      const rest = w.slice(1)
      put("യ" + sign + rest, num(v)) // ഇരുപത്തി|യൊന്ന്
      if (rest.endsWith(virama)) put("യ" + sign + rest.slice(0, -1), num(v))
      if (sign) put(sign + rest, num(v)) // ഇരുപത്ത|ൊന്ന്
      else put(rest, num(v)) // നൂറ്റ|മ്പത്
    }
  }
  for (const [v, s] of ML_TENS) {
    for (const raw of s.split("|")) {
      const w = normText(raw)
      put(w, num(v))
      const stem = w.slice(0, -1) // ഇരുപത
      put(stem, num(v))
      const join = w.endsWith("ത്") ? w.slice(0, -2) + "ത്തി" : stem + "്റി" // ഇരുപത്തി, തൊണ്ണൂറ്റി
      put(join, num(v))
      put(join.slice(0, -1), num(v)) // ഇരുപത്ത
      if (v > 0) {
        const sign = ML_SIGN[w[0]]
        if (sign === "") put(w.slice(1), num(v)) // ...റ്റ|മ്പത്
      }
    }
  }
  for (const [n, s] of ML_HUNDREDS) {
    for (const raw of s.split("|")) {
      const w = normText(raw)
      const items: Item[] = n === 1 ? [{ t: "mul", v: 100 }] : [...num(n), { t: "mul", v: 100 }]
      put(w, items)
      put(w.slice(0, -1) + "്റി", items) // നൂറ്റി
      put(w.slice(0, -1) + "്റ", items) // നൂറ്റ + അമ്പത്
    }
  }
  const thousand: Item[] = [{ t: "mul", v: 1000 }]
  for (const w of ["ആയിരം", "ആയിരത്തി", "ആയിരത്ത", "ായിരം", "ായിരത്തി", "ായിരത്ത", "ിനായിരം", "ിനായിരത്തി", "ിനായിരത്ത"]) put(w, thousand)
  for (const w of ["തൊള്ളായിരം", "തൊള്ളായിരത്തി", "തൊള്ളായിരത്ത"]) put(w, [...num(9), { t: "mul", v: 100 }])
  for (const w of ["ലക്ഷം", "ലക്ഷത്തി", "ലക്ഷത്ത"]) put(w, [{ t: "mul", v: 1e5 }])
  for (const w of ["കോടി"]) put(w, [{ t: "mul", v: 1e7 }])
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
    bn: build(common, hinglish, bengali),
    te: build(common, hinglish, telugu),
    gu: build(common, hinglish, gujarati),
    pa: build(common, hinglish, punjabi),
    ml: build(common, hinglish, malayalam),
    or: build(common, hinglish, odia),
    en: build(common, marathi, hindi, hinglish),
  }
})()

// ---------- tokenising ----------

function toLatinDigits(s: string) {
  return s
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966)) // Devanagari ०–९
    .replace(/[௦-௯]/g, (d) => String(d.charCodeAt(0) - 0x0be6)) // Tamil ௦–௯
    .replace(/[೦-೯]/g, (d) => String(d.charCodeAt(0) - 0x0ce6)) // Kannada ೦–೯
    .replace(/[\u09E6-\u09EF\u0A66-\u0A6F\u0AE6-\u0AEF\u0B66-\u0B6F\u0C66-\u0C6F\u0D66-\u0D6F]/g, (d) => String((d.charCodeAt(0) - 6) & 0xf)) // Bengali, Gurmukhi, Gujarati, Odia, Telugu, Malayalam digits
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
  // Bengali, Gujarati and Odia fuse hundreds too: চারশো, આઠસો, ଚାରିଶହ
  for (const suf of ["শো", "સો", "ଶହ", "ଶହେ"]) {
    if (tok.endsWith(suf) && tok.length > suf.length) {
      const head = expand(tok.slice(0, -suf.length), lex, depth + 1)
      if (head.length && head.every((x) => x.t === "num" || x.t === "frac")) return [...head, { t: "mul", v: 100 }]
    }
  }
  // Malayalam glues whole numbers into one word: split it into pieces the lexicon knows
  if (/[\u0D00-\u0D7F]/.test(tok)) {
    const parts = glue(tok, lex)
    if (parts) return parts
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

/** The longest-first split of a glued word into lexicon pieces, or null if any of it is left over. */
function glue(tok: string, lex: Lexicon, memo = new Map<number, Item[] | null>(), at = 0): Item[] | null {
  if (at === tok.length) return []
  if (memo.has(at)) return memo.get(at)!
  let found: Item[] | null = null
  for (let end = tok.length; end > at + 1 && !found; end--) {
    const hit = lex.get(tok.slice(at, end))
    if (!hit || hit.some((x) => x.t === "break")) continue
    const rest = glue(tok, lex, memo, end)
    if (rest) found = [...hit, ...rest]
  }
  memo.set(at, found)
  return found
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
  /** the last thousand, lakh or crore in this number: the same or a bigger one after it starts a second number */
  let lastBig = 0
  let frac: "sawa" | "saadhe" | "paune" | null = null
  let curBefore = false

  const flush = (curAfter = false) => {
    if (active) out.push({ value: Math.round((total + current) * 100) / 100, currency: curAfter || curBefore, index: out.length })
    total = 0
    current = 0
    active = false
    lastWasUnit = false
    lastMul = Infinity
    lastBig = 0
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
        // "बारह हज़ार और सात हज़ार": a thousand after a thousand is a second number, not ₹19,000
        if (lastBig > 0 && it.v >= lastBig) {
          const carry = current
          out.push({ value: Math.round(total * 100) / 100, currency: curBefore, index: out.length })
          total = 0
          current = carry
          curBefore = false
        }
        total += (current || 1) * it.v
        current = 0
        lastBig = it.v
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

// ---------- speaking numbers in Kannada ----------

const KN_SPOKEN = new Map<number, string>()
for (const [v, w] of [...KN_UNITS, ...knCompounds()]) if (!KN_SPOKEN.has(v)) KN_SPOKEN.set(v, w.split("|")[0])

/**
  2860 → "ಎರಡು ಸಾವಿರದ ಎಂಟುನೂರ ಅರವತ್ತು". Sarvam's Kannada voice drops parts of long digit
  amounts (it said ₹2,860 as 2,800 in our test) but reads the words exactly.
*/
export function kannadaWords(n: number): string {
  n = Math.round(n)
  if (n < 100) return KN_SPOKEN.get(n) ?? String(n)
  const parts: string[] = []
  const lakh = Math.floor(n / 1e5)
  const thousand = Math.floor((n % 1e5) / 1000)
  const hundred = Math.floor((n % 1000) / 100)
  const rest = n % 100
  if (lakh) parts.push(kannadaWords(lakh), n % 1e5 ? "ಲಕ್ಷದ" : "ಲಕ್ಷ")
  if (thousand) parts.push(kannadaWords(thousand), n % 1000 ? "ಸಾವಿರದ" : "ಸಾವಿರ")
  if (hundred) {
    const h = KN_HUNDREDS[hundred - 1][1].split("|")[0]
    parts.push(rest ? h.slice(0, -1) : h) // ಎಂಟುನೂರ ಅರವತ್ತು, ಎಂಟುನೂರು
  }
  if (rest) parts.push(KN_SPOKEN.get(rest)!)
  return parts.join(" ")
}
