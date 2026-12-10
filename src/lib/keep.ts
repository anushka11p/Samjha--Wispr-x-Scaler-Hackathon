/*
  DPDP: keeping a recording of her voice is a question of its own, asked after her yes to "may I
  listen?" and only when the officer has recording on. What is kept: the sound of her answers, on
  this device only, for the officer to play back; it is erased when the next session starts and is
  never sent to the server (machine.ts: clips, "revoke"). A no keeps nothing and changes nothing else.

  Five languages. In the other six, nothing is kept: no recording without this question in her own
  language. Marathi, Tamil and Kannada are machine-drafted and need a native speaker's review.
*/
import type { Lang } from "./numbers"

export type KeepLang = "hi" | "mr" | "ta" | "kn" | "en"
type KeepLines = { title: string; ask: string; yes: string; no: string; yesTile: string; noTile: string }

export const KEEP_LINES: Record<KeepLang, KeepLines> = {
  hi: {
    title: "आपकी आवाज़ रखूँ?",
    ask: "एक और बात: आपके जवाबों की आवाज़ यहीं रखी जा सकती है, ताकि अफ़सर उसे सुन सकें। अगला सेशन शुरू होते ही वह मिट जाएगी। ना कहें तो भी सब वैसे ही चलेगा। रखूँ? हाँ या ना कहिए।",
    yes: "ठीक है, आवाज़ यहीं रहेगी, सिर्फ़ अफ़सर के सुनने के लिए।",
    no: "ठीक है, आवाज़ नहीं रखी जाएगी। बाकी सब वैसे ही चलेगा।",
    yesTile: "हाँ, रखिए",
    noTile: "नहीं",
  },
  mr: {
    title: "तुमचा आवाज ठेवू का?",
    ask: "अजून एक गोष्ट: तुमच्या उत्तरांचा आवाज इथेच ठेवता येतो, म्हणजे अधिकारी तो ऐकू शकतील. पुढचे सत्र सुरू होताच तो पुसला जाईल. नाही म्हणालात तरी सगळे तसेच चालेल. ठेवू का? हो किंवा नाही म्हणा.",
    yes: "ठीक आहे, आवाज इथेच राहील, फक्त अधिकाऱ्यांना ऐकण्यासाठी.",
    no: "ठीक आहे, आवाज ठेवला जाणार नाही. बाकी सगळे तसेच चालेल.",
    yesTile: "हो, ठेवा",
    noTile: "नाही",
  },
  ta: {
    title: "உங்க குரலை வெச்சுக்கட்டுமா?",
    ask: "இன்னொரு விஷயம்: உங்க பதில்களோட குரலை இங்கேயே வெச்சுக்கலாம், அதிகாரி கேட்கறதுக்காக. அடுத்த அமர்வு ஆரம்பிச்சதும் அது அழிஞ்சிடும். 'இல்லை'ன்னு சொன்னாலும் எல்லாம் அப்படியே நடக்கும். வெச்சுக்கட்டுமா? ஆமா இல்லனா இல்லைன்னு சொல்லுங்க.",
    yes: "சரி, குரல் இங்கேயே இருக்கும், அதிகாரி கேட்கறதுக்கு மட்டும்.",
    no: "சரி, குரல் வெச்சுக்கப்படாது. மத்தது எல்லாம் அப்படியே நடக்கும்.",
    yesTile: "ஆமா, வெச்சுக்கோங்க",
    noTile: "இல்லை",
  },
  kn: {
    title: "ನಿಮ್ಮ ಧ್ವನಿಯನ್ನು ಇಡಲಾ?",
    ask: "ಇನ್ನೊಂದು ವಿಷಯ: ನಿಮ್ಮ ಉತ್ತರಗಳ ಧ್ವನಿಯನ್ನು ಇಲ್ಲೇ ಇಡಬಹುದು, ಅಧಿಕಾರಿ ಕೇಳುವುದಕ್ಕಾಗಿ. ಮುಂದಿನ ಸೆಷನ್ ಶುರುವಾದ ತಕ್ಷಣ ಅದು ಅಳಿಸಿಹೋಗುತ್ತದೆ. 'ಇಲ್ಲ' ಅಂದರೂ ಎಲ್ಲವೂ ಹಾಗೆಯೇ ನಡೆಯುತ್ತದೆ. ಇಡಲಾ? ಹೌದು ಅಥವಾ ಇಲ್ಲ ಅನ್ನಿ.",
    yes: "ಸರಿ, ಧ್ವನಿ ಇಲ್ಲೇ ಇರುತ್ತದೆ, ಅಧಿಕಾರಿ ಕೇಳುವುದಕ್ಕೆ ಮಾತ್ರ.",
    no: "ಸರಿ, ಧ್ವನಿಯನ್ನು ಇಡುವುದಿಲ್ಲ. ಉಳಿದದ್ದೆಲ್ಲ ಹಾಗೆಯೇ ನಡೆಯುತ್ತದೆ.",
    yesTile: "ಹೌದು, ಇಡಿ",
    noTile: "ಇಲ್ಲ",
  },
  en: {
    title: "Keep a recording of your voice?",
    ask: "One more thing: the sound of your answers can be kept right here, so the officer can listen to them. It is erased when the next session starts. If you say no, everything goes on just the same. Shall I keep it? Say yes or no.",
    yes: "All right, it stays right here, only for the officer to listen to.",
    no: "All right, no recording is kept. Everything else goes on the same.",
    yesTile: "Yes, keep it",
    noTile: "No",
  },
}

export const NATIVE_REVIEW_KEEP: readonly KeepLang[] = ["mr", "ta", "kn"]
export const hasKeep = (l: Lang): l is KeepLang => l in KEEP_LINES
