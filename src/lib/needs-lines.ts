/*
  What she sees and hears about what Samjha remembers for her (needs.ts): the question after the
  seal, the three words for each fact, and her controls (hear it, change one, delete it all).
  Hindi and English drafted by us; Marathi, Tamil and Kannada machine-drafted: they need native review.
*/
import { PACKS } from "./i18n"
import { DEMO_LOAN, FACTS, terms, type FactId } from "./kfs"
import type { Need, Needs } from "./needs"
import type { Lang } from "./numbers"

export type NeedsLines = {
  /** after the seal: shall I remember what to explain again? */
  ask: string
  /** why, where it is kept, and that she can change or delete it */
  why: string
  yes: string
  no: string
  /** her answer was no */
  declined: string
  title: string
  word: Record<Need, string>
  tap: string
  hear: string
  forget: string
  forgot: string
  /** a shared screen keeps nothing: she opens the link on her own phone */
  phone: string
  offline: string
  /** her page, with nothing kept on this phone */
  nothing: string
  stop: string
}

export const NEEDS_LINES: Partial<Record<Lang, NeedsLines>> = {
  hi: {
    ask: "क्या मैं याद रखूँ कि क्या फिर से समझाना है?",
    why: "फिर याद दिलाने वाले कॉल में मैं वो बातें एक बार और समझाऊँगी। यह लोन देने वालों से अलग रखा जाता है, वे इसे नहीं देख सकते। आप इसे कभी भी बदल या मिटा सकती हैं।",
    yes: "हाँ, याद रखिए",
    no: "नहीं",
    declined: "ठीक है। मैं कुछ याद नहीं रखूँगी।",
    title: "मुझे क्या याद है",
    word: { shown: "आपने समझकर बताया", again: "फिर से समझाऊँगी", notYet: "अभी पूछा नहीं" },
    tap: "बदलने के लिए किसी पर दबाइए।",
    hear: "सुनिए",
    forget: "सब मिटाइए",
    forgot: "मिटा दिया। अब मुझे इसके बारे में कुछ याद नहीं।",
    phone: "अपने फ़ोन में रखने के लिए, इसे अपने फ़ोन पर खोलिए:",
    offline: "अभी नहीं हो पाया। फिर कोशिश कीजिए।",
    nothing: "इस फ़ोन पर कुछ नहीं रखा है।",
    stop: "।",
  },
  en: {
    ask: "Shall I remember what to explain again?",
    why: "Then your reminder call explains those parts once more. It's kept apart from the lender, who can't see it. You can change it or delete it any time.",
    yes: "Yes, remember",
    no: "No, thanks",
    declined: "All right. I won't remember anything.",
    title: "What I remember",
    word: { shown: "You showed it", again: "I'll explain again", notYet: "Not asked yet" },
    tap: "Tap one to change it.",
    hear: "Hear it",
    forget: "Delete it all",
    forgot: "Deleted. I remember nothing about this now.",
    phone: "To keep it on your own phone, open this there:",
    offline: "That didn't go through just now. Try again.",
    nothing: "Nothing is kept on this phone.",
    stop: ".",
  },
  mr: {
    ask: "काय पुन्हा समजावायचे ते मी लक्षात ठेवू का?",
    why: "मग आठवण करून देणाऱ्या कॉलमध्ये मी त्या गोष्टी पुन्हा एकदा समजावेन. हे कर्ज देणाऱ्यांपासून वेगळे ठेवले जाते, त्यांना ते दिसत नाही. तुम्ही ते कधीही बदलू किंवा पुसू शकता.",
    yes: "हो, लक्षात ठेवा",
    no: "नको",
    declined: "ठीक आहे. मी काहीही लक्षात ठेवणार नाही.",
    title: "माझ्या लक्षात काय आहे",
    word: { shown: "तुम्ही समजून सांगितले", again: "पुन्हा समजावेन", notYet: "अजून विचारले नाही" },
    tap: "बदलण्यासाठी कोणत्याही एकावर दाबा.",
    hear: "ऐका",
    forget: "सगळे पुसा",
    forgot: "पुसले. आता मला याबद्दल काही आठवत नाही.",
    phone: "तुमच्या फोनमध्ये ठेवण्यासाठी, हे तुमच्या फोनवर उघडा:",
    offline: "आत्ता झाले नाही. पुन्हा प्रयत्न करा.",
    nothing: "या फोनवर काहीही ठेवलेले नाही.",
    stop: ".",
  },
  ta: {
    ask: "எதை மறுபடி விளக்கணும்னு நான் நினைவு வெச்சுக்கட்டுமா?",
    why: "அப்புறம் நினைவூட்டும் அழைப்புல அதை இன்னொரு தடவை விளக்குவேன். இது கடன் கொடுத்தவங்ககிட்ட இருந்து தனியா வைக்கப்படும், அவங்களால பார்க்க முடியாது. நீங்க எப்ப வேணும்னாலும் மாத்தலாம், அழிக்கலாம்.",
    yes: "ஆமா, நினைவு வெச்சுக்கோங்க",
    no: "வேண்டாம்",
    declined: "சரி. நான் எதையும் நினைவு வெச்சுக்க மாட்டேன்.",
    title: "எனக்கு நினைவில் இருப்பது",
    word: { shown: "நீங்க புரிஞ்சு சொன்னீங்க", again: "மறுபடி விளக்குவேன்", notYet: "இன்னும் கேட்கலை" },
    tap: "மாத்த, ஏதாவது ஒன்றை அழுத்துங்க.",
    hear: "கேளுங்க",
    forget: "எல்லாம் அழிங்க",
    forgot: "அழிச்சாச்சு. இனி இதைப் பத்தி எனக்கு எதுவும் நினைவில் இல்லை.",
    phone: "உங்க போன்ல வெச்சுக்க, இதை உங்க போன்ல திறங்க:",
    offline: "இப்போ முடியலை. மறுபடி முயற்சி பண்ணுங்க.",
    nothing: "இந்த போன்ல எதுவும் வைக்கலை.",
    stop: ".",
  },
  kn: {
    ask: "ಯಾವುದನ್ನು ಮತ್ತೆ ವಿವರಿಸಬೇಕು ಅಂತ ನಾನು ನೆನಪಿಟ್ಟುಕೊಳ್ಳಲಾ?",
    why: "ಆಮೇಲೆ ನೆನಪಿಸುವ ಕರೆಯಲ್ಲಿ ಅವನ್ನು ಇನ್ನೊಮ್ಮೆ ವಿವರಿಸುತ್ತೇನೆ. ಇದನ್ನು ಸಾಲ ಕೊಟ್ಟವರಿಂದ ಬೇರೆಯಾಗಿ ಇಡಲಾಗುತ್ತದೆ, ಅವರಿಗೆ ಇದು ಕಾಣಿಸುವುದಿಲ್ಲ. ನೀವು ಇದನ್ನು ಯಾವಾಗ ಬೇಕಾದರೂ ಬದಲಿಸಬಹುದು ಅಥವಾ ಅಳಿಸಬಹುದು.",
    yes: "ಹೌದು, ನೆನಪಿಡಿ",
    no: "ಬೇಡ",
    declined: "ಸರಿ. ನಾನು ಏನನ್ನೂ ನೆನಪಿಟ್ಟುಕೊಳ್ಳುವುದಿಲ್ಲ.",
    title: "ನನಗೆ ನೆನಪಿರುವುದು",
    word: { shown: "ನೀವು ತಿಳಿದು ಹೇಳಿದಿರಿ", again: "ಮತ್ತೆ ವಿವರಿಸುತ್ತೇನೆ", notYet: "ಇನ್ನೂ ಕೇಳಿಲ್ಲ" },
    tap: "ಬದಲಿಸಲು, ಯಾವುದಾದರೂ ಒಂದನ್ನು ಒತ್ತಿ.",
    hear: "ಕೇಳಿ",
    forget: "ಎಲ್ಲಾ ಅಳಿಸಿ",
    forgot: "ಅಳಿಸಿದೆ. ಇನ್ನು ಇದರ ಬಗ್ಗೆ ನನಗೆ ಏನೂ ನೆನಪಿಲ್ಲ.",
    phone: "ನಿಮ್ಮ ಫೋನಿನಲ್ಲಿ ಇಡಲು, ಇದನ್ನು ನಿಮ್ಮ ಫೋನಿನಲ್ಲಿ ತೆರೆಯಿರಿ:",
    offline: "ಈಗ ಆಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
    nothing: "ಈ ಫೋನಿನಲ್ಲಿ ಏನೂ ಇಟ್ಟಿಲ್ಲ.",
    stop: ".",
  },
}

/** Machine-drafted: these need a native speaker's review before anyone hears them. */
export const NATIVE_REVIEW_NEEDS: readonly Lang[] = ["mr", "ta", "kn"]
export const hasNeeds = (lang: Lang) => !!NEEDS_LINES[lang]

/** The five cards' own titles, so a fact has the same name here as when it was explained. */
export const factTitles = (lang: Lang): Record<FactId, string> => {
  const fx = PACKS[lang].facts(terms(DEMO_LOAN))
  return Object.fromEntries(FACTS.map((f) => [f, fx[f].title])) as Record<FactId, string>
}

/** What "hear it" says: each fact's title and its word, in the cards' order. */
export function hearLine(lang: Lang, needs: Needs): string {
  const L = NEEDS_LINES[lang]!
  const titles = factTitles(lang)
  return FACTS.map((f) => `${titles[f]}: ${L.word[needs[f]]}${L.stop}`).join(" ")
}
