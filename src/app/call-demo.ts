/*
  The two-screen demo (/#/demo): her phone call, audio only, and the officer's app side by side,
  sharing one session. DESIGNED, NOT PRODUCTION: no phone call is placed; the call is played by
  this device, and production would run the same machine behind a telephony webhook (adapter.ts).

  These rules are pure so the page and the tests share them:
  - stageOf: what the officer's screen says. Where the call is (her loan explained, five of five;
    then asked back, question by question), never what she said: no amount, no right or wrong
    while it runs. At the end, sealed, or the facts to explain in
    person.
  - keyEvent: what a press on her phone's keypad means. 1 yes, 2 no (her consent, and a
    yes-or-no question); an amount typed and ended with #.
  - autoStep: on a call there is no screen to tap "next": her loan is told card after card on its
    own, but never over Samjha's voice or while she is answering.
*/
import type { FactId } from "@/lib/kfs"
import type { Event, FlowState } from "./machine"

export type DemoStage = "ready" | "calling" | "consent" | "story" | "questions" | "sealed" | "officer"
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
  if (["ask", "confirm", "pictures", "correct", "reexplain"].includes(s.phase)) {
    const n = Math.min(5, s.qIndex + 1)
    return { stage: "questions", label: `Asking it back in her words · question ${n} of 5` }
  }
  if (s.phase === "teachIntro") return { stage: "questions", label: "Asking it back in her words · question 1 of 5" }
  return { stage: "story", label: `Explaining her loan · ${s.disclosed.length} of 5 explained` }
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
    case "ask":
    case "pictures":
    case "reexplain": {
      // a yes-or-no question: 1 yes, 2 no (the words every language's reader takes)
      if (s.q?.kind === "yesno") return yes === null ? null : { type: "heard", alts: [yes ? "yes" : "no"], via: "typed", clip: null, auto: false }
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
