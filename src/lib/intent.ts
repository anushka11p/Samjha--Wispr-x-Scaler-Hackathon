/*
  Small, fixed word lists for the few things she might say that aren't numbers:
  yes / no, "again", "next", "I didn't understand", and "speak Marathi", in all eleven languages.
*/
import { normText, type Lang } from "./numbers"

const words = (s: string) =>
  normText(s)
    .split(/[\s.,;:!?।॥()"“”'‘’\-–—/]+/)
    .filter(Boolean)

const has = (text: string, phrases: string[]) => {
  const t = " " + words(text).join(" ") + " "
  // the phrase is split into words the same way, so "don't" matches "don't"
  return phrases.some((p) => t.includes(" " + words(p).join(" ") + " "))
}
const hasPart = (text: string, parts: string[]) => {
  const t = normText(text)
  return parts.some((p) => t.includes(normText(p)))
}

const NO = [
  "नहीं", "नही", "नहि", "मत", "नाही", "नको", "नाय", "no", "nope", "not", "nahi", "nahin", "nai", "naa",
  "लागणार नाही", "இல்லை", "இல்ல", "இல்லீங்க", "வேண்டாம்", "கிடையாது",
  "ಇಲ್ಲ", "ಇಲ್ಲಾ", "ಬೇಡ", "ಇರಲ್ಲ", "ಇರೋದಿಲ್ಲ",
  "না", "নাহ", "নেই", "লাগবে না", "లేదు", "లేదండి", "వద్దు", "ఉండదు", "ના", "નથી", "નહીં", "નહિ", "ਨਹੀਂ", "ਨਹੀ", "ਨਾ", "ഇല്ല", "ഇല്ലാ", "വേണ്ട", "ନା", "ନାହିଁ", "ନାଇଁ", "ଲାଗିବ ନାହିଁ",
]
const YES = [
  "हाँ", "हां", "हा", "जी", "बिल्कुल", "बिलकुल", "लगेगा", "लगेगी", "लगेंगे", "होगा", "हो", "होय", "लागेल", "लागेल",
  "yes", "yeah", "yep", "haan", "han", "ha", "ji", "haa", "ஆம்", "ஆமா", "ஆமாம்", "ஆமாங்க", "உண்டு", "இருக்கு",
  "ಹೌದು", "ಹೌದ", "ಹೂಂ", "ಹಾಂ", "ಇದೆ", "ಇರುತ್ತೆ", "ಇರುತ್ತದೆ",
  "হ্যাঁ", "হাঁ", "হ্যা", "লাগবে", "আছে", "అవును", "అవునండి", "ఉంది", "ఉంటుంది", "హా", "હા", "હાં", "લાગશે", "છે", "ਹਾਂ", "ਹਾਂਜੀ", "ਜੀ", "ਲੱਗੇਗਾ", "അതെ", "ഉണ്ട്", "ശരിയാണ്", "ହଁ", "ହଁ", "ଲାଗିବ", "ଅଛି",
]

/*
  "Paisa de doon?": should I pay my instalment now? Sarathi answers it from her own numbers
  (sarathi.ts), in the five languages that have it. Whole words only: "can't pay" in Kannada
  (ಕಟ್ಟಲಾಗುವುದಿಲ್ಲ) holds the letters of "shall I pay?" (ಕಟ್ಟಲಾ).
*/
const SHOULD_PAY = [
  "दे दूँ", "दे दूं", "दे दू", "भर दूँ", "भर दूं", "दूँ क्या", "दूं क्या", "पैसा दूँ", "पैसा दूं", "पैसे दूँ", "पैसे दूं",
  "किश्त दूँ", "किश्त दूं", "किस्त दूँ", "किस्त दूं", "किश्त चुका दूँ", "किश्त चुका दूं",
  "de doon", "de du", "de dun", "bhar doon", "bhar du", "paisa doon", "paise doon", "kisht doon",
  "भरू का", "देऊ का", "भरून टाकू का",
  "கட்டலாமா", "கட்டட்டுமா", "கொடுக்கலாமா", "குடுக்கலாமா", "கட்டிடலாமா",
  "ಕಟ್ಟಲಾ", "ಕಟ್ಟಬಹುದಾ", "ಕಟ್ಟಬೇಕಾ", "ಕಟ್ಟಲೇ", "ಕೊಡಲಾ", "ಕೊಡಬಹುದಾ",
  "should i pay", "can i pay", "shall i pay", "should i give", "pay now",
]
export const asksToPay = (text: string) => has(text, SHOULD_PAY)

/** "पैसा नहीं है": on the reminder call, the money isn't there. Whole phrases, in five languages. */
const NO_MONEY = [
  "पैसा नहीं है", "पैसे नहीं हैं", "पैसे नहीं है", "पैसा नहीं", "पैसे नहीं", "नहीं है पैसा", "इंतज़ाम नहीं", "इंतजाम नहीं",
  "paisa nahi", "paise nahi", "paisa nahi hai", "paise nahi hai", "paisa nahin", "paise nahin",
  "पैसे नाहीत", "पैसे नाही", "पैसा नाही",
  "பணம் இல்லை", "பணம் இல்ல", "காசு இல்லை", "காசு இல்ல",
  "ಹಣ ಇಲ್ಲ", "ಹಣವಿಲ್ಲ", "ದುಡ್ಡು ಇಲ್ಲ", "ದುಡ್ಡಿಲ್ಲ",
  "no money", "don't have the money", "dont have the money", "do not have the money", "not enough money", "can't pay", "cannot pay",
]
export const saysNoMoney = (text: string) => has(text, NO_MONEY)

/** "फ़ोन मत करना": on a reminder call, she wants no more of them. Whole phrases, five languages. */
const STOP_CALLING = [
  "फ़ोन मत", "फोन मत", "कॉल मत", "फ़ोन न करें", "फोन न करें", "कॉल न करें", "phone mat", "call mat",
  "फोन करू नका", "कॉल करू नका", "फोन नको",
  "போன் பண்ணாதீங்க", "போன் பண்ணாதே", "கால் பண்ணாதீங்க", "அழைக்க வேண்டாம்",
  "ಫೋನ್ ಮಾಡಬೇಡಿ", "ಫೋನ್ ಮಾಡಬೇಡ", "ಕರೆ ಮಾಡಬೇಡಿ",
  "stop calling", "don't call", "dont call", "do not call", "no more calls",
]
export const saysStopCalling = (text: string) => has(text, STOP_CALLING)

/** "I don't know" is not a "no": it means explain again. */
const DONT_KNOW = [
  "पता नहीं", "मालूम नहीं", "माहीत नाही", "ठाऊक नाही", "don't know", "dont know", "not sure", "தெரியாது", "தெரியலை", "ಗೊತ್ತಿಲ್ಲ", "ಗೊತ್ತಿಲ್ಲಾ",
  "জানি না", "জানিনা", "తెలియదు", "తెలీదు", "ખબર નથી", "ખબર નહીં", "ਪਤਾ ਨਹੀਂ", "അറിയില്ല", "ଜାଣିନାହିଁ", "ଜାଣେ ନାହିଁ", "ଜାଣିନି",
]
export const saysDontKnow = (text: string) => hasPart(text, DONT_KNOW)

/** true = yes, false = no, null = not sure (we ask again; it never counts against her). */
export function yesNo(text: string): boolean | null {
  const w = words(text)
  if (!w.length || saysDontKnow(text)) return null
  if (has(text, NO) || hasPart(text, ["இல்ல", "ಇಲ್ಲ", "ಬೇಡ", "ഇല്ല", "ില്ല", "ନାହିଁ", "లేదు"])) return false
  if (w[0] === "ना" && w.length <= 2) return false
  if (has(text, YES) || hasPart(text, ["ஆமா", "ಹೌದು", "హ్యాఁ", "అవును", "ഉണ്ട്"])) return true
  return null
}

export type Command = "repeat" | "next" | "notUnderstood" | "switchLang" | "example"

/** "Give me an example" */
const EXAMPLE = [
  "उदाहरण", "मिसाल", "example", "udaharan", "udaharan do", "உதாரணம்", "எடுத்துக்காட்டு", "ಉದಾಹರಣೆ",
  "উদাহরণ", "ఉదాహరణ", "ઉદાહરણ", "ਉਦਾਹਰਣ", "ਮਿਸਾਲ", "ഉദാഹരണം", "ଉଦାହରଣ",
]

const NOT_UNDERSTOOD = [
  "समझ नहीं", "नहीं समझ", "समझ में नहीं", "समझा नहीं", "समझी नहीं", "समजलं नाही", "समजले नाही", "कळलं नाही", "कळले नाही",
  "samajh nahi", "samajh nahin", "didn't understand", "didnt understand", "don't understand", "dont understand", "not clear",
  "புரியவில்லை", "புரியல", "விளங்கவில்லை",
  "ಅರ್ಥ ಆಗಲಿಲ್ಲ", "ಅರ್ಥವಾಗಲಿಲ್ಲ", "ಅರ್ಥ ಆಗಿಲ್ಲ", "ಅರ್ಥ ಆಗ್ಲಿಲ್ಲ", "ಗೊತ್ತಾಗಲಿಲ್ಲ",
  "বুঝিনি", "বুঝলাম না", "বুঝতে পারিনি", "అర్థం కాలేదు", "అర్థం కాలే", "అర్థం అవ్వలేదు", "સમજાયું નહીં", "સમજ ન પડી", "ਸਮਝ ਨਹੀਂ", "ਸਮਝ ਨਹੀਂ ਆਇਆ", "മനസ്സിലായില്ല", "ବୁଝିପାରିଲି ନାହିଁ", "ବୁଝିଲି ନାହିଁ", "ବୁଝିନି",
]
const REPEAT = [
  "फिर से", "फिरसे", "दोबारा", "दुबारा", "एक बार और", "पुन्हा", "परत सांगा", "phir se", "phirse", "dobara", "again", "repeat",
  "once more", "மறுபடியும்", "மீண்டும்", "திரும்ப", "ಮತ್ತೊಮ್ಮೆ", "ಇನ್ನೊಮ್ಮೆ", "ಮತ್ತೆ ಹೇಳಿ",
  "আবার", "আরেকবার", "మళ్ళీ", "మళ్లీ", "మరోసారి", "ఇంకోసారి", "ફરીથી", "ફરી", "ਫਿਰ ਤੋਂ", "ਦੁਬਾਰਾ", "വീണ്ടും", "ഒന്നുകൂടി", "ପୁଣି", "ପୁଣି ଥରେ", "ଆଉ ଥରେ",
]
const NEXT = [
  "आगे", "अगला", "समझ गई", "समझ गया", "समझ आ गया", "ठीक है", "पुढे", "पुढं", "समजलं", "aage", "next", "got it", "okay", "ok",
  "அடுத்து", "அடுத்தது", "புரிந்தது", "சரி", "ಮುಂದೆ", "ಮುಂದಿನದು", "ಅರ್ಥ ಆಯ್ತು", "ಅರ್ಥವಾಯಿತು", "ಸರಿ", "ಆಯ್ತು",
  "পরের", "পরেরটা", "বুঝেছি", "ঠিক আছে", "తర్వాత", "తరువాత", "అర్థమైంది", "సరే", "આગળ", "સમજાઈ ગયું", "બરાબર", "ਅੱਗੇ", "ਸਮਝ ਗਈ", "ਠੀਕ ਹੈ", "അടുത്തത്", "മനസ്സിലായി", "ശരി", "ପରବର୍ତ୍ତୀ", "ଆଗକୁ", "ବୁଝିଗଲି", "ଠିକ ଅଛି",
]
const LANGS: Array<[Lang, string[]]> = [
  ["mr", ["मराठी", "marathi", "ಮರಾಠಿ"]],
  ["kn", ["कन्नड", "kannada", "ಕನ್ನಡ", "கன்னடம்"]],
  ["ta", ["तमिल", "तमिळ", "tamil", "தமிழ்", "தமிழில்", "ತಮಿಳು"]],
  ["bn", ["बंगाली", "bengali", "bangla", "বাংলা", "বাংলায়"]],
  ["te", ["तेलुगु", "telugu", "తెలుగు", "தெலுங்கு", "ತೆಲುಗು"]],
  ["gu", ["गुजराती", "gujarati", "ગુજરાતી"]],
  ["pa", ["पंजाबी", "punjabi", "ਪੰਜਾਬੀ"]],
  ["ml", ["मलयालम", "malayalam", "മലയാളം", "மலையாளம்"]],
  ["or", ["ओड़िया", "उड़िया", "odia", "oriya", "ଓଡ଼ିଆ"]],
  ["hi", ["हिंदी", "हिन्दी", "hindi", "இந்தி", "ಹಿಂದಿ", "হিন্দি", "హిందీ", "હિન્દી", "ਹਿੰਦੀ", "ഹിന്ദി", "ହିନ୍ଦୀ"]],
  ["en", ["english", "इंग्लिश", "अंग्रेज़ी", "अंग्रेजी", "इंग्रजी", "ஆங்கிலம்", "ஆங்கிலத்தில்", "ಇಂಗ್ಲಿಷ್"]],
]

export function command(text: string): { cmd: Command; lang?: Lang } | null {
  const w = words(text)
  if (!w.length) return null
  if (w.length <= 6) {
    for (const [lang, names] of LANGS) if (hasPart(text, names)) return { cmd: "switchLang", lang }
  }
  if (hasPart(text, EXAMPLE)) return { cmd: "example" }
  if (hasPart(text, NOT_UNDERSTOOD) || saysDontKnow(text)) return { cmd: "notUnderstood" }
  if (has(text, REPEAT) || hasPart(text, ["फिर से", "மறுபடி"])) return { cmd: "repeat" }
  if (has(text, NEXT)) return { cmd: "next" }
  return null
}

/*
  Is she asking something, rather than answering? Question words only (never "agar"/"if":
  an answer can start with it). A question goes to Sakhi's agent, which answers from her loan,
  and the check carries on where it was: a question is never graded as an answer.
*/
const QUESTION_WORDS = [
  // Hindi, Hinglish
  "क्या", "कितना", "कितनी", "कितने", "कैसे", "क्यों", "कब", "कौन", "किसको", "kya", "kitna", "kitni", "kitne", "kaise", "kyun", "kyon", "kab",
  // Marathi
  "काय", "किती", "कसे", "कसा", "का?", "केव्हा",
  // Tamil, Kannada, Telugu, Malayalam
  "என்ன", "எவ்வளவு", "எப்படி", "ஏன்", "எப்போது", "ಏನು", "ಎಷ್ಟು", "ಹೇಗೆ", "ಏಕೆ", "ఏమిటి", "ఎంత", "ఎలా", "ఎందుకు", "എന്ത്", "എത്ര", "എങ്ങനെ", "എന്തുകൊണ്ട്",
  // Bengali, Gujarati, Punjabi, Odia
  "কী", "কত", "কেন", "কিভাবে", "શું", "કેટલા", "કેમ", "કેવી", "ਕੀ", "ਕਿੰਨਾ", "ਕਿਉਂ", "କଣ", "କେତେ", "କାହିଁକି",
  // English
  "what", "how", "why", "when", "can i", "should i", "will i", "do i", "is it", "what if",
]
export function isQuestion(text: string): boolean {
  const t = " " + text.toLowerCase().replace(/[.,!।]/g, " ") + " "
  if (text.includes("?")) return true
  return QUESTION_WORDS.some((w) => (/^[a-z ]+$/.test(w) ? t.includes(" " + w + " ") : t.includes(w)))
}
