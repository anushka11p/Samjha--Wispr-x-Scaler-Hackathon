/*
  Checks that catch "yes, I understood" when she didn't. Pure functions, no model, tested in
  checks.test.ts.

  - affordability: the instalment in her household's own money (per day, what is left each month),
    and the RBI microfinance rule that all loan repayments stay within half of monthly household
    income (Master Direction on microfinance loans, 2022). Samjha never refuses a loan; it flags.
  - aprGap: the APR printed on the paper against the APR its own numbers give.
  - trap: one statement that is wrong on purpose. Agreeing with it shows she may be saying yes to
    everything; it is corrected kindly and recorded, never counted as a wrong fact.
  - ownWords: her own explanation of one idea, credited by fixed keyword lists per language plus the
    amount itself. A negated answer ("no fine") with no amount is never credited.
*/
import type { FactId, Terms } from "./kfs"
import { normText, pickFromAlternatives, type Lang } from "./numbers"
import { shuffle } from "./utils"

/** Over this share of monthly household income, all loan repayments together are flagged (RBI microfinance rule). */
export const RBI_SHARE = 0.5
/** From this share the instalment is "tight": she hears what is left, and the officer sees it. */
export const TIGHT_SHARE = 0.4

export type AffordLevel = "ok" | "tight" | "over" | "unknown"
export type Affordability = {
  /** the instalment as a day's money, rounded to ₹5 */
  perDay: number
  /** what stays each month after this instalment and her other ones, or null if income wasn't given */
  left: number | null
  /** all instalments as a share of household income, or null */
  share: number | null
  level: AffordLevel
}

const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5)

export function affordability(emi: number, income: number | null, otherEmi: number | null): Affordability {
  const perDay = round5(emi / 30)
  if (income === null || !(income > 0)) return { perDay, left: null, share: null, level: "unknown" }
  const all = emi + Math.max(0, otherEmi ?? 0)
  const share = all / income
  const level: AffordLevel = share > RBI_SHARE ? "over" : share >= TIGHT_SHARE ? "tight" : "ok"
  return { perDay, left: Math.round(income - all), share: Math.round(share * 100) / 100, level }
}

/** The printed APR and the one the loan's own numbers give, when they differ by a point or more. */
export function aprGap(printed: number | undefined, computed: number): { printed: number; computed: number } | null {
  if (!printed || !(printed > 0) || !(computed > 0)) return null
  return Math.abs(printed - computed) >= 1 ? { printed, computed } : null
}

/** The facts a wrong statement can be made about, for this loan. */
export function trapFacts(t: Terms): FactId[] {
  const out: FactId[] = ["lateFee", "monthly"]
  if (t.processingFee > 0) out.push("inHand")
  return out
}

export const pickTrap = (t: Terms, rnd: () => number = Math.random): FactId => shuffle(trapFacts(t), rnd)[0]

/** The idea she explains in her own words: why less reaches her hand when there is a fee, else what a late payment costs. */
export const ownFact = (t: Terms): FactId => (t.processingFee > 0 ? "inHand" : "lateFee")

/** Words that carry the idea, per language: a fee being cut (inHand), or something extra to pay (lateFee). */
const IDEA: Record<"inHand" | "lateFee", Record<Lang, string[]>> = {
  inHand: {
    hi: ["फीस", "फ़ीस", "फी", "कट", "काट", "प्रोसेसिंग", "शुल्क", "चार्ज", "खर्च"],
    en: ["fee", "fees", "cut", "deduct", "processing", "charge", "kept"],
    mr: ["फी", "फीस", "कापली", "कापतात", "कापून", "शुल्क", "प्रोसेसिंग", "खर्च"],
    ta: ["கட்டணம்", "பிடித்தம்", "பிடிச்சு", "ப்ராசஸிங்", "ஃபீஸ்", "கழிச்சு", "செலவு"],
    kn: ["ಶುಲ್ಕ", "ಫೀ", "ಫೀಸ್", "ಕಡಿತ", "ಕಟ್", "ಪ್ರೊಸೆಸಿಂಗ್", "ಖರ್ಚು"],
    bn: ["ফি", "কেটে", "কাটা", "প্রসেসিং", "খরচ", "চার্জ"],
    te: ["ఫీజు", "కోత", "కట్", "ప్రాసెసింగ్", "ఖర్చు", "ఛార్జి"],
    gu: ["ફી", "કપાત", "કાપ", "કાપી", "પ્રોસેસિંગ", "ખર્ચ", "ચાર્જ"],
    pa: ["ਫੀਸ", "ਕੱਟ", "ਕੱਟਦੇ", "ਪ੍ਰੋਸੈਸਿੰਗ", "ਖਰਚਾ", "ਚਾਰਜ"],
    ml: ["ഫീസ്", "പിടിക്കും", "പിടിച്ച", "കുറയ്ക്കും", "പ്രോസസ്സിംഗ്", "ചെലവ്"],
    or: ["ଫି", "କଟା", "କାଟି", "ପ୍ରୋସେସିଂ", "ଖର୍ଚ୍ଚ", "ଚାର୍ଜ"],
  },
  lateFee: {
    hi: ["जुर्माना", "जुरमाना", "पेनल्टी", "फाइन", "ज़्यादा", "ज्यादा", "अतिरिक्त", "चार्ज", "एक्स्ट्रा", "extra"],
    en: ["fine", "penalty", "charge", "extra", "fee", "more"],
    mr: ["दंड", "जास्त", "शुल्क", "चार्ज", "पेनल्टी", "जादा"],
    ta: ["அபராதம்", "கூடுதல்", "அதிகம்", "கட்டணம்", "பெனால்டி"],
    kn: ["ದಂಡ", "ಹೆಚ್ಚು", "ಶುಲ್ಕ", "ಹೆಚ್ಚುವರಿ", "ಪೆನಾಲ್ಟಿ"],
    bn: ["জরিমানা", "বেশি", "অতিরিক্ত", "চার্জ", "পেনাল্টি"],
    te: ["జరిమానా", "ఎక్కువ", "అదనపు", "ఛార్జి", "పెనాల్టీ"],
    gu: ["દંડ", "વધારે", "વધુ", "ચાર્જ", "પેનલ્ટી"],
    pa: ["ਜੁਰਮਾਨਾ", "ਵੱਧ", "ਵਾਧੂ", "ਚਾਰਜ", "ਪੈਨਲਟੀ"],
    ml: ["പിഴ", "കൂടുതൽ", "അധിക", "ചാർജ്", "പെനാൽറ്റി"],
    or: ["ଜରିମାନା", "ଅଧିକ", "ଅତିରିକ୍ତ", "ଚାର୍ଜ", "ପେନାଲ୍ଟି"],
  },
}

/** "No fine", "nothing extra": the idea's word is there but denied. */
const DENY = [
  "नहीं", "नही", "कुछ नहीं", "नाही", "no", "not", "nothing", "none", "never", "இல்லை", "இல்ல", "கிடையாது", "ಇಲ್ಲ", "না", "নেই", "లేదు", "ఉండదు",
  "નથી", "નહીં", "ਨਹੀਂ", "ഇല്ല", "ନାହିଁ", "ନାହି",
]

const contains = (text: string, parts: string[]) => {
  const t = normText(text)
  return parts.some((p) => t.includes(normText(p)))
}

export type OwnResult = { credited: boolean; by: "amount" | "words" | null }

/**
  Did her own words carry the idea? The right amount always counts. Otherwise an idea word counts,
  unless the answer also denies it ("koi jurmana nahi").
*/
export function ownWords(fact: FactId, lang: Lang, alts: string[], t: Terms): OwnResult {
  if (fact !== "inHand" && fact !== "lateFee") return { credited: false, by: null }
  const amount = fact === "inHand" ? t.processingFee : t.lateFee
  for (const a of alts) {
    const hit = pickFromAlternatives([a], lang, [])
    if (hit && Math.abs(hit.value - amount) < 0.5) return { credited: true, by: "amount" }
  }
  const words = [...IDEA[fact][lang], ...IDEA[fact].en]
  for (const a of alts) {
    if (contains(a, words) && !contains(a, DENY)) return { credited: true, by: "words" }
  }
  return { credited: false, by: null }
}

/** The household-income choices shown as pictures, and the other-instalment ones. */
export const INCOME_CHOICES = [5000, 8000, 10000, 15000, 20000, 30000]
export const OTHER_EMI_CHOICES = [0, 1000, 2000, 3000, 5000]

/** What the lender's server receives: shares and levels only, never her income itself. */
export type ChecksPayload = {
  afford: { level: AffordLevel; share: number | null; otherLoans: boolean | null }
  trap: { fact: FactId; agreed: boolean } | null
  recheck: Array<{ fact: FactId; reason: "meaning" | "quick"; same: boolean }>
  own: Array<{ fact: FactId; credited: boolean }>
  notSure: number
  aprGap: { printed: number; computed: number } | null
  officerAway: boolean
}
