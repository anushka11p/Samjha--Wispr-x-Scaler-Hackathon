/*
  The callback after her missed call. A missed call asks for a call back, nothing more: it is not
  her yes to talk about her loan, and not her yes to be recorded. DESIGNED, NOT PRODUCTION: no
  telephony provider places this call (adapter.ts); the call back simulator (/#/callback) and the
  tests do. The reminder call (reminder.ts) asks its first question the same way, with these lines.

  1. She gives a missed call.
  2. Samjha calls back and names only itself. The call holds no loan, lender or amount to say:
     until the digits in 7 link it to her session, it knows only her language.
  3. Can she talk alone for a few minutes?
  4. If not, nothing about a loan is said: 5. she picks a safer time (in an hour, this evening,
     tomorrow morning) or goes to her branch, and the call ends. Silence twice ends it with no
     call back set: she can give a missed call again.
  6. Alone: her yes to talk about her loan, told she is listened to only to understand her answers
     and that nothing is recorded. A no ends the call.
  7. The six digits her officer gave her, typed on the keypad, never said aloud. They link the call
     to her session once, within ten minutes, for this call only (server/phone-line.mjs); they
     don't prove who she is. Three tries in all; spent or expired digits end the call with why.
  8. The check goes on with the same machine as the browser (machine.ts), her answers to 3 and 6
     carried in, so she isn't asked them again.

  "Don't call me", said at any point or 9 on a menu, stops the calls. A pure machine, like
  reminder.ts: callbackStep(state, event, ctx) gives the next state and what to do.

  Five languages. Marathi, Tamil and Kannada are machine-drafted and need a native speaker's
  review; the Hindi was drafted by the team and needs a native check too.
*/
import { pickFromAlternatives } from "@/lib/numbers"
import { saysStopCalling, yesNo } from "@/lib/intent"
import type { CallEvent, CallLang } from "./reminder"

export type SafeTime = "hour" | "evening" | "morning"
/** What the server says of the six digits (server/phone-line.mjs); offline: it couldn't be asked. */
export type Redeem = { result: "ok"; code: string; key: string } | { result: "none" | "used" | "expired" | "locked" | "offline" }
export type CallbackCtx = { lang: CallLang; callId: string }
export type CallbackStep = "private" | "later" | "consent" | "code" | "checking" | "linked" | "done"
export type CallbackState = {
  step: CallbackStep
  /** tries at the six digits: wrong shape or not matching, three in all */
  tries: number
  /** silences or answers not understood on this step: the question once more, then goodbye */
  unclear: number
  outcome: "linked" | "later" | "declined" | "noCode" | "stopped" | "silent" | "hungUp" | null
  at: SafeTime | null
}
export type CallbackEvent = CallEvent | { type: "redeemed"; r: Redeem }
export type CallbackEffect =
  | { kind: "say"; text: string; lang: CallLang }
  | { kind: "listen" }
  /** the six digits go to Samjha's server, for this call only */
  | { kind: "redeem"; digits: string; callId: string }
  /** her safer time: nothing about her loan was said */
  | { kind: "callBack"; at: SafeTime }
  /** she wants no calls from Samjha */
  | { kind: "optOut"; callId: string }
  /** the check goes on with the same machine as the browser, her two answers carried in */
  | { kind: "begin"; code: string; key: string; alone: true; consent: { voice: true; keepAudio: false } }
  | { kind: "hangup" }

type CallbackLines = {
  hello: string
  private: string
  later: string
  when: Record<SafeTime, string>
  laterOk: (when: string) => string
  consent: string
  declined: string
  code: string
  codeShape: string
  codeAgain: string
  typeIt: string
  expired: string
  used: string
  noCode: string
  offline: string
  linked: string
  again: string
  againTime: string
  silenceBye: string
  stopped: string
}

export const CALLBACK_LINES: Record<CallLang, CallbackLines> = {
  hi: {
    hello: "नमस्ते, मैं सखी हूँ, समझा सेवा से। आपकी मिस्ड कॉल पर वापस फ़ोन कर रही हूँ।",
    private: "क्या आप अभी अकेले में पाँच मिनट बात कर सकती हैं? हाँ के लिए 1 दबाइए, बाद में के लिए 2।",
    later: "कोई बात नहीं। कब फ़ोन करूँ? एक घंटे बाद के लिए 1, आज शाम के लिए 2, कल सुबह के लिए 3 दबाइए। या कभी भी अपनी शाखा पर आ सकती हैं।",
    when: { hour: "एक घंटे बाद", evening: "आज शाम", morning: "कल सुबह" },
    laterOk: (w) => `ठीक है, मैं ${w} फ़ोन करूँगी। नमस्ते।`,
    consent: "आपके लोन की बात करने से पहले: मैं आपकी आवाज़ सिर्फ़ जवाब समझने के लिए सुनूँगी, कुछ भी रिकॉर्ड नहीं होता। आगे बढ़ें? हाँ के लिए 1, ना के लिए 2।",
    declined: "ठीक है, लोन की कोई बात नहीं होगी। नमस्ते।",
    code: "अफ़सर ने जो छह अंकों का नंबर दिया था, वह फ़ोन पर दबाइए, फिर हैश।",
    codeShape: "छह अंक दबाइए, फिर हैश।",
    codeAgain: "यह नंबर नहीं मिला। फिर से दबाइए, फिर हैश।",
    typeIt: "नंबर बोलिए मत, फ़ोन पर दबाइए।",
    expired: "यह नंबर पुराना हो गया: हर नंबर दस मिनट चलता है। अफ़सर से नया नंबर ले लीजिए। नमस्ते।",
    used: "यह नंबर पहले ही इस्तेमाल हो चुका है: हर नंबर एक बार ही चलता है। अफ़सर से नया नंबर ले लीजिए। नमस्ते।",
    noCode: "नंबर से कुछ नहीं खुला। अफ़सर आपको नया नंबर दे सकते हैं। नमस्ते।",
    offline: "अभी नंबर जाँच नहीं पा रही। थोड़ी देर बाद फिर मिस्ड कॉल दीजिए। नमस्ते।",
    linked: "धन्यवाद। अब आपके लोन की बातें शुरू करते हैं।",
    again: "माफ़ कीजिए, 1 या 2 दबाइए।",
    againTime: "माफ़ कीजिए, 1, 2 या 3 दबाइए।",
    silenceBye: "कोई बात नहीं। जब ठीक लगे, फिर मिस्ड कॉल दीजिए। नमस्ते।",
    stopped: "ठीक है, अब हम फ़ोन नहीं करेंगे। नमस्ते।",
  },
  mr: {
    hello: "नमस्कार, मी सखी, समझा सेवेकडून. तुमच्या मिस्ड कॉलवर परत फोन करते आहे.",
    private: "तुम्ही आत्ता एकट्याने पाच मिनिटे बोलू शकता का? हो साठी 1 दाबा, नंतर साठी 2.",
    later: "हरकत नाही. कधी फोन करू? एका तासाने साठी 1, आज संध्याकाळी साठी 2, उद्या सकाळी साठी 3 दाबा. किंवा कधीही तुमच्या शाखेत या.",
    when: { hour: "एका तासाने", evening: "आज संध्याकाळी", morning: "उद्या सकाळी" },
    laterOk: (w) => `ठीक आहे, मी ${w} फोन करेन. नमस्कार.`,
    consent: "तुमच्या कर्जाबद्दल बोलण्याआधी: मी तुमचा आवाज फक्त उत्तर समजण्यासाठी ऐकेन, काहीही रेकॉर्ड होत नाही. पुढे जायचे? हो साठी 1, नाही साठी 2.",
    declined: "ठीक आहे, कर्जाबद्दल काहीही बोलणार नाही. नमस्कार.",
    code: "अधिकाऱ्यांनी दिलेला सहा अंकी नंबर फोनवर दाबा, मग हॅश.",
    codeShape: "सहा अंक दाबा, मग हॅश.",
    codeAgain: "हा नंबर जुळला नाही. पुन्हा दाबा, मग हॅश.",
    typeIt: "नंबर बोलू नका, फोनवर दाबा.",
    expired: "हा नंबर जुना झाला: प्रत्येक नंबर दहा मिनिटे चालतो. अधिकाऱ्यांकडून नवा नंबर घ्या. नमस्कार.",
    used: "हा नंबर आधीच वापरला गेला: प्रत्येक नंबर एकदाच चालतो. अधिकाऱ्यांकडून नवा नंबर घ्या. नमस्कार.",
    noCode: "नंबरने काही उघडले नाही. अधिकारी तुम्हाला नवा नंबर देऊ शकतात. नमस्कार.",
    offline: "आत्ता नंबर तपासता येत नाही. थोड्या वेळाने पुन्हा मिस्ड कॉल द्या. नमस्कार.",
    linked: "धन्यवाद. आता तुमच्या कर्जाबद्दल सुरू करूया.",
    again: "माफ करा, 1 किंवा 2 दाबा.",
    againTime: "माफ करा, 1, 2 किंवा 3 दाबा.",
    silenceBye: "हरकत नाही. सोयीचे असेल तेव्हा पुन्हा मिस्ड कॉल द्या. नमस्कार.",
    stopped: "ठीक आहे, आता आम्ही फोन करणार नाही. नमस्कार.",
  },
  ta: {
    hello: "வணக்கம், நான் சகி, சம்ஜா சேவையிலிருந்து. உங்க மிஸ்டு காலுக்கு திரும்ப கூப்பிடுறேன்.",
    private: "இப்போ நீங்க தனியா அஞ்சு நிமிஷம் பேச முடியுமா? ஆமான்னா 1 அழுத்துங்க, அப்புறம்னா 2.",
    later: "பரவாயில்லை. எப்போ கூப்பிடட்டும்? ஒரு மணி நேரம் கழிச்சுன்னா 1, இன்னைக்கு சாயங்காலம்னா 2, நாளைக்கு காலைன்னா 3 அழுத்துங்க. இல்லைன்னா எப்போ வேணும்னாலும் உங்க கிளைக்கு வரலாம்.",
    when: { hour: "ஒரு மணி நேரம் கழிச்சு", evening: "இன்னைக்கு சாயங்காலம்", morning: "நாளைக்கு காலை" },
    laterOk: (w) => `சரி, ${w} கூப்பிடுறேன். வணக்கம்.`,
    consent: "உங்க கடனைப் பத்தி பேசுறதுக்கு முன்னாடி: உங்க பதிலைப் புரிஞ்சுக்க மட்டும்தான் உங்க குரலைக் கேட்பேன், எதுவும் பதிவு ஆகாது. தொடரலாமா? ஆமான்னா 1, இல்லைன்னா 2.",
    declined: "சரி, கடனைப் பத்தி எதுவும் பேச மாட்டேன். வணக்கம்.",
    code: "அதிகாரி கொடுத்த ஆறு இலக்க நம்பரை போன்ல அழுத்துங்க, அப்புறம் ஹாஷ்.",
    codeShape: "ஆறு இலக்கம் அழுத்துங்க, அப்புறம் ஹாஷ்.",
    codeAgain: "இந்த நம்பர் பொருந்தலை. திரும்ப அழுத்துங்க, அப்புறம் ஹாஷ்.",
    typeIt: "நம்பரைச் சொல்லாதீங்க, போன்ல அழுத்துங்க.",
    expired: "இந்த நம்பர் காலாவதி ஆயிடுச்சு: ஒவ்வொரு நம்பரும் பத்து நிமிஷம்தான். அதிகாரிகிட்ட புது நம்பர் வாங்குங்க. வணக்கம்.",
    used: "இந்த நம்பர் ஏற்கனவே பயன்படுத்தியாச்சு: ஒவ்வொரு நம்பரும் ஒரு தடவைதான். அதிகாரிகிட்ட புது நம்பர் வாங்குங்க. வணக்கம்.",
    noCode: "நம்பரால எதுவும் திறக்கலை. அதிகாரி உங்களுக்கு புது நம்பர் தருவாங்க. வணக்கம்.",
    offline: "இப்போ நம்பரைச் சரிபார்க்க முடியலை. கொஞ்ச நேரம் கழிச்சு திரும்ப மிஸ்டு கால் கொடுங்க. வணக்கம்.",
    linked: "நன்றி. இப்போ உங்க கடனைப் பத்தி ஆரம்பிக்கலாம்.",
    again: "மன்னிக்கணும், 1 இல்லைன்னா 2 அழுத்துங்க.",
    againTime: "மன்னிக்கணும், 1, 2 இல்லைன்னா 3 அழுத்துங்க.",
    silenceBye: "பரவாயில்லை. வசதிப்படும்போது திரும்ப மிஸ்டு கால் கொடுங்க. வணக்கம்.",
    stopped: "சரி, இனிமே நாங்க கூப்பிட மாட்டோம். வணக்கம்.",
  },
  kn: {
    hello: "ನಮಸ್ಕಾರ, ನಾನು ಸಖಿ, ಸಮ್ಝಾ ಸೇವೆಯಿಂದ. ನಿಮ್ಮ ಮಿಸ್ಡ್ ಕಾಲ್‌ಗೆ ಮತ್ತೆ ಕರೆ ಮಾಡ್ತಿದ್ದೀನಿ.",
    private: "ಈಗ ನೀವು ಒಬ್ಬರೇ ಐದು ನಿಮಿಷ ಮಾತಾಡಬಹುದಾ? ಹೌದು ಅಂದ್ರೆ 1 ಒತ್ತಿ, ಆಮೇಲೆ ಅಂದ್ರೆ 2.",
    later: "ಪರವಾಗಿಲ್ಲ. ಯಾವಾಗ ಕರೆ ಮಾಡಲಿ? ಒಂದು ಗಂಟೆ ಆದ್ಮೇಲೆ 1, ಇವತ್ತು ಸಂಜೆ 2, ನಾಳೆ ಬೆಳಿಗ್ಗೆ 3 ಒತ್ತಿ. ಇಲ್ಲಾಂದ್ರೆ ಯಾವಾಗ ಬೇಕಾದ್ರೂ ನಿಮ್ಮ ಶಾಖೆಗೆ ಬನ್ನಿ.",
    when: { hour: "ಒಂದು ಗಂಟೆ ಆದ್ಮೇಲೆ", evening: "ಇವತ್ತು ಸಂಜೆ", morning: "ನಾಳೆ ಬೆಳಿಗ್ಗೆ" },
    laterOk: (w) => `ಸರಿ, ${w} ಕರೆ ಮಾಡ್ತೀನಿ. ನಮಸ್ಕಾರ.`,
    consent: "ನಿಮ್ಮ ಸಾಲದ ಬಗ್ಗೆ ಮಾತಾಡೋಕೆ ಮುಂಚೆ: ನಿಮ್ಮ ಉತ್ತರ ಅರ್ಥ ಮಾಡ್ಕೊಳ್ಳೋಕೆ ಮಾತ್ರ ನಿಮ್ಮ ಧ್ವನಿ ಕೇಳ್ತೀನಿ, ಏನೂ ರೆಕಾರ್ಡ್ ಆಗಲ್ಲ. ಮುಂದುವರಿಯೋಣವಾ? ಹೌದು ಅಂದ್ರೆ 1, ಇಲ್ಲ ಅಂದ್ರೆ 2.",
    declined: "ಸರಿ, ಸಾಲದ ಬಗ್ಗೆ ಏನೂ ಮಾತಾಡಲ್ಲ. ನಮಸ್ಕಾರ.",
    code: "ಅಧಿಕಾರಿ ಕೊಟ್ಟ ಆರು ಅಂಕಿಯ ನಂಬರ್ ಫೋನ್‌ನಲ್ಲಿ ಒತ್ತಿ, ಆಮೇಲೆ ಹ್ಯಾಶ್.",
    codeShape: "ಆರು ಅಂಕಿ ಒತ್ತಿ, ಆಮೇಲೆ ಹ್ಯಾಶ್.",
    codeAgain: "ಈ ನಂಬರ್ ಹೊಂದಲಿಲ್ಲ. ಮತ್ತೆ ಒತ್ತಿ, ಆಮೇಲೆ ಹ್ಯಾಶ್.",
    typeIt: "ನಂಬರ್ ಹೇಳಬೇಡಿ, ಫೋನ್‌ನಲ್ಲಿ ಒತ್ತಿ.",
    expired: "ಈ ನಂಬರ್ ಅವಧಿ ಮುಗಿದಿದೆ: ಪ್ರತಿ ನಂಬರ್ ಹತ್ತು ನಿಮಿಷ ಮಾತ್ರ. ಅಧಿಕಾರಿ ಹತ್ರ ಹೊಸ ನಂಬರ್ ತಗೊಳ್ಳಿ. ನಮಸ್ಕಾರ.",
    used: "ಈ ನಂಬರ್ ಈಗಾಗಲೇ ಬಳಸಿ ಆಗಿದೆ: ಪ್ರತಿ ನಂಬರ್ ಒಂದೇ ಸಲ. ಅಧಿಕಾರಿ ಹತ್ರ ಹೊಸ ನಂಬರ್ ತಗೊಳ್ಳಿ. ನಮಸ್ಕಾರ.",
    noCode: "ನಂಬರ್‌ನಿಂದ ಏನೂ ತೆರೆಯಲಿಲ್ಲ. ಅಧಿಕಾರಿ ನಿಮಗೆ ಹೊಸ ನಂಬರ್ ಕೊಡ್ತಾರೆ. ನಮಸ್ಕಾರ.",
    offline: "ಈಗ ನಂಬರ್ ಪರಿಶೀಲಿಸೋಕೆ ಆಗ್ತಿಲ್ಲ. ಸ್ವಲ್ಪ ಹೊತ್ತು ಆದ್ಮೇಲೆ ಮತ್ತೆ ಮಿಸ್ಡ್ ಕಾಲ್ ಕೊಡಿ. ನಮಸ್ಕಾರ.",
    linked: "ಧನ್ಯವಾದ. ಈಗ ನಿಮ್ಮ ಸಾಲದ ಬಗ್ಗೆ ಶುರು ಮಾಡೋಣ.",
    again: "ಕ್ಷಮಿಸಿ, 1 ಅಥವಾ 2 ಒತ್ತಿ.",
    againTime: "ಕ್ಷಮಿಸಿ, 1, 2 ಅಥವಾ 3 ಒತ್ತಿ.",
    silenceBye: "ಪರವಾಗಿಲ್ಲ. ಅನುಕೂಲ ಆದಾಗ ಮತ್ತೆ ಮಿಸ್ಡ್ ಕಾಲ್ ಕೊಡಿ. ನಮಸ್ಕಾರ.",
    stopped: "ಸರಿ, ಇನ್ಮೇಲೆ ನಾವು ಕರೆ ಮಾಡಲ್ಲ. ನಮಸ್ಕಾರ.",
  },
  en: {
    hello: "Hello, this is Sakhi, from the Samjha service, calling back after your missed call.",
    private: "Can you talk on your own for five minutes now? Press 1 for yes, or 2 for later.",
    later: "No problem. When shall I call? Press 1 for in an hour, 2 for this evening, 3 for tomorrow morning. Or visit your branch any time.",
    when: { hour: "in an hour", evening: "this evening", morning: "tomorrow morning" },
    laterOk: (w) => `All right, I'll call ${w}. Goodbye.`,
    consent: "Before we talk about your loan: I listen only to understand your answers, and nothing is recorded. Shall we go on? Press 1 for yes, 2 for no.",
    declined: "All right, nothing about your loan. Goodbye.",
    code: "Please press the six-digit number your officer gave you on your phone, then hash.",
    codeShape: "Please press six digits, then hash.",
    codeAgain: "That number didn't match. Please press it again, then hash.",
    typeIt: "Please don't say the number: press it on your phone.",
    expired: "That number has expired: each one works for ten minutes. Your officer can give you a new one. Goodbye.",
    used: "That number has already been used: each one works once. Your officer can give you a new one. Goodbye.",
    noCode: "That number didn't open anything. Your officer can give you a new one. Goodbye.",
    offline: "I can't check the number right now. Please give a missed call again in a little while. Goodbye.",
    linked: "Thank you. Let's start with your loan.",
    again: "Sorry, please press 1 or 2.",
    againTime: "Sorry, please press 1, 2 or 3.",
    silenceBye: "No problem. Give a missed call again whenever it suits you. Goodbye.",
    stopped: "All right, we won't call again. Goodbye.",
  },
}

export const NATIVE_REVIEW_CALLBACK: readonly CallLang[] = ["mr", "ta", "kn"]

const TIMES: SafeTime[] = ["hour", "evening", "morning"]
const TRIES = 3

const fresh = (step: CallbackStep, s: CallbackState): CallbackState => ({ ...s, step, unclear: 0 })

/** Her yes (1, or a yes said aloud) or her no (2, or a no); null if it's neither. */
export function yesOf(ev: CallEvent): boolean | null {
  if (ev.type === "keys") return ev.digits.startsWith("1") ? true : ev.digits.startsWith("2") ? false : null
  if (ev.type === "heard") return ev.alts.map(yesNo).find((v) => v !== null) ?? null
  return null
}

/** A safer time: 1, 2 or 3, pressed or said. */
export function timeOf(ev: CallEvent, lang: CallLang): SafeTime | null {
  const n = ev.type === "keys" ? Number(ev.digits[0]) : ev.type === "heard" ? (pickFromAlternatives(ev.alts, lang)?.value ?? null) : null
  return n !== null && n >= 1 && n <= 3 ? TIMES[n - 1] : null
}

export function startCallback(ctx: CallbackCtx): { state: CallbackState; effects: CallbackEffect[] } {
  const L = CALLBACK_LINES[ctx.lang]
  return {
    state: { step: "private", tries: 0, unclear: 0, outcome: null, at: null },
    effects: [{ kind: "say", text: L.hello, lang: ctx.lang }, { kind: "say", text: L.private, lang: ctx.lang }, { kind: "listen" }],
  }
}

export function callbackStep(s: CallbackState, ev: CallbackEvent, ctx: CallbackCtx): { state: CallbackState; effects: CallbackEffect[] } {
  const L = CALLBACK_LINES[ctx.lang]
  const say = (text: string): CallbackEffect => ({ kind: "say", text, lang: ctx.lang })
  const ask = (st: CallbackState, text: string) => ({ state: st, effects: [say(text), { kind: "listen" as const }] })
  const end = (st: CallbackState, outcome: CallbackState["outcome"], text: string, before: CallbackEffect[] = []) => ({
    state: { ...st, step: "done" as const, outcome },
    effects: [...before, say(text), { kind: "hangup" as const }],
  })
  // the question once more after a silence or an answer not understood, then goodbye
  const unclear = (text: string) => (s.unclear < 1 ? ask({ ...s, unclear: s.unclear + 1 }, text) : end(s, "silent", L.silenceBye))

  if (s.step === "done" || s.step === "linked") return { state: s, effects: [] }
  if (ev.type === "hangup") return { state: { ...s, step: "done", outcome: s.outcome ?? "hungUp" }, effects: [] }
  // the server's answer is awaited only while checking
  if (ev.type === "redeemed") {
    if (s.step !== "checking") return { state: s, effects: [] }
    const r = ev.r
    if (r.result === "ok") return { state: { ...s, step: "linked", outcome: "linked" }, effects: [say(L.linked), { kind: "begin", code: r.code, key: r.key, alone: true, consent: { voice: true, keepAudio: false } }] }
    if (r.result === "none") {
      const tries = s.tries + 1
      return tries < TRIES ? ask(fresh("code", { ...s, tries }), L.codeAgain) : end({ ...s, tries }, "noCode", L.noCode)
    }
    return end(s, "noCode", r.result === "expired" ? L.expired : r.result === "used" ? L.used : r.result === "offline" ? L.offline : L.noCode)
  }
  if (s.step === "checking") return { state: s, effects: [] }
  // "don't call me", said at any point, or 9 on a menu (on the code step a 9 is a digit)
  const stop = (ev.type === "heard" && ev.alts.some(saysStopCalling)) || (ev.type === "keys" && s.step !== "code" && ev.digits.startsWith("9"))
  if (stop) return end(s, "stopped", L.stopped, [{ kind: "optOut", callId: ctx.callId }])

  const yes = yesOf(ev)

  switch (s.step) {
    case "private":
      if (yes === true) return ask(fresh("consent", s), L.consent)
      if (yes === false) return ask(fresh("later", s), L.later)
      return unclear(ev.type === "silence" ? L.private : L.again)
    case "later": {
      const at = timeOf(ev, ctx.lang)
      if (at) return end({ ...s, at }, "later", L.laterOk(L.when[at]), [{ kind: "callBack", at }])
      return unclear(ev.type === "silence" ? L.later : L.againTime)
    }
    case "consent":
      if (yes === true) return ask(fresh("code", s), L.code)
      if (yes === false) return end(s, "declined", L.declined)
      return unclear(ev.type === "silence" ? L.consent : L.again)
    case "code": {
      if (ev.type === "silence") return unclear(L.code)
      // typed only: said aloud, the digits could be overheard, and aren't taken
      const digits = ev.type === "keys" ? ev.digits.replace(/#+$/, "") : null
      if (digits !== null && /^[0-9]{6}$/.test(digits)) return { state: { ...s, step: "checking" }, effects: [{ kind: "redeem", digits, callId: ctx.callId }] }
      const tries = s.tries + 1
      if (tries >= TRIES) return end({ ...s, tries }, "noCode", L.noCode)
      return ask({ ...s, tries }, ev.type === "heard" ? L.typeIt : L.codeShape)
    }
  }
  return { state: s, effects: [] }
}
