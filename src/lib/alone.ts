/*
  "क्या आप अकेली हैं?" Shared-phone privacy: right after consent, before Samjha says any of her
  loan's amounts out loud, it asks whether she is on her own. If someone is with her, every rupee
  amount is said as "the amount on the screen" (quietAmounts) and she answers by tapping, so
  neither Samjha nor she says her money out loud. The screen still shows the amounts.

  Asked in the five languages that have these lines. The other six go on as before, for now.
  Marathi, Tamil and Kannada are machine-drafted: they need a native speaker's review.
*/
import type { Lang } from "./numbers"

export type AloneLang = "hi" | "mr" | "ta" | "kn" | "en"

type AloneLines = {
  /** the question, short, on the screen */
  title: string
  /** the question, then "yes or no" */
  ask: string
  /** someone is with her: what changes */
  no: string
  /** what an amount becomes when it is said out loud */
  quiet: string
  /** the two tiles */
  yesTile: string
  noTile: string
  /** the kiosk, while the officer is on the way to explain a fact in person */
  wait: string
}

export const ALONE_LINES: Record<AloneLang, AloneLines> = {
  hi: {
    title: "क्या आप अकेली हैं?",
    ask: "एक बात पूछूँ: क्या आप अभी अकेली हैं? मैं आपके लोन की रकम ज़ोर से बोलूँगी। हाँ या ना कहिए।",
    no: "ठीक है, मैं रकम ज़ोर से नहीं बोलूँगी। रकम स्क्रीन पर देखिए, और जवाब छूकर दीजिए।",
    quiet: "स्क्रीन पर लिखी रकम",
    yesTile: "हाँ, अकेली हूँ",
    noTile: "नहीं, कोई साथ है",
    wait: "अफ़सर आपके पास आ रहे हैं। वे यह बात आपको समझाएँगे।",
  },
  mr: {
    title: "तुम्ही एकट्या आहात का?",
    ask: "एक विचारू: तुम्ही आत्ता एकट्या आहात का? मी तुमच्या कर्जाच्या रकमा मोठ्याने सांगणार आहे. हो किंवा नाही म्हणा.",
    no: "ठीक आहे, मी रकमा मोठ्याने सांगणार नाही. रकमा स्क्रीनवर पाहा, आणि उत्तर स्पर्श करून द्या.",
    quiet: "स्क्रीनवरची रक्कम",
    yesTile: "हो, एकटी आहे",
    noTile: "नाही, कोणी सोबत आहे",
    wait: "अधिकारी तुमच्याकडे येत आहेत. ते ही गोष्ट तुम्हाला समजावून सांगतील.",
  },
  ta: {
    title: "தனியா இருக்கீங்களா?",
    ask: "ஒண்ணு கேக்கட்டுமா: இப்போ நீங்க தனியா இருக்கீங்களா? உங்க கடன் தொகையை நான் சத்தமா சொல்லப் போறேன். ஆமா இல்லை சொல்லுங்க.",
    no: "சரி, தொகையை சத்தமா சொல்ல மாட்டேன். திரையில பாருங்க, பதிலைத் தொட்டுச் சொல்லுங்க.",
    quiet: "திரையில இருக்கிற தொகை",
    yesTile: "ஆமா, தனியா இருக்கேன்",
    noTile: "இல்லை, கூட ஒருத்தர் இருக்காங்க",
    wait: "அதிகாரி உங்ககிட்ட வர்றாங்க. இதை அவங்க உங்களுக்கு விளக்குவாங்க.",
  },
  kn: {
    title: "ನೀವು ಒಬ್ಬರೇ ಇದ್ದೀರಾ?",
    ask: "ಒಂದು ಕೇಳಲಾ: ನೀವು ಈಗ ಒಬ್ಬರೇ ಇದ್ದೀರಾ? ನಿಮ್ಮ ಸಾಲದ ಮೊತ್ತವನ್ನು ನಾನು ಜೋರಾಗಿ ಹೇಳುತ್ತೇನೆ. ಹೌದು ಅಥವಾ ಇಲ್ಲ ಎನ್ನಿ.",
    no: "ಸರಿ, ಮೊತ್ತವನ್ನು ಜೋರಾಗಿ ಹೇಳುವುದಿಲ್ಲ. ಪರದೆಯ ಮೇಲೆ ನೋಡಿ, ಉತ್ತರವನ್ನು ಮುಟ್ಟಿ ಕೊಡಿ.",
    quiet: "ಪರದೆಯ ಮೇಲಿನ ಮೊತ್ತ",
    yesTile: "ಹೌದು, ಒಬ್ಬಳೇ ಇದ್ದೇನೆ",
    noTile: "ಇಲ್ಲ, ಯಾರೋ ಜೊತೆಗಿದ್ದಾರೆ",
    wait: "ಅಧಿಕಾರಿ ನಿಮ್ಮ ಬಳಿ ಬರುತ್ತಿದ್ದಾರೆ. ಅವರು ಇದನ್ನು ನಿಮಗೆ ವಿವರಿಸುತ್ತಾರೆ.",
  },
  en: {
    title: "Are you on your own?",
    ask: "One thing first: are you on your own right now? I will say your loan's amounts out loud. Say yes or no.",
    no: "All right, I won't say the amounts out loud. Read them on the screen, and tap your answers.",
    quiet: "the amount on the screen",
    yesTile: "Yes, I'm alone",
    noTile: "No, someone is with me",
    wait: "The officer is coming to you, to explain this in person.",
  },
}

export const NATIVE_REVIEW_ALONE: readonly AloneLang[] = ["mr", "ta", "kn"]

export const hasAlone = (l: Lang): l is AloneLang => l in ALONE_LINES

/**
  Every rupee amount in a line, said as "the amount on the screen": ₹2,860, ₹ 250, ₹1,508.50, and
  amounts written without the sign (29,400). Months, days and counts are left as they are.
*/
export function quietAmounts(text: string, lang: AloneLang): string {
  const q = ALONE_LINES[lang].quiet
  return text.replace(/₹\s?\d[\d,]*(\.\d+)?/g, q).replace(/\b\d{1,3}(,\d{2,3})+(\.\d+)?\b/g, q)
}
