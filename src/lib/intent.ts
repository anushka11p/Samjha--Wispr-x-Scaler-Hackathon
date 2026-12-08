/*
  Small, fixed word lists for the few things she might say that aren't numbers:
  yes / no, "again", "next", "I didn't understand", and "speak Marathi", in all five languages.
*/
import { normText, type Lang } from "./numbers"

const words = (s: string) =>
  normText(s)
    .split(/[\s.,;:!?।॥()"“”'‘’\-–—/]+/)
    .filter(Boolean)

const has = (text: string, phrases: string[]) => {
  const t = " " + words(text).join(" ") + " "
  return phrases.some((p) => t.includes(" " + normText(p) + " "))
}
const hasPart = (text: string, parts: string[]) => {
  const t = normText(text)
  return parts.some((p) => t.includes(normText(p)))
}

const NO = [
  "नहीं", "नही", "नहि", "मत", "नाही", "नको", "नाय", "no", "nope", "not", "nahi", "nahin", "nai", "naa",
  "लागणार नाही", "இல்லை", "இல்ல", "இல்லீங்க", "வேண்டாம்", "கிடையாது",
  "ಇಲ್ಲ", "ಇಲ್ಲಾ", "ಬೇಡ", "ಇರಲ್ಲ", "ಇರೋದಿಲ್ಲ",
]
const YES = [
  "हाँ", "हां", "हा", "जी", "बिल्कुल", "बिलकुल", "लगेगा", "लगेगी", "लगेंगे", "होगा", "हो", "होय", "लागेल", "लागेल",
  "yes", "yeah", "yep", "haan", "han", "ha", "ji", "haa", "ஆம்", "ஆமா", "ஆமாம்", "ஆமாங்க", "உண்டு", "இருக்கு",
  "ಹೌದು", "ಹೌದ", "ಹೂಂ", "ಹಾಂ", "ಇದೆ", "ಇರುತ್ತೆ", "ಇರುತ್ತದೆ",
]

/** "I don't know" is not a "no": it means explain again. */
const DONT_KNOW = ["पता नहीं", "मालूम नहीं", "माहीत नाही", "ठाऊक नाही", "don't know", "dont know", "not sure", "தெரியாது", "தெரியலை", "ಗೊತ್ತಿಲ್ಲ", "ಗೊತ್ತಿಲ್ಲಾ"]
export const saysDontKnow = (text: string) => hasPart(text, DONT_KNOW)

/** true = yes, false = no, null = not sure (we ask again; it never counts against her). */
export function yesNo(text: string): boolean | null {
  const w = words(text)
  if (!w.length || saysDontKnow(text)) return null
  if (has(text, NO) || hasPart(text, ["இல்ல", "ಇಲ್ಲ", "ಬೇಡ"])) return false
  if (w[0] === "ना" && w.length <= 2) return false
  if (has(text, YES) || hasPart(text, ["ஆமா", "ಹೌದು"])) return true
  return null
}

export type Command = "repeat" | "next" | "notUnderstood" | "switchLang"

const NOT_UNDERSTOOD = [
  "समझ नहीं", "नहीं समझ", "समझ में नहीं", "समझा नहीं", "समझी नहीं", "समजलं नाही", "समजले नाही", "कळलं नाही", "कळले नाही",
  "samajh nahi", "samajh nahin", "didn't understand", "didnt understand", "don't understand", "dont understand", "not clear",
  "புரியவில்லை", "புரியல", "விளங்கவில்லை",
  "ಅರ್ಥ ಆಗಲಿಲ್ಲ", "ಅರ್ಥವಾಗಲಿಲ್ಲ", "ಅರ್ಥ ಆಗಿಲ್ಲ", "ಅರ್ಥ ಆಗ್ಲಿಲ್ಲ", "ಗೊತ್ತಾಗಲಿಲ್ಲ",
]
const REPEAT = [
  "फिर से", "फिरसे", "दोबारा", "दुबारा", "एक बार और", "पुन्हा", "परत सांगा", "phir se", "phirse", "dobara", "again", "repeat",
  "once more", "மறுபடியும்", "மீண்டும்", "திரும்ப", "ಮತ್ತೊಮ್ಮೆ", "ಇನ್ನೊಮ್ಮೆ", "ಮತ್ತೆ ಹೇಳಿ",
]
const NEXT = [
  "आगे", "अगला", "समझ गई", "समझ गया", "समझ आ गया", "ठीक है", "पुढे", "पुढं", "समजलं", "aage", "next", "got it", "okay", "ok",
  "அடுத்து", "அடுத்தது", "புரிந்தது", "சரி", "ಮುಂದೆ", "ಮುಂದಿನದು", "ಅರ್ಥ ಆಯ್ತು", "ಅರ್ಥವಾಯಿತು", "ಸರಿ", "ಆಯ್ತು",
]
const LANGS: Array<[Lang, string[]]> = [
  ["mr", ["मराठी", "marathi", "ಮರಾಠಿ"]],
  ["kn", ["कन्नड", "kannada", "ಕನ್ನಡ", "கன்னடம்"]],
  ["ta", ["तमिल", "तमिळ", "tamil", "தமிழ்", "தமிழில்", "ತಮಿಳು"]],
  ["hi", ["हिंदी", "हिन्दी", "hindi", "இந்தி", "ಹಿಂದಿ"]],
  ["en", ["english", "इंग्लिश", "अंग्रेज़ी", "अंग्रेजी", "इंग्रजी", "ஆங்கிலம்", "ஆங்கிலத்தில்", "ಇಂಗ್ಲಿಷ್"]],
]

export function command(text: string): { cmd: Command; lang?: Lang } | null {
  const w = words(text)
  if (!w.length) return null
  if (w.length <= 6) {
    for (const [lang, names] of LANGS) if (hasPart(text, names)) return { cmd: "switchLang", lang }
  }
  if (hasPart(text, NOT_UNDERSTOOD) || saysDontKnow(text)) return { cmd: "notUnderstood" }
  if (has(text, REPEAT) || hasPart(text, ["फिर से", "மறுபடி"])) return { cmd: "repeat" }
  if (has(text, NEXT)) return { cmd: "next" }
  return null
}
