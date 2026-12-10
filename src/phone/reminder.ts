/*
  The reminder call two days before her first instalment (the spaced check). First, naming only
  Samjha, whether she can talk alone; nothing about a loan (no lender, no amount, no loan word) is
  said until she says yes. Not alone: she picks a safer time and the call ends. Then ONE question,
  "परसों किश्त है, कितना देना है?". She answers by voice or on the phone's keypad.

  A pure machine, like the session's (machine.ts): callStep(state, event, ctx) gives the next
  state and what to do (say, listen, support, hang up), so the same rules can run behind a phone
  provider's webhook or in the call simulator (/#/call). Fixed rules decide, never a model.

  - Right or wrong, she hears her instalment. Nothing is held against her: the loan is signed.
  - A fact she missed in her check (the late fee) is said again: the closed loop.
  - "पैसा नहीं है" (or a 2 on the keypad) asks whether to tell the officer; only her yes sends the
    loan, her language and the reason to the support queue, never collections.
  - The call says it isn't recorded: her voice is only turned into text to understand the answer.
  - "फ़ोन मत करना" (or a 9 on a menu) stops these calls: withdrawing is as easy as agreeing. Before
    her yes, the goodbye doesn't mention a loan either.

  The privacy question, the safer times and their lines are the call back's (callback.ts), so both
  calls ask the same way. Five languages. Marathi, Tamil and Kannada are machine-drafted and need a
  native speaker's review; the new Hindi opening was drafted by the team and needs a native check.
*/
import type { FactId, Loan } from "@/lib/kfs"
import { pickFromAlternatives } from "@/lib/numbers"
import { saysNoMoney, saysStopCalling, yesNo } from "@/lib/intent"
import { gradeNumber, understood } from "@/lib/grade"
import { rupees } from "@/lib/utils"
import { CALLBACK_LINES, timeOf, yesOf, type SafeTime } from "./callback"

export type CallLang = "hi" | "mr" | "ta" | "kn" | "en"
export type CallCtx = { loan: Loan; lang: CallLang; daysToDue: number; weak: FactId[]; callId: string }
export type CallState = {
  /** private: can she talk alone? later: when to call instead. Then the one question, the money, the officer */
  step: "private" | "later" | "ask" | "ready" | "handoff" | "done"
  /** tries at the amount */
  tries: number
  /** silences or answers not understood before her yes: the question once more, then goodbye */
  unclear: number
  outcome: "right" | "wrong" | "told" | "later" | "silent" | null
  heard: number | null
  /** not alone: the safer time she picked */
  at: SafeTime | null
}
export type CallEvent = { type: "heard"; alts: string[] } | { type: "keys"; digits: string } | { type: "silence" } | { type: "hangup" }
export type CallEffect =
  | { kind: "say"; text: string; lang: CallLang }
  | { kind: "listen" }
  | { kind: "support"; request: { loanId: string; lang: CallLang; reason: "noMoney"; sessionId: string } }
  /** she wants no more reminder calls: her consent to them is withdrawn */
  | { kind: "optOut"; request: { loanId: string; callId: string } }
  /** not alone: call again at the time she picked; nothing about her loan was said */
  | { kind: "callBack"; at: SafeTime }
  | { kind: "hangup" }

type CallLines = {
  /** names only Samjha: whoever picks up learns nothing about a loan */
  greet: string
  /** can she talk alone? (the time is the reminder's: about a minute) */
  private: string
  /** after her yes: who the call is from, and that it isn't recorded */
  from: (lender: string) => string
  /** no answer to the first question: goodbye, with nothing about a loan */
  silenceBye: string
  ask: (when: string) => string
  right: (emi: string) => string
  wrong: (said: string, emi: string) => string
  again: string
  tell: (emi: string) => string
  late: (fee: string, grace: number | null) => string
  ready: string
  handoffAsk: string
  handoffYes: string
  handoffNo: string
  stopped: string
  bye: string
}

export const CALL_LINES: Record<CallLang, CallLines> = {
  hi: {
    greet: "नमस्ते, मैं सखी हूँ, समझा सेवा से।",
    private: "क्या आप अभी अकेले में एक मिनट बात कर सकती हैं? हाँ के लिए 1 दबाइए, बाद में के लिए 2।",
    from: (l) => `मैं ${l} की ओर से फ़ोन कर रही हूँ। यह कॉल रिकॉर्ड नहीं होती; आपकी आवाज़ सिर्फ़ जवाब समझने के लिए है।`,
    silenceBye: "कोई बात नहीं। नमस्ते।",
    ask: (w) => `${w} आपकी किश्त है। कितना देना है? रकम बोलिए, या नंबर दबाकर हैश दबाइए।`,
    right: (e) => `हाँ, बिल्कुल सही: ${e}।`,
    wrong: (s, e) => `आपने ${s} कहा। किश्त ${e} की है।`,
    again: "समझ नहीं आया। रकम फिर से बोलिए, या नंबर दबाइए।",
    tell: (e) => `आपकी किश्त ${e} की है।`,
    late: (f, g) => (g ? `याद रखिए: तारीख़ के ${g} दिन बाद तक कोई जुर्माना नहीं; उसके बाद ${f} जुर्माना लगता है।` : `याद रखिए: देर होने पर ${f} जुर्माना लगता है।`),
    ready: "पैसा तैयार है? हाँ हो तो 1 दबाइए। पैसा नहीं है, तो 'पैसा नहीं है' कहिए या 2 दबाइए। आगे से ऐसी कॉल न चाहिए, तो 9 दबाइए।",
    handoffAsk: "क्या मैं अफ़सर को बता दूँ कि आप उनसे बात करना चाहती हैं? हाँ के लिए 1, ना के लिए 2।",
    handoffYes: "ठीक है, अफ़सर आपको फ़ोन करेंगे। यह मदद के लिए है, वसूली के लिए नहीं।",
    handoffNo: "ठीक है, कुछ नहीं भेजा। तारीख़ से पहले अफ़सर को खुद बता दीजिए।",
    stopped: "ठीक है, अब ऐसी कॉल नहीं आएगी। आपके लोन पर इसका कोई असर नहीं।",
    bye: "धन्यवाद। नमस्ते।",
  },
  mr: {
    greet: "नमस्कार, मी सखी, समझा सेवेकडून.",
    private: "तुम्ही आत्ता एकट्याने एक मिनिट बोलू शकता का? हो साठी 1 दाबा, नंतर साठी 2.",
    from: (l) => `मी ${l} कडून बोलते आहे. हा कॉल रेकॉर्ड होत नाही; तुमचा आवाज फक्त उत्तर समजण्यासाठी आहे.`,
    silenceBye: "ठीक आहे. नमस्कार.",
    ask: (w) => `${w} तुमचा हप्ता आहे. किती भरायचे? रक्कम सांगा, किंवा नंबर दाबून हॅश दाबा.`,
    right: (e) => `हो, अगदी बरोबर: ${e}.`,
    wrong: (s, e) => `तुम्ही ${s} म्हणालात. हप्ता ${e} चा आहे.`,
    again: "समजले नाही. रक्कम पुन्हा सांगा, किंवा नंबर दाबा.",
    tell: (e) => `तुमचा हप्ता ${e} चा आहे.`,
    late: (f, g) => (g ? `लक्षात ठेवा: तारखेनंतर ${g} दिवस दंड नाही; त्यानंतर ${f} दंड लागतो.` : `लक्षात ठेवा: उशीर झाला तर ${f} दंड लागतो.`),
    ready: "पैसे तयार आहेत? हो असेल तर 1 दाबा. पैसे नसतील तर 'पैसे नाहीत' म्हणा किंवा 2 दाबा. पुढे असे कॉल नको असतील तर 9 दाबा.",
    handoffAsk: "तुम्हाला बोलायचे आहे असे मी अधिकाऱ्यांना सांगू का? हो साठी 1, नाही साठी 2.",
    handoffYes: "ठीक आहे, अधिकारी तुम्हाला फोन करतील. हे मदतीसाठी आहे, वसुलीसाठी नाही.",
    handoffNo: "ठीक आहे, काहीही पाठवले नाही. तारखेआधी स्वतः अधिकाऱ्यांना सांगा.",
    stopped: "ठीक आहे, आता असे कॉल येणार नाहीत. तुमच्या कर्जावर याचा काही परिणाम नाही.",
    bye: "धन्यवाद. नमस्कार.",
  },
  ta: {
    greet: "வணக்கம், நான் சகி, சம்ஜா சேவையிலிருந்து.",
    private: "இப்போ நீங்க தனியா ஒரு நிமிஷம் பேச முடியுமா? ஆமான்னா 1 அழுத்துங்க, அப்புறம்னா 2.",
    from: (l) => `நான் ${l} சார்பா பேசுறேன். இந்த அழைப்பு பதிவு ஆகாது; உங்க பதிலைப் புரிஞ்சுக்க மட்டும் தான் உங்க குரல்.`,
    silenceBye: "பரவாயில்லை. வணக்கம்.",
    ask: (w) => `${w} உங்க தவணை. எவ்வளவு கட்டணும்? தொகையைச் சொல்லுங்க, இல்லனா நம்பரை அழுத்தி ஹேஷ் அழுத்துங்க.`,
    right: (e) => `ஆமா, சரியா சொன்னீங்க: ${e}.`,
    wrong: (s, e) => `நீங்க ${s}ன்னு சொன்னீங்க. தவணை ${e}.`,
    again: "புரியலை. தொகையை இன்னொரு தடவை சொல்லுங்க, இல்லனா நம்பரை அழுத்துங்க.",
    tell: (e) => `உங்க தவணை ${e}.`,
    late: (f, g) => (g ? `நினைவு வெச்சுக்கோங்க: தேதிக்கு அப்புறம் ${g} நாள் வரைக்கும் அபராதம் இல்லை; அதுக்கப்புறம் ${f} அபராதம்.` : `நினைவு வெச்சுக்கோங்க: தாமதமானா ${f} அபராதம்.`),
    ready: "பணம் ரெடியா இருக்கா? ஆமான்னா 1 அழுத்துங்க. பணம் இல்லைன்னா 'பணம் இல்லை'ன்னு சொல்லுங்க, இல்லனா 2 அழுத்துங்க. இனிமே இப்படி அழைப்பு வேண்டாம்னா 9 அழுத்துங்க.",
    handoffAsk: "நீங்க பேச விரும்புறீங்கன்னு அதிகாரிகிட்ட சொல்லட்டுமா? ஆமான்னா 1, இல்லைன்னா 2.",
    handoffYes: "சரி, அதிகாரி உங்களுக்கு போன் பண்ணுவாங்க. இது உதவிக்கு, வசூலுக்கு இல்லை.",
    handoffNo: "சரி, எதுவும் அனுப்பலை. தேதிக்கு முன்னாடி நீங்களே அதிகாரிகிட்ட சொல்லுங்க.",
    stopped: "சரி, இனிமே இப்படி அழைப்பு வராது. இதனால உங்க கடனுக்கு எந்த பாதிப்பும் இல்ல.",
    bye: "நன்றி. வணக்கம்.",
  },
  kn: {
    greet: "ನಮಸ್ಕಾರ, ನಾನು ಸಖಿ, ಸಮ್ಝಾ ಸೇವೆಯಿಂದ.",
    private: "ಈಗ ನೀವು ಒಬ್ಬರೇ ಒಂದು ನಿಮಿಷ ಮಾತಾಡಬಹುದಾ? ಹೌದು ಅಂದ್ರೆ 1 ಒತ್ತಿ, ಆಮೇಲೆ ಅಂದ್ರೆ 2.",
    from: (l) => `ನಾನು ${l} ಕಡೆಯಿಂದ ಮಾತಾಡ್ತಿದ್ದೀನಿ. ಈ ಕರೆ ರೆಕಾರ್ಡ್ ಆಗುವುದಿಲ್ಲ; ನಿಮ್ಮ ಉತ್ತರ ಅರ್ಥ ಮಾಡಿಕೊಳ್ಳಲು ಮಾತ್ರ ನಿಮ್ಮ ಧ್ವನಿ.`,
    silenceBye: "ಪರವಾಗಿಲ್ಲ. ನಮಸ್ಕಾರ.",
    ask: (w) => `${w} ನಿಮ್ಮ ಕಂತು ಇದೆ. ಎಷ್ಟು ಕಟ್ಟಬೇಕು? ಮೊತ್ತ ಹೇಳಿ, ಅಥವಾ ನಂಬರ್ ಒತ್ತಿ ಹ್ಯಾಷ್ ಒತ್ತಿ.`,
    right: (e) => `ಹೌದು, ಸರಿಯಾಗಿ ಹೇಳಿದಿರಿ: ${e}.`,
    wrong: (s, e) => `ನೀವು ${s} ಅಂದಿರಿ. ಕಂತು ${e}.`,
    again: "ಅರ್ಥ ಆಗಲಿಲ್ಲ. ಮೊತ್ತವನ್ನು ಇನ್ನೊಮ್ಮೆ ಹೇಳಿ, ಅಥವಾ ನಂಬರ್ ಒತ್ತಿ.",
    tell: (e) => `ನಿಮ್ಮ ಕಂತು ${e}.`,
    late: (f, g) => (g ? `ನೆನಪಿಡಿ: ದಿನಾಂಕದ ನಂತರ ${g} ದಿನ ದಂಡ ಇಲ್ಲ; ಆಮೇಲೆ ${f} ದಂಡ.` : `ನೆನಪಿಡಿ: ತಡವಾದರೆ ${f} ದಂಡ.`),
    ready: "ಹಣ ಸಿದ್ಧವಾಗಿದೆಯಾ? ಹೌದಾದರೆ 1 ಒತ್ತಿ. ಹಣ ಇಲ್ಲದಿದ್ದರೆ 'ಹಣ ಇಲ್ಲ' ಅನ್ನಿ ಅಥವಾ 2 ಒತ್ತಿ. ಮುಂದೆ ಇಂಥ ಕರೆ ಬೇಡವಾದರೆ 9 ಒತ್ತಿ.",
    handoffAsk: "ನೀವು ಮಾತಾಡಬೇಕು ಅಂತ ಅಧಿಕಾರಿಗೆ ತಿಳಿಸಲಾ? ಹೌದಾದರೆ 1, ಇಲ್ಲದಿದ್ದರೆ 2.",
    handoffYes: "ಸರಿ, ಅಧಿಕಾರಿ ನಿಮಗೆ ಫೋನ್ ಮಾಡುತ್ತಾರೆ. ಇದು ಸಹಾಯಕ್ಕಾಗಿ, ವಸೂಲಿಗಾಗಿ ಅಲ್ಲ.",
    handoffNo: "ಸರಿ, ಏನೂ ಕಳಿಸಿಲ್ಲ. ದಿನಾಂಕಕ್ಕಿಂತ ಮೊದಲು ನೀವೇ ಅಧಿಕಾರಿಗೆ ತಿಳಿಸಿ.",
    stopped: "ಸರಿ, ಇನ್ನು ಇಂಥ ಕರೆ ಬರುವುದಿಲ್ಲ. ಇದರಿಂದ ನಿಮ್ಮ ಸಾಲಕ್ಕೆ ಯಾವ ತೊಂದರೆಯೂ ಇಲ್ಲ.",
    bye: "ಧನ್ಯವಾದ. ನಮಸ್ಕಾರ.",
  },
  en: {
    greet: "Hello, this is Sakhi, from the Samjha service.",
    private: "Can you talk on your own for a minute now? Press 1 for yes, or 2 for later.",
    from: (l) => `I'm calling for ${l}. This call is not recorded; your voice is only used to understand your answer.`,
    silenceBye: "No problem. Goodbye.",
    ask: (w) => `Your instalment is due ${w}. How much do you pay? Say the amount, or type it and press hash.`,
    right: (e) => `Yes, exactly right: ${e}.`,
    wrong: (s, e) => `You said ${s}. The instalment is ${e}.`,
    again: "I didn't catch that. Say the amount again, or type it.",
    tell: (e) => `Your instalment is ${e}.`,
    late: (f, g) => (g ? `Remember: no late fee for ${g} days after the date; after that, ${f}.` : `Remember: paying late costs ${f}.`),
    ready: "Is the money ready? If yes, press 1. If not, say \"no money\" or press 2. To get no more calls like this, press 9.",
    handoffAsk: "Shall I tell the officer you'd like to talk? Press 1 for yes, 2 for no.",
    handoffYes: "All right, the officer will call you. This is for help, not collections.",
    handoffNo: "All right, nothing was sent. Tell the officer yourself before the date.",
    stopped: "All right, no more calls like this. It does not affect your loan.",
    bye: "Thank you. Goodbye.",
  },
}

export const NATIVE_REVIEW_CALL: readonly CallLang[] = ["mr", "ta", "kn"]

const WHEN: Record<CallLang, [string, string, string, (d: number) => string]> = {
  hi: ["आज", "कल", "परसों", (d) => `${d} दिन बाद`],
  mr: ["आज", "उद्या", "परवा", (d) => `${d} दिवसांनी`],
  ta: ["இன்னைக்கு", "நாளைக்கு", "நாளன்னைக்கு", (d) => `${d} நாள்ல`],
  kn: ["ಇವತ್ತು", "ನಾಳೆ", "ನಾಡಿದ್ದು", (d) => `${d} ದಿನದಲ್ಲಿ`],
  en: ["today", "tomorrow", "the day after tomorrow", (d) => `in ${d} days`],
}
/** When the instalment is: today, tomorrow, the day after, or in N days. */
export const whenWord = (days: number, lang: CallLang) => (days <= 2 ? WHEN[lang][Math.max(0, days)] as string : WHEN[lang][3](days))

const say = (text: string, lang: CallLang): CallEffect => ({ kind: "say", text, lang })

export function startCall(ctx: CallCtx): { state: CallState; effects: CallEffect[] } {
  const L = CALL_LINES[ctx.lang]
  return {
    state: { step: "private", tries: 0, unclear: 0, outcome: null, heard: null, at: null },
    effects: [say(L.greet, ctx.lang), say(L.private, ctx.lang), { kind: "listen" }],
  }
}

export function callStep(s: CallState, ev: CallEvent, ctx: CallCtx): { state: CallState; effects: CallEffect[] } {
  const L = CALL_LINES[ctx.lang]
  const emi = rupees(ctx.loan.emi)
  const bye = (st: CallState, lines: string[]) => ({ state: { ...st, step: "done" as const }, effects: [...lines.map((l) => say(l, ctx.lang)), say(L.bye, ctx.lang), { kind: "hangup" as const }] })
  const toHandoff = (st: CallState) => ({ state: { ...st, step: "handoff" as const }, effects: [say(L.handoffAsk, ctx.lang), { kind: "listen" as const }] })
  // the amount, then (a fact she missed) the late-fee rule, then "is the money ready?"
  const toReady = (st: CallState, first: string) => {
    const lines = [first]
    if (ctx.weak.includes("lateFee")) lines.push(L.late(rupees(ctx.loan.lateFee), ctx.loan.graceDays ?? null))
    lines.push(L.ready)
    return { state: { ...st, step: "ready" as const }, effects: [...lines.map((l) => say(l, ctx.lang)), { kind: "listen" as const }] }
  }
  if (ev.type === "hangup" || s.step === "done") return { state: { ...s, step: "done" }, effects: [] }
  // before her yes, whoever picked up hears nothing about a loan: the call back's own lines
  const C = CALLBACK_LINES[ctx.lang]
  const alone = s.step !== "private" && s.step !== "later"
  const end = (st: CallState, text: string, before: CallEffect[] = []) => ({ state: { ...st, step: "done" as const }, effects: [...before, say(text, ctx.lang), { kind: "hangup" as const }] })
  // she wants no more of these calls: said at any point, or 9 on a menu (an amount is typed with #)
  const stop = (ev.type === "heard" && ev.alts.some(saysStopCalling)) || (ev.type === "keys" && s.step !== "ask" && ev.digits.startsWith("9"))
  if (stop) {
    const optOut: CallEffect = { kind: "optOut", request: { loanId: ctx.loan.id, callId: ctx.callId } }
    if (!alone) return end(s, C.stopped, [optOut])
    const out = bye(s, [L.stopped])
    return { state: out.state, effects: [optOut, ...out.effects] }
  }
  // the first question once more after a silence or an answer it can't place, then goodbye
  const unclear = (text: string) =>
    s.unclear < 1 ? { state: { ...s, unclear: s.unclear + 1 }, effects: [say(text, ctx.lang), { kind: "listen" as const }] } : end({ ...s, outcome: "silent" }, L.silenceBye)

  switch (s.step) {
    case "private": {
      const yes = yesOf(ev)
      if (yes === true) return { state: { ...s, step: "ask", unclear: 0 }, effects: [say(L.from(ctx.loan.lender), ctx.lang), say(L.ask(whenWord(ctx.daysToDue, ctx.lang)), ctx.lang), { kind: "listen" }] }
      if (yes === false) return { state: { ...s, step: "later", unclear: 0 }, effects: [say(C.later, ctx.lang), { kind: "listen" }] }
      return unclear(ev.type === "silence" ? L.private : C.again)
    }
    case "later": {
      const at = timeOf(ev, ctx.lang)
      if (at) return end({ ...s, outcome: "later", at }, C.laterOk(C.when[at]), [{ kind: "callBack", at }])
      return unclear(ev.type === "silence" ? C.later : C.againTime)
    }
    case "ask": {
      if (ev.type === "heard" && ev.alts.some(saysNoMoney)) return toHandoff(s)
      const value = ev.type === "heard" ? (pickFromAlternatives(ev.alts, ctx.lang)?.value ?? null) : ev.type === "keys" && /\d/.test(ev.digits) ? Number(ev.digits.replace(/\D/g, "")) : null
      if (value === null) {
        const tries = s.tries + 1
        if (tries < 2) return { state: { ...s, tries }, effects: [say(L.again, ctx.lang), { kind: "listen" }] }
        return toReady({ ...s, tries, outcome: "told" }, L.tell(emi))
      }
      const right = understood(gradeNumber("monthly", ctx.loan.emi, value))
      return toReady({ ...s, heard: value, outcome: right ? "right" : "wrong" }, right ? L.right(emi) : L.wrong(rupees(value), emi))
    }
    case "ready": {
      if (ev.type === "keys") return ev.digits.startsWith("2") ? toHandoff(s) : bye(s, [])
      if (ev.type === "heard" && (ev.alts.some(saysNoMoney) || ev.alts.map(yesNo).find((v) => v !== null) === false)) return toHandoff(s)
      return bye(s, [])
    }
    case "handoff": {
      const yes = ev.type === "keys" ? ev.digits.startsWith("1") : ev.type === "heard" ? ev.alts.map(yesNo).find((v) => v !== null) === true : false
      if (!yes) return bye(s, [L.handoffNo])
      const out = bye(s, [L.handoffYes])
      return { state: out.state, effects: [{ kind: "support", request: { loanId: ctx.loan.id, lang: ctx.lang, reason: "noMoney", sessionId: ctx.callId } }, ...out.effects] }
    }
  }
}
