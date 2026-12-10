/*
  Jeevan Chitra: her life, in four questions, asked once.

    1. what work brings money home        → archetype (dairy, vendor, tailoring, daily wage, farming, kirana, salaried)
    2. when the money comes, when it's less → rhythm (daily, weekly, monthly, seasonal, lump) and low months
    3. a good month and a hard month       → two amounts
    4. other instalments, chit fund, SHG   → what she already pays each month

  Fixed word lists and numbers.ts turn what she says into these fields; no model guesses. She hears
  all of it read back and says yes or no (intent.ts), and nothing is kept until she says yes.

  FIREWALL. The profile is used for two things only: explaining the loan in her own money (her units,
  scenarios) and Samjha Sarathi after she signs. It is never sent to the lender, never in the sealed
  record, and never an input to underwriting or pricing:
  - SessionPayload (sync.ts) and SealedRecord (record.ts) declare `profile?: never`, so code that
    tried to put it there would not compile;
  - the lender's server copies only the fields it knows (normalizeSession), so a profile sent by
    mistake is dropped, and tests check both;
  - the one thing derived from it that the lender sees is what it saw before the profile existed:
    the affordability level and share (checks.ts), never an amount, her work or her months.
  On the officer's phone it is kept in memory for the session only, never in localStorage.
*/
import { extractNumbers, type Lang } from "./numbers"
import { firstOf, hit, without, words, type Keys } from "./keys"
import { yesNo } from "./intent"

export const ARCHETYPES = ["dairy", "vendor", "tailoring", "dailyWage", "farming", "kirana", "salaried", "other"] as const
export type Archetype = (typeof ARCHETYPES)[number]
export const RHYTHMS = ["daily", "weekly", "monthly", "seasonal", "lump"] as const
export type Rhythm = (typeof RHYTHMS)[number]
export const OBLIGATIONS = ["loan", "chit", "shg"] as const
export type Obligation = (typeof OBLIGATIONS)[number]
export const SEASONS = ["summer", "monsoon", "winter"] as const
export type Season = (typeof SEASONS)[number]
/** The months each season stands for when she names it (1 = January). Rough on purpose: she hears back what she said. */
export const SEASON_MONTHS: Record<Season, number[]> = { summer: [4, 5, 6], monsoon: [7, 8, 9], winter: [12, 1, 2] }

export type Profile = {
  v: 1
  archetype: Archetype
  rhythm: Rhythm | null
  /** what comes home in a good month and in a hard month, in rupees; null if she didn't say */
  good: number | null
  bad: number | null
  /** what she already pays every month besides this loan: 0 = nothing, null = she didn't say */
  other: { kinds: Obligation[]; monthly: number | null }
  /** months (1–12) when less money comes */
  lowMonths: number[]
}

export const emptyProfile = (): Profile => ({ v: 1, archetype: "other", rhythm: null, good: null, bad: null, other: { kinds: [], monthly: null }, lowMonths: [] })

// ---------------- 1. her work ----------------

/** In order: the first that matches wins, so "खेत में मज़दूरी" is a wage and "दूध की दुकान" is dairy. */
const ARCHETYPE_KEYS: Array<[Archetype, Keys]> = [
  ["salaried", { parts: ["नौकरी", "तनख्वाह", "तनखा", "वेतन", "सैलरी", "नोकरी", "पगार", "சம்பள", "ಸಂಬಳ", "ನೌಕರಿ", "salary", "salaried", "naukri", "tankhwah"], words: ["job"] }],
  [
    "dailyWage",
    {
      parts: ["मजदूर", "मजुर", "मजूर", "दिहाडी", "मनरेगा", "नरेगा", "रोजंदारी", "रोजगार हमी", "बेलदार", "கூலி", "கட்டிட வேலை", "நூறு நாள் வேலை", "ಕೂಲಿ", "ದಿನಗೂಲಿ", "ನರೇಗಾ", "ಗಾರೆ ಕೆಲಸ", "wage", "labour", "labor", "mazdoor", "majdoor", "mazdur", "dihadi", "nrega", "construction"],
    },
  ],
  ["tailoring", { parts: ["सिलाई", "सिलाइ", "सिलती", "सिलने", "दर्जी", "टेलर", "कढाई", "ब्लाउज", "शिवण", "शिवते", "शिलाई", "தையல்", "தைக்க", "டெய்லர்", "ಹೊಲಿಗೆ", "ಹೊಲಿಯ", "ಟೈಲರ್", "tailor", "stitch", "sewing", "silai", "embroider"] }],
  [
    "dairy",
    {
      parts: ["दूध", "दुध", "भैंस", "भैस", "म्हैस", "म्हशी", "बकरी", "शेळी", "पशु", "मवेशी", "डेयरी", "डेरी", "डेअरी", "गोठा", "जनावर", "பால்", "பாலை", "பாலுக்கு", "மாடு", "மாட்டு", "எருமை", "பசு", "கறவை", "ಹಾಲು", "ಹಾಲಿನ", "ಹಸು", "ಎಮ್ಮೆ", "ಮೇಕೆ", "ಡೈರಿ", "doodh", "dudh", "bhains", "milk", "dairy", "cattle", "buffalo"],
      words: ["गाय", "गायें", "गायों", "गायी", "ஆடு", "ஆடுகள்", "ಆಡು", "ದನ", "ದನಗಳು", "ದನಕರು", "cow", "cows", "goat", "goats"],
    },
  ],
  [
    "farming",
    {
      parts: ["खेती", "किसान", "फसल", "गेहूं", "बटाई", "शेती", "शेतकरी", "शेतात", "पिका", "விவசாய", "வயல்", "நெல்", "பயிர்", "அறுவடை", "ವ್ಯವಸಾಯ", "ಕೃಷಿ", "ರೈತ", "ಬೆಳೆ", "ಗದ್ದೆ", "kheti", "kisan", "farm", "crop", "harvest", "agricultur"],
      words: ["खेत", "खेतों", "धान", "शेत", "पीक", "ಹೊಲ", "ಹೊಲದ", "ಹೊಲದಲ್ಲಿ", "ಹೊಲಕ್ಕೆ", "khet"],
    },
  ],
  [
    "vendor",
    {
      parts: ["सब्जी", "सब्जि", "ठेला", "ठेले", "ठेली", "रेहडी", "फेरीवाल", "फुटपाथ", "भाजी", "हातगाडी", "फळ", "காய்கறி", "தள்ளுவண்டி", "ತರಕಾರಿ", "ತಳ್ಳುಗಾಡಿ", "ಹಣ್ಣು", "ಬೀದಿ ವ್ಯಾಪಾರ", "sabzi", "sabji", "thela", "rehdi", "vegetable", "fruit", "hawker", "vendor", "cart", "street"],
      words: ["फल", "फलों", "फेरी", "हाट", "பூ", "பழம்", "ಹೂವು"],
    },
  ],
  ["kirana", { parts: ["किराना", "किराने", "किराणा", "दुकान", "परचून", "जनरल स्टोर", "गुमटी", "टपरी", "மளிகை", "பெட்டிக்கடை", "ಕಿರಾಣಿ", "ಅಂಗಡಿ", "ದಿನಸಿ", "kirana", "dukan", "dukaan", "shop", "store", "grocery"], words: ["கடை", "கடையில்", "கடைல", "கடையும்"] }],
]

/** The livelihood she named, or null if none of the words were heard (never a guess). */
export const archetypeOf = (text: string): Archetype | null => firstOf(text, ARCHETYPE_KEYS)

// ---------------- 2. when money comes, and when it's less ----------------

const DAY_WORDS: Keys = { parts: ["दिन", "दिवस", "நாள்", "நாளுக்கு", "நாட்க", "ದಿನ", "days", "din"] }

/** In order: a week before a day ("रोज़ बेचती हूँ, हफ़्ते में पैसा"), and harvest or "sometimes" last, since they are often said about something else. */
const RHYTHM_KEYS: Array<[Rhythm, Keys]> = [
  ["weekly", { parts: ["हफ्त", "सप्ताह", "आठवड", "पंधरवड", "வாரம்", "வாரா", "வாரத்துக்கு", "வாரத்திற்கு", "ವಾರಕ್ಕೆ", "ವಾರಕ್ಕೊಮ್ಮೆ", "ವಾರದ", "ಪ್ರತಿ ವಾರ", "week", "fortnight", "hafte", "hafta"], words: ["ವಾರ"] }],
  [
    "daily",
    {
      parts: ["रोज", "हर दिन", "प्रतिदिन", "दिहाडी", "दररोज", "दिवसाला", "தினமும்", "தினசரி", "தினம்", "ஒவ்வொரு நாளும்", "நாள்தோறும்", "தினக்கூலி", "ಪ್ರತಿದಿನ", "ದಿನನಿತ್ಯ", "ದಿನಕ್ಕೆ", "daily", "every day", "per day", "each day", "har din"],
      words: ["ದಿನಾ", "ದಿನಾಲೂ", "ದಿನಾಲು", "roz", "rozana"],
    },
  ],
  [
    "monthly",
    {
      parts: ["हर महीने", "हर महीना", "महीने में एक", "मासिक", "हर माह", "तनख्वाह", "तनखा", "सैलरी", "वेतन", "महिन्याला", "दरमहा", "पगार", "மாதா மாதம்", "ஒவ்வொரு மாதமும்", "மாசா மாசம்", "மாதம் ஒரு", "சம்பள", "ಪ್ರತಿ ತಿಂಗಳು", "ತಿಂಗಳಿಗೊಮ್ಮೆ", "ತಿಂಗಳಿಗೆ", "ಸಂಬಳ", "every month", "monthly", "once a month", "a month", "salary", "har mahine"],
    },
  ],
  ["seasonal", { parts: ["फसल", "साल में दो बार", "साल में एक बार", "हंगाम", "सुगी", "पिकावर", "அறுவடை", "போகம்", "ಸುಗ್ಗಿ", "ಬೆಳೆ", "harvest", "crop", "twice a year", "once a year", "fasal"], words: ["पीक"] }],
  ["lump", { parts: ["कभी कभी", "कभी भी", "एक साथ", "एकमुश्त", "ठेका", "ठेके", "कधी कधी", "एकदम", "एकरकमी", "சில நேரம்", "எப்போதாவது", "மொத்தமாக", "ಕೆಲವೊಮ್ಮೆ", "ಒಮ್ಮೆಲೇ", "sometimes", "all at once", "lump", "contract", "irregular", "kabhi kabhi"] }],
]

/** When the money comes. "Every 10 or 15 days" (a dairy's payment) counts as weekly: it comes in less than a month. */
export function rhythmOf(text: string, lang: Lang): Rhythm | null {
  const n = extractNumbers(text, lang).map((x) => x.value)
  if (hit(text, DAY_WORDS) && n.some((v) => v >= 5 && v <= 20)) return "weekly"
  return firstOf(text, RHYTHM_KEYS)
}

const SEASON_KEYS: Array<[Season, Keys]> = [
  ["summer", { parts: ["गर्मी", "गरमी", "उन्हाळ", "கோடை", "வெயில் காலம்", "ಬೇಸಿಗೆ", "summer", "garmi"] }],
  ["monsoon", { parts: ["बरसात", "बारिश", "मानसून", "पावसाळ", "पाऊस", "மழை", "ಮಳೆ", "monsoon", "rain", "barsaat", "baarish"] }],
  ["winter", { parts: ["सर्दी", "सर्दियों", "ठंड", "जाडा", "जाडे", "हिवाळ", "थंडी", "குளிர்", "பனிக்காலம்", "ಚಳಿ", "winter", "cold", "sardi"] }],
]

/** Month names, January first. Short ones are whole words only; Marathi's मे (May) only in Marathi, where Hindi's में can't be meant. */
const MONTH_KEYS: Keys[] = [
  { parts: ["जनवरी", "जानेवारी", "ஜனவரி", "ಜನವರಿ"], words: ["january"] },
  { parts: ["फरवरी", "फेब्रुवारी", "பிப்ரவரி", "ಫೆಬ್ರವರಿ"], words: ["february"] },
  { parts: ["मार्च", "மார்ச", "ಮಾರ್ಚ"], words: ["march"] },
  { parts: ["अप्रैल", "एप्रिल", "ஏப்ரல", "ಏಪ್ರಿಲ"], words: ["april"] },
  { words: ["मई", "மே", "ಮೇ", "may"] },
  { parts: ["जून", "ஜூன", "ಜೂನ"], words: ["june"] },
  { parts: ["जुलाई", "जुलै", "ஜூலை", "ಜುಲೈ"], words: ["july"] },
  { parts: ["अगस्त", "ऑगस्ट", "ஆகஸ்ட", "ಆಗಸ್ಟ"], words: ["august"] },
  { parts: ["सितंबर", "सितम्बर", "सप्टेंबर", "செப்டம்பர", "ಸೆಪ್ಟೆಂಬರ"], words: ["september"] },
  { parts: ["अक्टूबर", "अक्तूबर", "ऑक्टोबर", "அக்டோபர", "ಅಕ್ಟೋಬರ"], words: ["october"] },
  { parts: ["नवंबर", "नवम्बर", "नोव्हेंबर", "நவம்பர", "ನವೆಂಬರ"], words: ["november"] },
  { parts: ["दिसंबर", "दिसम्बर", "डिसेंबर", "டிசம்பர", "ಡಿಸೆಂಬರ"], words: ["december"] },
]

/** The months she named as hard, by season or by name: sorted, each once. */
export function lowMonthsOf(text: string, lang: Lang): number[] {
  const out = new Set<number>()
  for (const [s, k] of SEASON_KEYS) if (hit(text, k)) SEASON_MONTHS[s].forEach((m) => out.add(m))
  MONTH_KEYS.forEach((k, i) => hit(text, k) && out.add(i + 1))
  if (lang === "mr" && hit(text, { words: ["मे"] })) out.add(5)
  return [...out].sort((a, b) => a - b)
}

// ---------------- 3. a good month and a hard month ----------------

/** a month's money below this is a number about something else: two buffaloes, ten days */
const MIN_MONTH = 500
const SAME: Keys = { parts: ["एक जैसा", "एक सा", "एकसा", "बराबर", "सारखे", "सारखाच", "सारखं", "ஒரே மாதிரி", "ஒரே அளவு", "ಒಂದೇ", "same", "ek jaisa"] }
const NOTHING: Keys = { parts: ["कुछ नहीं", "कुछ भी नहीं", "शून्य", "काही नाही", "काहीच नाही", "ஒன்றும் இல்லை", "எதுவும் இல்லை", "ஒண்ணும் இல்லை", "ಏನೂ ಇಲ್ಲ", "ಏನು ಇಲ್ಲ", "nothing", "zero", "kuch nahi"] }

/** "Nothing comes" in a hard month: zero, not "didn't say". */
export const saysNothing = (text: string) => hit(text, NOTHING)
/** "The same every month": the hard month is the good month. */
export const saysSame = (text: string) => hit(text, SAME)
/** "It's right", the natural answer to "is that right?", which yesNo alone doesn't hear */
const RIGHT: Keys = { parts: ["सही", "बरोबर", "बराबर", "சரி", "ಸರಿ", "correct", "sahi"], words: ["right", "ठीक"] }
export const saysRight = (text: string) => hit(text, RIGHT)

/** The larger amount is the good month, whichever order she says them in; one amount is the good month only. */
export function amountsOf(text: string, lang: Lang): { good: number | null; bad: number | null } {
  const n = extractNumbers(without(text, SAME), lang)
    .map((x) => x.value)
    .filter((v) => v >= MIN_MONTH && v <= 10_000_000)
  if (n.length >= 2) return { good: Math.max(...n), bad: Math.min(...n) }
  if (n.length === 1) return { good: n[0], bad: hit(text, SAME) ? n[0] : saysNothing(text) ? 0 : null }
  return { good: null, bad: null }
}

// ---------------- 4. what she already pays ----------------

const OBLIGATION_KEYS: Record<Obligation, Keys> = {
  loan: { parts: ["किश्त", "किस्त", "लोन", "कर्ज", "उधार", "हप्त", "கடன", "தவணை", "லோன்", "ಕಂತು", "ಲೋನ್", "loan", "instalment", "installment", "kisht", "kist", "karz"], words: ["ಸಾಲ", "ಸಾಲದ", "ಸಾಲಕ್ಕೆ", "emi"] },
  chit: { parts: ["चिट", "कमेटी", "कमिटी", "बीसी", "भिशी", "சீட்டு", "சிட்", "ಚೀಟಿ", "ಚಿಟ್", "chit", "committee", "kitty", "bhishi"] },
  shg: { parts: ["समूह", "स्वयं सहायता", "बचत गट", "महिला मंडल", "जीविका", "मंडळ", "மகளிர்", "சுய உதவி", "குழு", "ಸ್ವಸಹಾಯ", "ಸಂಘ", "ಸ್ತ್ರೀಶಕ್ತಿ", "self help", "shg", "group", "samuh", "sangha"] },
}
const NONE: Keys = { parts: ["कोई नहीं", "कुछ नहीं", "काही नाही", "எதுவும் இல்லை", "ಏನೂ ಇಲ್ಲ", "none", "nothing", "nil"] }
/** what she pays in a month; a bigger number is the size of a loan, not its instalment */
const MAX_MONTHLY = 20000

export function obligationsOf(text: string, lang: Lang): { kinds: Obligation[]; monthly: number | null; none: boolean } {
  const kinds = OBLIGATIONS.filter((k) => hit(text, OBLIGATION_KEYS[k]))
  const n = extractNumbers(text, lang)
    .map((x) => x.value)
    .filter((v) => v >= 50 && v <= MAX_MONTHLY)
  const monthly = n.length ? n.reduce((a, b) => a + b, 0) : null
  if (!kinds.length && monthly === null && (hit(text, NONE) || yesNo(text) === false)) return { kinds: [], monthly: 0, none: true }
  return { kinds, monthly, none: false }
}

// ---------------- the read-back: which part to change ----------------

export type Part = "work" | "timing" | "amounts" | "other"
export const PARTS: Part[] = ["work", "timing", "amounts", "other"]

const PART_KEYS: Array<[Part, Keys]> = [
  ["other", { parts: ["दूसरी", "दूसरे", "दुसरे", "इतर", "வேறு", "ಬೇರೆ", "other"] }],
  ["timing", { parts: ["எப்போது", "ಯಾವಾಗ", "when"], words: ["कब", "kab", "कधी"] }],
  ["amounts", { parts: ["कितना", "कितनी", "किती", "रकम", "எவ்வளவு", "ಎಷ್ಟು", "how much", "amount", "kitna"] }],
  ["work", { parts: ["काम", "व्यवसाय", "வேலை", "ಕೆಲಸ", "work", "job", "kaam"] }],
]

/** The part of the read-back she says is wrong, or null. A kind of payment means "other"; a number means the amounts. */
export function partOf(text: string, lang: Lang): Part | null {
  if (OBLIGATIONS.some((k) => hit(text, OBLIGATION_KEYS[k]))) return "other"
  const p = firstOf(text, PART_KEYS)
  if (p) return p
  if (RHYTHM_KEYS.some(([, k]) => hit(text, k))) return "timing"
  if (extractNumbers(text, lang).some((x) => x.value >= 100)) return "amounts"
  return null
}

// ---------------- her units ----------------

/** Two harvests a year (kharif and rabi) is assumed; she hears the assumption said out loud with the amount. */
export const HARVEST_GAP = 6

export type Units = {
  /** which month the units are planned on: a hard one if she gave it, else the only one she gave */
  planOn: "hard" | "usual" | null
  /** that month's money a day */
  perDay: number | null
  /** one instalment as days of that money, rounded up */
  kishtDays: number | null
  /** the instalment as a week's share (four weeks make one): rounded up to ₹5 */
  perWeek: number
  /** a seasonal earner: the instalments until the next harvest, added up */
  perHarvest: { kishts: number; amount: number } | null
}

export function herUnits(t: { emi: number; months: number }, p: Profile): Units {
  const hard = p.bad !== null && p.bad > 0
  const plan = hard ? p.bad : p.good !== null && p.good > 0 ? p.good : null
  const perDay = plan !== null ? plan / 30 : null
  const kishts = Math.min(HARVEST_GAP, t.months)
  return {
    planOn: plan === null ? null : hard ? "hard" : "usual",
    perDay,
    kishtDays: perDay ? Math.ceil(t.emi / perDay) : null,
    perWeek: Math.ceil(t.emi / 4 / 5) * 5,
    perHarvest: p.rhythm === "seasonal" ? { kishts, amount: t.emi * kishts } : null,
  }
}

/**
  The sum behind her units, for the card, so she (and anyone helping her) can see how it was worked
  out: the month it is from (a hard month if she gave one), what that month leaves a day after her
  work's costs, and the instalment as days of it. A picture of the instalment's size, never a verdict
  on whether she can pay it. null when she gave no amount: no conversion is ever made up.
*/
export type UnitMath =
  | { kind: "days"; on: "hard" | "usual"; base: number; perDay: number; emi: number; days: number; perWeek: number | null }
  | { kind: "harvest"; emi: number; kishts: number; amount: number }

export function unitMath(t: { emi: number; months: number }, p: Profile): UnitMath | null {
  const u = herUnits(t, p)
  if (u.perHarvest) return { kind: "harvest", emi: t.emi, kishts: u.perHarvest.kishts, amount: u.perHarvest.amount }
  if (u.planOn === null || u.perDay === null || u.kishtDays === null) return null
  return { kind: "days", on: u.planOn, base: Math.round(u.perDay * 30), perDay: Math.round(u.perDay), emi: t.emi, days: u.kishtDays, perWeek: p.rhythm === "weekly" ? u.perWeek : null }
}


/** Who she is, for finding her profile again: name and place, as the officer typed them. */
export const borrowerKey = (b: { name: string; place: string }) => `${words(b.name).join(" ")}|${words(b.place).join(" ")}`
