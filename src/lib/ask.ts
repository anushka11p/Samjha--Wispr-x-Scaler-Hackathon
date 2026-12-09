/*
  "Ask Sakhi": after the five facts she can ask a question out loud. Five questions only, matched
  by fixed word lists, and answered ONLY from her own Key Facts Statement. No AI writes these
  answers, so Samjha can never invent a term or promise something the loan doesn't say.
*/
import type { Lang } from "./numbers"
import { normText } from "./numbers"
import type { Terms } from "./kfs"
import { rupees as r } from "./utils"
import { MORE_ANSWERS, MORE_EXTRA, MORE_WORDS } from "./ask-more"

export type Intent = "missPayment" | "repayEarly" | "totalCost" | "fee" | "complaint"
export const INTENTS: Intent[] = ["missPayment", "repayEarly", "totalCost", "fee", "complaint"]

// checked in this order: the most specific first
const WORDS: Array<[Intent, string[]]> = [
  ["complaint", ["शिकायत", "complain", "complaint", "grievance", "हेल्पलाइन", "helpline", "नंबर", "number", "तक्रार", "புகார்", "உதவி", "मदत", "मदद", "ದೂರು", "ಸಹಾಯ"]],
  ["missPayment", ["नहीं दे", "न दे पा", "नही दे", "छूट", "देर", "लेट", "late", "miss", "can't pay", "cannot pay", "unable to pay", "उशीर", "उशिरा", "भरू शकले नाही", "चुकला", "தாமத", "கட்ட முடியல", "கட்ட முடியாது", "கட்டலைன்னா", "ತಡವಾ", "ತಡ ಆದ", "ಕಂತು ತಪ್ಪ", "ಕಟ್ಟಲು ಆಗ", "ಕಟ್ಟೋಕೆ ಆಗ", "ಕಟ್ಟಲಿಲ್ಲ"]],
  ["repayEarly", ["जल्दी", "पहले चुका", "पूरा चुका", "पहले लौटा", "early", "close the loan", "repay early", "prepay", "foreclos", "लवकर", "आधी फेड", "முன்னாடியே", "முன்கூட்டியே", "சீக்கிரம்", "ಮೊದಲೇ ತೀರಿಸ", "ಬೇಗ ತೀರಿಸ", "ಮುಂಚೆ ತೀರಿಸ"]],
  ["fee", ["फीस", "फी ", "कट", "processing", "fee", "deduct", "फी", "कापली", "பிடிச்ச", "பிடிக்கும்", "கட்டணம் ஏன்", "ಶುಲ್ಕ ಯಾಕೆ", "ಕಡಿತ", "ಶುಲ್ಕ"]],
  ["totalCost", ["कुल", "ब्याज", "खर्च", "interest", "total", "cost", "apr", "व्याज", "एकूण", "खर्च", "வட்டி", "மொத்தம்", "செலவு", "ಬಡ್ಡಿ", "ಒಟ್ಟು", "ಖರ್ಚು"]],
]

for (const entry of WORDS) entry[1].push(...MORE_WORDS[entry[0]])

export function matchIntent(text: string): Intent | null {
  const t = " " + normText(text) + " "
  for (const [intent, words] of WORDS) if (words.some((w) => t.includes(normText(w)))) return intent
  return null
}

type Answers = Record<Intent, (t: Terms) => string> & { unknown: string }

const W = (t: Terms) => t.foreclosure.withinMonths
const P = (t: Terms) => t.foreclosure.pct

const ANSWERS: Record<Lang, Answers> = {
  hi: {
    missPayment: (t) => `अगर कोई किश्त देर से दी, तो हर देर वाली किश्त पर ${r(t.lateFee)} extra लगेंगे। मुश्किल आए तो किश्त की तारीख से पहले ही अधिकारी जी को बताइए।`,
    repayEarly: (t) => (P(t) > 0 ? `हाँ, आप जल्दी चुका सकती हैं। पहले ${W(t)} महीनों में चुकाया तो बचे हुए हर ${r(t.charge.per)} पर ${r(t.charge.amount)} charge लगेगा। उसके बाद कोई charge नहीं।` : "हाँ, आप जब चाहें पूरा लोन जल्दी चुका सकती हैं। इसके लिए कोई charge नहीं है।"),
    totalCost: (t) => `आप कुल ${r(t.total)} लौटाएँगी। हाथ में आए ${r(t.inHand)} से ${r(t.cost)} ज़्यादा। यही इस लोन का असली खर्च है।`,
    fee: (t) => (t.processingFee > 0 ? `${r(t.processingFee)} फीस लोन मिलते समय ही कट जाती है, इसलिए हाथ में ${r(t.inHand)} आते हैं। जो फीस आपके कागज़ में नहीं लिखी, वो कोई नहीं ले सकता।` : "इस लोन में कोई फीस नहीं कटती। जो फीस आपके कागज़ में नहीं लिखी, वो कोई नहीं ले सकता।"),
    complaint: (t) => `शिकायत के लिए ${t.lender} को ${t.grievance} पर फ़ोन कीजिए। यह नंबर आपकी कॉपी में भी लिखा है।`,
    unknown: "माफ़ कीजिए, यह मैं नहीं बता सकती। यह सवाल अधिकारी जी से पूछिए।",
  },
  mr: {
    missPayment: (t) => `एखादा हप्ता उशिरा भरला, तर प्रत्येक उशिराच्या हप्त्यासाठी ${r(t.lateFee)} जास्त द्यावे लागतील. अडचण आली तर हप्त्याच्या तारखेआधीच अधिकाऱ्यांना सांगा.`,
    repayEarly: (t) => (P(t) > 0 ? `हो, तुम्ही लवकर फेडू शकता. पहिल्या ${W(t)} महिन्यांत फेडले तर उरलेल्या प्रत्येक ${r(t.charge.per)} वर ${r(t.charge.amount)} शुल्क लागेल. त्यानंतर शुल्क नाही.` : "हो, तुम्ही हवे तेव्हा पूर्ण कर्ज लवकर फेडू शकता. त्यासाठी शुल्क नाही."),
    totalCost: (t) => `तुम्ही एकूण ${r(t.total)} परत कराल. हातात आलेल्या ${r(t.inHand)} पेक्षा ${r(t.cost)} जास्त. हाच या कर्जाचा खरा खर्च आहे.`,
    fee: (t) => (t.processingFee > 0 ? `${r(t.processingFee)} फी कर्ज मिळतानाच कापली जाते, म्हणून हातात ${r(t.inHand)} येतात. तुमच्या कागदात न लिहिलेली फी कोणीही घेऊ शकत नाही.` : "या कर्जात कोणतीही फी कापली जात नाही. तुमच्या कागदात न लिहिलेली फी कोणीही घेऊ शकत नाही."),
    complaint: (t) => `तक्रारीसाठी ${t.lender} ला ${t.grievance} वर फोन करा. हा नंबर तुमच्या प्रतीतही लिहिलेला आहे.`,
    unknown: "माफ करा, हे मी सांगू शकत नाही. हा प्रश्न अधिकाऱ्यांना विचारा.",
  },
  ta: {
    missPayment: (t) => `ஒரு தவணை தாமதமானா, ஒவ்வொரு தாமத தவணைக்கும் ${r(t.lateFee)} கூடுதலா கட்டணும். கஷ்டம் வந்தா தவணை தேதிக்கு முன்னாடியே அதிகாரிகிட்ட சொல்லுங்க.`,
    repayEarly: (t) => (P(t) > 0 ? `ஆமா, முன்னாடியே அடைக்கலாம். முதல் ${W(t)} மாசத்துக்குள்ள அடைச்சா மீதி தொகையில ஒவ்வொரு ${r(t.charge.per)}-க்கும் ${r(t.charge.amount)} கட்டணம். அதுக்கு அப்புறம் கட்டணம் இல்ல.` : "ஆமா, எப்போ வேணும்னாலும் முழு கடனையும் அடைக்கலாம். அதுக்கு கட்டணம் இல்ல."),
    totalCost: (t) => `மொத்தம் ${r(t.total)} திருப்பி கட்டுவீங்க. கையில கிடைச்ச ${r(t.inHand)} விட ${r(t.cost)} அதிகம். இதுதான் இந்த கடனோட உண்மையான செலவு.`,
    fee: (t) => (t.processingFee > 0 ? `${r(t.processingFee)} கட்டணம் கடன் கிடைக்கும்போதே பிடிக்கும், அதனால கையில ${r(t.inHand)} கிடைக்கும். உங்க காகிதத்துல எழுதாத கட்டணத்தை யாரும் வாங்க முடியாது.` : "இந்த கடன்ல எந்த கட்டணமும் பிடிக்காது. உங்க காகிதத்துல எழுதாத கட்டணத்தை யாரும் வாங்க முடியாது."),
    complaint: (t) => `புகாருக்கு ${t.lender}-க்கு ${t.grievance} நம்பருக்கு போன் பண்ணுங்க. இந்த நம்பர் உங்க நகல்லயும் இருக்கு.`,
    unknown: "மன்னிக்கணும், இத என்னால சொல்ல முடியாது. இந்த கேள்விய அதிகாரிகிட்ட கேளுங்க.",
  },
  kn: {
    missPayment: (t) => `ಒಂದು ಕಂತು ತಡವಾದರೆ, ಪ್ರತಿ ತಡವಾದ ಕಂತಿಗೆ ${r(t.lateFee)} ಹೆಚ್ಚು ಕಟ್ಟಬೇಕು. ತೊಂದರೆ ಆದರೆ ಕಂತಿನ ದಿನಾಂಕದ ಮೊದಲೇ ಅಧಿಕಾರಿಗೆ ಹೇಳಿ.`,
    repayEarly: (t) => (P(t) > 0 ? `ಹೌದು, ಮೊದಲೇ ತೀರಿಸಬಹುದು. ಮೊದಲ ${W(t)} ತಿಂಗಳೊಳಗೆ ತೀರಿಸಿದರೆ ಉಳಿದ ಮೊತ್ತದ ಪ್ರತಿ ${r(t.charge.per)}ಗೆ ${r(t.charge.amount)} ಶುಲ್ಕ. ಆಮೇಲೆ ಶುಲ್ಕ ಇಲ್ಲ.` : "ಹೌದು, ಯಾವಾಗ ಬೇಕಾದರೂ ಪೂರ್ತಿ ಸಾಲ ತೀರಿಸಬಹುದು. ಅದಕ್ಕೆ ಶುಲ್ಕ ಇಲ್ಲ."),
    totalCost: (t) => `ಒಟ್ಟು ${r(t.total)} ವಾಪಸ್ ಕಟ್ಟುತ್ತೀರಿ. ಕೈಗೆ ಸಿಕ್ಕಿದ ${r(t.inHand)} ಗಿಂತ ${r(t.cost)} ಹೆಚ್ಚು. ಇದೇ ಈ ಸಾಲದ ನಿಜವಾದ ಖರ್ಚು.`,
    fee: (t) => (t.processingFee > 0 ? `${r(t.processingFee)} ಶುಲ್ಕ ಸಾಲ ಸಿಗುವಾಗಲೇ ಕಡಿತವಾಗುತ್ತದೆ, ಹಾಗಾಗಿ ಕೈಗೆ ${r(t.inHand)} ಸಿಗುತ್ತದೆ. ನಿಮ್ಮ ಕಾಗದದಲ್ಲಿ ಬರೆಯದ ಶುಲ್ಕವನ್ನು ಯಾರೂ ತೆಗೆದುಕೊಳ್ಳುವಂತಿಲ್ಲ.` : "ಈ ಸಾಲದಲ್ಲಿ ಯಾವ ಶುಲ್ಕವೂ ಕಡಿತವಾಗುವುದಿಲ್ಲ. ನಿಮ್ಮ ಕಾಗದದಲ್ಲಿ ಬರೆಯದ ಶುಲ್ಕವನ್ನು ಯಾರೂ ತೆಗೆದುಕೊಳ್ಳುವಂತಿಲ್ಲ."),
    complaint: (t) => `ದೂರು ಕೊಡಲು ${t.lender} ಅವರಿಗೆ ${t.grievance} ನಂಬರಿಗೆ ಫೋನ್ ಮಾಡಿ. ಈ ನಂಬರ್ ನಿಮ್ಮ ಪ್ರತಿಯಲ್ಲೂ ಇದೆ.`,
    unknown: "ಕ್ಷಮಿಸಿ, ಇದನ್ನು ನಾನು ಹೇಳಲು ಆಗುವುದಿಲ್ಲ. ಈ ಪ್ರಶ್ನೆಯನ್ನು ಅಧಿಕಾರಿಗೆ ಕೇಳಿ.",
  },
  en: {
    missPayment: (t) => `If an instalment is late, you pay ${r(t.lateFee)} extra for each late instalment. If you're having trouble, tell the officer before the due date.`,
    repayEarly: (t) => (P(t) > 0 ? `Yes, you can repay early. In the first ${W(t)} months there's a charge of ${r(t.charge.amount)} on every ${r(t.charge.per)} still left. After that, no charge.` : "Yes, you can repay the whole loan early whenever you want. There's no charge for it."),
    totalCost: (t) => `You pay back ${r(t.total)} in total. That's ${r(t.cost)} more than the ${r(t.inHand)} you receive. That's the real cost of this loan.`,
    fee: (t) => (t.processingFee > 0 ? `The ${r(t.processingFee)} fee is taken out when you get the loan, so ${r(t.inHand)} comes into your hand. Nobody can charge a fee that isn't written in your loan paper.` : "This loan has no fee taken out. Nobody can charge a fee that isn't written in your loan paper."),
    complaint: (t) => `To complain, call ${t.lender} on ${t.grievance}. The number is also in your copy.`,
    unknown: "Sorry, I can't answer that one. Please ask the officer.",
  },
  ...MORE_ANSWERS,
}

export function answerFor(intent: Intent | null, lang: Lang, t: Terms): string {
  const a = ANSWERS[lang]
  return intent ? a[intent](t) : a.unknown
}

/** Short labels for the question buttons, and the other new lines, in her language. */
export const EXTRA: Record<Lang, { askTitle: string; askHint: string; askPrompt: string; chips: Record<Intent, string>; badge: string; badgeSub: string; voucher: string; voucherNote: string; voucherPending: string; verifiedLender: (lender: string) => string; thinking: string }> = {
  hi: {
    askTitle: "कुछ पूछना है?",
    askHint: "बटन दबाकर पूछिए",
    askPrompt: "कुछ पूछना हो तो बटन दबाकर पूछिए।",
    chips: { missPayment: "किश्त छूट जाए तो?", repayEarly: "जल्दी चुका सकती हूँ?", totalCost: "कुल कितना खर्च?", fee: "फीस क्यों कटी?", complaint: "शिकायत कहाँ करूँ?" },
    badge: "समझदार",
    badgeSub: "आपने अपना लोन समझ लिया",
    voucher: "₹20 का मोबाइल रिचार्ज, समझने का इनाम",
    voucherNote: "लोन से नहीं जुड़ा: यह सिर्फ़ समझने का इनाम है।",
    voucherPending: "इनाम इंटरनेट मिलते ही आ जाएगा",
    verifiedLender: (l) => `${l} ने इस पर मुहर लगाई`,
    thinking: "समझ रही हूँ…",
  },
  mr: {
    askTitle: "काही विचारायचं आहे?",
    askHint: "बटण दाबून विचारा",
    askPrompt: "काही विचारायचं असेल तर बटण दाबून विचारा.",
    chips: { missPayment: "हप्ता चुकला तर?", repayEarly: "लवकर फेडू शकते?", totalCost: "एकूण खर्च किती?", fee: "फी का कापली?", complaint: "तक्रार कुठे करू?" },
    badge: "समजदार",
    badgeSub: "तुम्ही तुमचे कर्ज समजून घेतले",
    voucher: "₹20 चा मोबाइल रिचार्ज, समजण्याचे बक्षीस",
    voucherNote: "कर्जाशी जोडलेले नाही: हे फक्त समजण्याचे बक्षीस आहे.",
    voucherPending: "इंटरनेट मिळताच बक्षीस येईल",
    verifiedLender: (l) => `${l} ने यावर शिक्का मारला`,
    thinking: "समजून घेते आहे…",
  },
  ta: {
    askTitle: "ஏதாவது கேட்கணுமா?",
    askHint: "பொத்தான அழுத்தி கேளுங்க",
    askPrompt: "ஏதாவது கேட்கணும்னா பொத்தான அழுத்தி கேளுங்க.",
    chips: { missPayment: "தவணை தவறினா?", repayEarly: "முன்னாடியே அடைக்கலாமா?", totalCost: "மொத்த செலவு எவ்வளவு?", fee: "கட்டணம் ஏன் பிடிச்சாங்க?", complaint: "புகார் எங்க சொல்லணும்?" },
    badge: "புரிஞ்சவங்க",
    badgeSub: "உங்க கடனை புரிஞ்சுக்கிட்டீங்க",
    voucher: "₹20 மொபைல் ரீசார்ஜ், புரிஞ்சதுக்கு பரிசு",
    voucherNote: "கடனோட சம்பந்தம் இல்ல: புரிஞ்சதுக்கு மட்டும் பரிசு.",
    voucherPending: "இன்டர்நெட் கிடைச்சதும் பரிசு வரும்",
    verifiedLender: (l) => `${l} இதுக்கு முத்திரை போட்டாங்க`,
    thinking: "புரிஞ்சுக்கிட்டு இருக்கேன்…",
  },
  kn: {
    askTitle: "ಏನಾದರೂ ಕೇಳಬೇಕಾ?",
    askHint: "ಬಟನ್ ಒತ್ತಿ ಕೇಳಿ",
    askPrompt: "ಏನಾದರೂ ಕೇಳಬೇಕಾದರೆ ಬಟನ್ ಒತ್ತಿ ಕೇಳಿ.",
    chips: { missPayment: "ಕಂತು ತಪ್ಪಿದರೆ?", repayEarly: "ಮೊದಲೇ ತೀರಿಸಬಹುದಾ?", totalCost: "ಒಟ್ಟು ಖರ್ಚು ಎಷ್ಟು?", fee: "ಶುಲ್ಕ ಯಾಕೆ ಕಡಿತವಾಯಿತು?", complaint: "ದೂರು ಎಲ್ಲಿ ಕೊಡಲಿ?" },
    badge: "ಅರ್ಥ ಮಾಡಿಕೊಂಡವರು",
    badgeSub: "ನಿಮ್ಮ ಸಾಲವನ್ನು ನೀವು ಅರ್ಥ ಮಾಡಿಕೊಂಡಿರಿ",
    voucher: "₹20 ಮೊಬೈಲ್ ರೀಚಾರ್ಜ್, ಅರ್ಥ ಮಾಡಿಕೊಂಡದ್ದಕ್ಕೆ ಬಹುಮಾನ",
    voucherNote: "ಸಾಲಕ್ಕೆ ಸಂಬಂಧವಿಲ್ಲ: ಅರ್ಥ ಮಾಡಿಕೊಂಡದ್ದಕ್ಕೆ ಮಾತ್ರ ಬಹುಮಾನ.",
    voucherPending: "ಇಂಟರ್ನೆಟ್ ಸಿಕ್ಕ ತಕ್ಷಣ ಬಹುಮಾನ ಬರುತ್ತದೆ",
    verifiedLender: (l) => `${l} ಇದಕ್ಕೆ ಮುದ್ರೆ ಹಾಕಿದ್ದಾರೆ`,
    thinking: "ಅರ್ಥ ಮಾಡಿಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ…",
  },
  en: {
    askTitle: "Any questions?",
    askHint: "Hold the button and ask",
    askPrompt: "If you have a question, hold the button and ask.",
    chips: { missPayment: "What if I miss a payment?", repayEarly: "Can I repay early?", totalCost: "What does it cost in total?", fee: "Why was a fee taken?", complaint: "Where do I complain?" },
    badge: "Samjhdaar",
    badgeSub: "You understood your loan",
    voucher: "₹20 mobile recharge, a reward for understanding",
    voucherNote: "Not linked to the loan: it only rewards understanding.",
    voucherPending: "Your reward arrives when the phone is online",
    verifiedLender: (l) => `Stamped and signed by ${l}`,
    thinking: "Understanding…",
  },
  ...MORE_EXTRA,
}
