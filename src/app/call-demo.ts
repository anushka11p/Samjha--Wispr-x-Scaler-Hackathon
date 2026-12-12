/*
  The two-screen demo (/#/demo): her phone call, audio only, and the officer's app side by side,
  sharing one session. DESIGNED, NOT PRODUCTION: no phone call is placed; the call is played by
  this device, and production would run the same machine behind a telephony webhook (adapter.ts).

  These rules are pure so the page and the tests share them:
  - stageOf: what the officer's screen says. Where the call is, never what she said: no amount,
    no choice, no right or wrong while it runs. At the end, sealed, or the facts to explain in
    person.
  - keyEvent: what a press on her phone's keypad means. 1 yes, 2 no; a situation's 1, 2 or 3;
    the money in hand, 1 or 2 in the order Sakhi said them; an amount typed and ended with #.
  - autoStep: on a call there is no screen to tap "next": her loan is told card after card on its
    own, but never over Samjha's voice or while she is answering.
*/
import type { FactId } from "@/lib/kfs"
import type { Event, FlowState } from "./machine"

export type DemoStage = "ready" | "calling" | "consent" | "story" | "situation" | "life" | "sealed" | "officer"
export type Stage = { stage: DemoStage; label: string }

const FACT_EN: Record<FactId, string> = {
  inHand: "money in hand",
  monthly: "the monthly instalment",
  total: "the total to pay back",
  lateFee: "the late fee",
  earlyPayoff: "paying early",
}

/** What the officer's screen says now. */
export function stageOf(s: FlowState): Stage {
  switch (s.phase) {
    case "officer":
      return { stage: "ready", label: "Ready to call" }
    case "handover":
      return { stage: "calling", label: "Ringing her phone" }
    case "consent":
    case "keep":
    case "alone":
      return { stage: "consent", label: "Asking if she can talk alone, and her yes" }
    case "sealed":
      return { stage: "sealed", label: "Understood · sealed" }
    case "handback": {
      const weak = (Object.keys(s.facts) as FactId[]).filter((f) => s.facts[f].status === "help")
      return { stage: "officer", label: `Explain in person: ${weak.length ? weak.map((f) => FACT_EN[f]).join(", ") : "her loan"}` }
    }
  }
  if (s.q?.life) return { stage: "life", label: "Money in hand, as a choice" }
  if (s.mode === "scenario" && (s.phase === "choose" || s.q?.scenario)) return { stage: "situation", label: `Situation ${Math.max(1, s.scen.list.length)} from her life` }
  if (s.mode === "scenario" && ["correct", "reexplain", "confirm", "pictures", "ask"].includes(s.phase) && s.scen.list.length) return { stage: "situation", label: `Situation ${s.scen.list.length} from her life` }
  return { stage: "story", label: `Telling her loan in her own money · ${s.disclosed.length} of 5 told` }
}

/** What a keypad press means now; null if it means nothing here (an amount without # yet). */
export function keyEvent(s: FlowState, keys: string): Event | null {
  const yes = keys === "1" ? true : keys === "2" ? false : null
  switch (s.phase) {
    case "consent":
      return yes === null ? null : { type: "consent", yes }
    case "alone":
      return yes === null ? null : { type: "alone", yes }
    case "keep":
      return yes === null ? null : { type: "keep", yes }
    case "confirm":
      return yes === null ? null : { type: "confirmTap", yes }
    case "choose": {
      const n = Number(keys)
      return n >= 1 && n <= 3 && /^\d$/.test(keys) ? { type: "choose", option: n - 1 } : null
    }
    case "ask":
    case "pictures":
    case "reexplain": {
      // the money in hand: 1 is the answer Sakhi said first, 2 the one she said second (variant 0: the full amount first)
      if (s.q?.life) {
        if (yes === null) return null
        const full = s.t.amount
        const less = s.t.inHand
        const said = s.q.variant === 0 ? [full, less] : [less, full]
        return { type: "heard", alts: [String(said[yes ? 0 : 1])], via: "typed", clip: null, auto: false }
      }
      if (!keys.endsWith("#")) return null
      const digits = keys.slice(0, -1)
      return /^\d+$/.test(digits) ? { type: "heard", alts: [digits], via: "typed", clip: null, auto: false } : null
    }
  }
  return null
}

/** Card after card on its own: only when Samjha has stopped speaking and isn't listening. */
export function autoStep(s: FlowState, v: { speaking: boolean; listening: boolean }): Event | null {
  if (v.speaking || v.listening) return null
  return s.phase === "explain" || s.phase === "intro" ? { type: "nextCard" } : null
}
