/*
  "पैसा दे दूँ?" (should I pay?) on the reminder call. After her yes to talking alone, she can ask
  Sakhi whether to pay now: the same fixed rule as Sarathi in the app (sarathi.ts), over her own
  numbers, one at a time, by voice or keypad, each said back. Never a model, never advice beyond
  her loan paper and the cash she names.

  - green or amber: what to do, and goodbye. Nothing is sent.
  - red: the late fee from her paper, and whether to tell the officer. Only her yes sends the
    support request (her loan, her language, the reason), never collections, and never a number
    she said. The officer sees a support card: call her to help.
  - not heard: the question once more, then goodbye.

  A pure machine like the reminder's (reminder.ts): payStep(state, event, ctx). Sakhi's questions
  and answers are the app's own Sarathi lines (scenario-lines.ts); the keypad hints and the
  officer question are the call's. Marathi, Tamil and Kannada are machine-drafted and need a native
  speaker's review.
*/
import { terms } from "@/lib/kfs"
import { pickFromAlternatives } from "@/lib/numbers"
import { yesNo } from "@/lib/intent"
import { saysNothing } from "@/lib/profile"
import { MAX_COMING_DAYS, MAX_DUE_DAYS, daysOf, decide, emptyDraft, sarathiNext, snapOf, sureOf, type Draft, type Light, type SarathiStep } from "@/lib/sarathi"
import { SCENARIO_LINES, sarathiLine, whenText } from "@/lib/scenario-lines"
import { rupees } from "@/lib/utils"
import { CALL_LINES, type CallCtx, type CallEvent, type CallLang } from "./reminder"

export const PAY_LANGS: CallLang[] = ["hi", "mr", "ta", "kn", "en"]
export type PayCtx = CallCtx
export type PayState = { step: SarathiStep | "handoff" | "done"; draft: Draft; light: Light | null; told: boolean | null; unclear: number }
export type PayEffect =
  | { kind: "say"; text: string; lang: CallLang }
  | { kind: "listen" }
  | { kind: "support"; request: { loanId: string; lang: CallLang; reason: "sarathi"; sessionId: string } }
  | { kind: "hangup" }

/** keypad hints on a call, where there are no tiles. Marathi, Tamil, Kannada: machine-drafted */
const KEYS: Record<CallLang, { amount: string; days: string; sure: string }> = {
  hi: { amount: "बोलिए, या नंबर दबाकर हैश दबाइए।", days: "दिन बोलिए, या नंबर दबाकर हैश दबाइए।", sure: "पक्का हो तो 1, पक्का नहीं तो 2 दबाइए।" },
  mr: { amount: "सांगा, किंवा नंबर दाबून हॅश दाबा.", days: "दिवस सांगा, किंवा नंबर दाबून हॅश दाबा.", sure: "नक्की असेल तर 1, नक्की नसेल तर 2 दाबा." },
  ta: { amount: "சொல்லுங்க, இல்ல நம்பர் அழுத்தி ஹாஷ் அழுத்துங்க.", days: "நாள் சொல்லுங்க, இல்ல நம்பர் அழுத்தி ஹாஷ் அழுத்துங்க.", sure: "நிச்சயம்னா 1, நிச்சயம் இல்லைனா 2 அழுத்துங்க." },
  kn: { amount: "ಹೇಳಿ, ಅಥವಾ ನಂಬರ್ ಒತ್ತಿ ಹ್ಯಾಶ್ ಒತ್ತಿ.", days: "ದಿನ ಹೇಳಿ, ಅಥವಾ ನಂಬರ್ ಒತ್ತಿ ಹ್ಯಾಶ್ ಒತ್ತಿ.", sure: "ಖಚಿತ ಅಂದ್ರೆ 1, ಖಚಿತ ಇಲ್ಲ ಅಂದ್ರೆ 2 ಒತ್ತಿ." },
  en: { amount: "Say it, or type the number and press hash.", days: "Say the days, or type the number and press hash.", sure: "Press 1 if it's sure, 2 if not." },
}

const DAYS: Partial<Record<SarathiStep, keyof Draft>> = { inDays: "incomingDaysAway", due: "daysToDue" }
const AMOUNT: Partial<Record<SarathiStep, keyof Draft>> = { cash: "cash", must: "mustSpend", incoming: "incoming" }

type Out = { state: PayState; effects: PayEffect[] }

/** The question for a step, with its keypad hint. */
function question(step: SarathiStep, lang: CallLang) {
  const S = SCENARIO_LINES[lang].sarathi
  const k = KEYS[lang]
  return `${S.ask[step]} ${step === "sure" ? k.sure : step in DAYS ? k.days : k.amount}`
}

/** The next number, or, with all of them, Sakhi's answer. */
function next(state: PayState, ctx: PayCtx, preface: string): Out {
  const say = (text: string): PayEffect => ({ kind: "say", text, lang: ctx.lang })
  const step = sarathiNext(state.draft)
  if (step) return { state: { ...state, step, unclear: 0 }, effects: [say(preface + question(step, ctx.lang)), { kind: "listen" }] }
  const t = terms(ctx.loan)
  const d = decide(t, snapOf(state.draft)!)
  const line = sarathiLine(d, t, ctx.lang, ctx.weak)
  if (d.light === "red") return { state: { ...state, step: "handoff", light: "red", unclear: 0 }, effects: [say(`${preface}${line} ${CALL_LINES[ctx.lang].handoffAsk}`), { kind: "listen" }] }
  return { state: { ...state, step: "done", light: d.light }, effects: [say(`${preface}${line} ${CALL_LINES[ctx.lang].bye}`), { kind: "hangup" }] }
}

export function startPayCall(ctx: PayCtx): Out {
  // the call is two days before her date: that one Sakhi already knows
  const state: PayState = { step: "cash", draft: emptyDraft(ctx.daysToDue), light: null, told: null, unclear: 0 }
  return next(state, ctx, SCENARIO_LINES[ctx.lang].sarathi.start + " ")
}

/** Not understood: the question once more, then goodbye. */
function again(state: PayState, ctx: PayCtx, ask: string): Out {
  if (state.unclear >= 1) return { state: { ...state, step: "done" }, effects: [{ kind: "say", text: CALL_LINES[ctx.lang].bye, lang: ctx.lang }, { kind: "hangup" }] }
  return { state: { ...state, unclear: state.unclear + 1 }, effects: [{ kind: "say", text: ask, lang: ctx.lang }, { kind: "listen" }] }
}

export function payStep(state: PayState, ev: CallEvent, ctx: PayCtx): Out {
  if (state.step === "done") return { state, effects: [] }
  if (ev.type === "hangup") return { state: { ...state, step: "done" }, effects: [] }
  const lang = ctx.lang
  const L = SCENARIO_LINES[lang]
  const alts = ev.type === "heard" ? ev.alts : []
  const pressed = ev.type === "keys" ? ev.digits.replace(/#/g, "") : ""

  if (state.step === "handoff") {
    const yes = pressed === "1" ? true : pressed === "2" ? false : (alts.map(yesNo).find((v) => v !== null) ?? null)
    if (yes === null) return again(state, ctx, CALL_LINES[lang].handoffAsk)
    const C = CALL_LINES[lang]
    const done: PayState = { ...state, step: "done", told: yes }
    const support: PayEffect[] = yes ? [{ kind: "support", request: { loanId: ctx.loan.id, lang, reason: "sarathi", sessionId: ctx.callId } }] : []
    return { state: done, effects: [...support, { kind: "say", text: `${yes ? C.handoffYes : C.handoffNo} ${C.bye}`, lang }, { kind: "hangup" }] }
  }

  const step = state.step
  const ask = question(step, lang)
  if (step === "sure") {
    const sure = pressed === "1" ? true : pressed === "2" ? false : (alts.map(sureOf).find((v) => v !== null) ?? null)
    if (sure === null) return again(state, ctx, ask)
    return next({ ...state, draft: { ...state.draft, sure } }, ctx, `${sure ? L.sarathi.ui.sure : L.sarathi.ui.notSure}${L.stop} `)
  }

  const days = DAYS[step]
  let v: number | null = null
  if (pressed && /^\d+$/.test(pressed)) v = Number(pressed)
  else if (days) v = alts.map((a) => daysOf(a, lang)).find((x) => x !== null) ?? null
  else {
    const hit = pickFromAlternatives(alts, lang, [])
    v = hit ? hit.value : alts.some((a) => saysNothing(a) || yesNo(a) === false) ? 0 : null
  }
  // not heard, or a number she can't mean: the same question again
  const most = step === "inDays" ? MAX_COMING_DAYS : step === "due" ? MAX_DUE_DAYS : Infinity
  if (v === null || !(v >= 0) || v > most) return again(state, ctx, ask)
  const key = (days ?? AMOUNT[step])!
  const said = days ? whenText(v, lang) : v === 0 ? L.sarathi.ui.none : rupees(v)
  return next({ ...state, draft: { ...state.draft, [key]: Math.round(v) } }, ctx, `${said}${L.stop} `)
}
