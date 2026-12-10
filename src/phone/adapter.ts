/*
  The phone line, as an interface, so a call can be mocked. DESIGNED, NOT PRODUCTION: no telephony
  provider (Exotel, Ozonetel, Twilio-type) is connected. The call simulator (/#/call) and the tests
  are the only lines that exist.

  How a provider would plug in: it calls Samjha's server once per turn ("she picked up", "she said
  this" as audio, "she pressed these keys", "she hung up"). The server turns her audio into text
  with Sarvam Saaras, runs the same pure machine (reminder.ts) one step, and answers with what to
  say (Sarvam Bulbul audio) and whether to listen. The call's state travels with each turn.
*/
import { callStep, startCall, type CallCtx, type CallEffect, type CallEvent, type CallLang, type CallState } from "./reminder"

/** One live call, whatever carries it: a provider's webhook, the simulator, or a test. */
export interface CallLine {
  /** play a line to her, in her language */
  say(text: string, lang: CallLang): Promise<void>
  /** wait for her: what she said (as text), the keys she pressed, silence, or a hang-up */
  listen(): Promise<CallEvent>
  hangup(): void
}

/** What Samjha asks of a provider: ring her number, then send each turn to Samjha's webhook. */
export interface TelephonyAdapter {
  placeCall(to: { phone: string; callId: string }): Promise<{ accepted: boolean }>
}

/**
  One reminder call over a line, turn by turn. onEffect sees every effect (a support request is
  the caller's to send); onState sees each state, so a screen can follow the call.
*/
export async function runReminder(line: CallLine, ctx: CallCtx, hooks: { onEffect?: (e: CallEffect) => void; onState?: (s: CallState) => void } = {}): Promise<CallState> {
  let { state, effects } = startCall(ctx)
  for (let turn = 0; turn < 20; turn++) {
    hooks.onState?.(state)
    let listen = false
    for (const e of effects) {
      hooks.onEffect?.(e)
      if (e.kind === "say") await line.say(e.text, e.lang)
      else if (e.kind === "listen") listen = true
      else if (e.kind === "hangup") {
        line.hangup()
        return state
      }
    }
    if (!listen) break
    const ev = await line.listen()
    ;({ state, effects } = callStep(state, ev, ctx))
    if (ev.type === "hangup") break
  }
  hooks.onState?.(state)
  line.hangup()
  return state
}
