/*
  "Use it in her life": with situations, the money in hand is asked as a choice she would really
  face, not a sum. "Say you want to buy something for ₹30,000 with this loan: will the full
  ₹30,000 come to your hand, or a little less?" The right answer is a little less (the fee is cut
  first); a right answer is always told the exact amount. Asked only when the loan has a fee.

  The two options swap places on a retry, and an answer that says both (the end of the question
  said back) is asked again, never taken as hers. The picture tiles say it in words, with no
  amount to copy from.

  Hindi and English are ours; Marathi, Tamil and Kannada are machine-drafted and need a native
  speaker's review (NATIVE_REVIEW_LIFE).
*/
import type { Question } from "./questions"
import type { Terms } from "./kfs"
import type { Lang } from "./numbers"
import { rupees as r, shuffle } from "./utils"

export type LifeLang = "hi" | "mr" | "ta" | "kn" | "en"
export const LIFE_LANGS: LifeLang[] = ["hi", "mr", "ta", "kn", "en"]
export const NATIVE_REVIEW_LIFE: readonly LifeLang[] = ["mr", "ta", "kn"]
export const isLifeLang = (l: Lang): l is LifeLang => (LIFE_LANGS as string[]).includes(l)

type Lines = {
  /** variant 0: the full amount first; 1: a little less first */
  ask: (t: Terms, v: number) => string
  full: (t: Terms) => string
  less: string
  right: (t: Terms) => string
  saysLess: RegExp
  saysFull: RegExp
}

const LINES: Record<LifeLang, Lines> = {
  hi: {
    ask: (t, v) =>
      `मान लीजिए आपको इस लोन से ${r(t.amount)} का सामान लेना है। लोन मिलने पर हाथ में ${v === 0 ? `पूरे ${r(t.amount)} आएँगे, या थोड़े कम?` : `थोड़े कम आएँगे, या पूरे ${r(t.amount)}?`}`,
    full: (t) => `पूरे ${r(t.amount)}`,
    less: "थोड़े कम",
    right: (t) => `सही, थोड़े कम। ${r(t.processingFee)} फीस पहले कट जाएगी, तो हाथ में ${r(t.inHand)} आएँगे।`,
    // "कम" alone, never inside "कमाई"
    saysLess: /थोड़|(^|[\s,।])कम($|[\s,।?!.]|ती)|\bless\b|\bkam\b/i,
    saysFull: /पूर[ेाी]|\bfull\b|\bpoore\b|\bpura\b/i,
  },
  mr: {
    ask: (t, v) =>
      `समजा तुम्हाला या कर्जातून ${r(t.amount)} चं सामान घ्यायचं आहे. कर्ज मिळाल्यावर हातात ${v === 0 ? `पूर्ण ${r(t.amount)} येतील, की थोडे कमी?` : `थोडे कमी येतील, की पूर्ण ${r(t.amount)}?`}`,
    full: (t) => `पूर्ण ${r(t.amount)}`,
    less: "थोडे कमी",
    right: (t) => `बरोबर, थोडे कमी. ${r(t.processingFee)} फी आधीच कापली जाईल, म्हणून हातात ${r(t.inHand)} येतील.`,
    saysLess: /थोड|कमी|(^|[\s,])कम($|[\s,।?!.])/,
    saysFull: /पूर्ण|पुरे|पूरे/,
  },
  ta: {
    ask: (t, v) =>
      `இந்தக் கடன்ல ${r(t.amount)}க்கு ஒரு பொருள் வாங்கணும்னு வெச்சுக்குவோம். கடன் கிடைச்சதும் கையில ${v === 0 ? `முழுசா ${r(t.amount)} வருமா, இல்ல கொஞ்சம் குறைவா?` : `கொஞ்சம் குறைவா வருமா, இல்ல முழுசா ${r(t.amount)}?`}`,
    full: (t) => `முழுசா ${r(t.amount)}`,
    less: "கொஞ்சம் குறைவா",
    right: (t) => `சரி, கொஞ்சம் குறைவு. ${r(t.processingFee)} கட்டணம் முதல்லயே பிடிச்சுக்குவாங்க, அதனால கையில ${r(t.inHand)} வரும்.`,
    saysLess: /குறைவ|குறைய|கம்மி/,
    saysFull: /முழு/,
  },
  kn: {
    ask: (t, v) =>
      `ಈ ಸಾಲದಿಂದ ${r(t.amount)}ದ ಸಾಮಾನು ತಗೋಬೇಕು ಅಂತ ಇಟ್ಕೊಳ್ಳಿ. ಸಾಲ ಸಿಕ್ಕಾಗ ಕೈಗೆ ${v === 0 ? `ಪೂರ್ತಿ ${r(t.amount)} ಬರುತ್ತಾ, ಅಥವಾ ಸ್ವಲ್ಪ ಕಡಿಮೆ?` : `ಸ್ವಲ್ಪ ಕಡಿಮೆ ಬರುತ್ತಾ, ಅಥವಾ ಪೂರ್ತಿ ${r(t.amount)}?`}`,
    full: (t) => `ಪೂರ್ತಿ ${r(t.amount)}`,
    less: "ಸ್ವಲ್ಪ ಕಡಿಮೆ",
    right: (t) => `ಸರಿ, ಸ್ವಲ್ಪ ಕಡಿಮೆ. ${r(t.processingFee)} ಫೀಸ್ ಮೊದಲೇ ಕಟ್ ಆಗುತ್ತೆ, ಅದಕ್ಕೆ ಕೈಗೆ ${r(t.inHand)} ಬರುತ್ತೆ.`,
    saysLess: /ಕಡಿಮೆ|ಸ್ವಲ್ಪ/,
    saysFull: /ಪೂರ್ತಿ|ಪೂರ್ಣ/,
  },
  en: {
    ask: (t, v) =>
      `Say you want to buy something for ${r(t.amount)} with this loan. When the loan comes, will ${v === 0 ? `the full ${r(t.amount)} come to your hand, or a little less?` : `a little less come to your hand, or the full ${r(t.amount)}?`}`,
    full: (t) => `The full ${r(t.amount)}`,
    less: "A little less",
    right: (t) => `Right, a little less. The ${r(t.processingFee)} fee is cut first, so ${r(t.inHand)} comes to your hand.`,
    saysLess: /\bless\b|\blittle\b|\bkam\b/i,
    saysFull: /\bfull\b|\bwhole\b|\ball of it\b/i,
  },
}

/** The question: two choices, the full loan amount and what really comes to her hand. A retry swaps the order she hears them in. */
export function lifeQuestion(t: Terms, rnd: () => number, prev: Question | undefined, id: string): Question {
  const variant = prev ? (prev.variant + 1) % 2 : Math.floor(rnd() * 2)
  return { id, fact: "inHand", kind: "number", variant, expected: t.inHand, exclude: [], choices: shuffle([t.amount, t.inHand], rnd), life: true }
}

export const lifeAsk = (lang: LifeLang, t: Terms, v: number) => LINES[lang].ask(t, v)
export const lifeRight = (lang: LifeLang, t: Terms) => LINES[lang].right(t)

/** A tile's words: the full amount, or "a little less" (no amount to copy from). */
export const lifeTile = (lang: LifeLang, t: Terms, choice: number) => (choice === t.amount ? LINES[lang].full(t) : LINES[lang].less)

/** What she said: a little less, the full amount, both at once (asked again), or neither. */
export function lifeWord(lang: LifeLang, said: string): "less" | "full" | "both" | null {
  const L = LINES[lang]
  const less = L.saysLess.test(said)
  // the loan amount itself, said as a number, is the full amount
  const full = L.saysFull.test(said)
  if (less && full) return "both"
  return less ? "less" : full ? "full" : null
}
