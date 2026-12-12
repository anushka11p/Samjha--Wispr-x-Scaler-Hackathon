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
import { payStep, startPayCall, type PayCtx, type PayEffect, type PayState } from "./pay-call"
import { callbackStep, startCallback, type CallbackCtx, type CallbackEffect, type CallbackEvent, type CallbackState, type Redeem } from "./callback"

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

/** "पैसा दे दूँ?" on the reminder call (pay-call.ts), over a line. */
export async function runPayCall(line: CallLine, ctx: PayCtx, hooks: { onEffect?: (e: PayEffect) => void; onState?: (s: PayState) => void } = {}): Promise<PayState> {
  let { state, effects } = startPayCall(ctx)
  for (let turn = 0; turn < 20; turn++) {
    hooks.onState?.(state)
    let listen = false
    for (const e of effects) {
      hooks.onEffect?.(e)
      if (e.kind === "say") await line.say(e.text, e.lang)
      else if (e.kind === "listen") listen = true
      else if (e.kind === "hangup") {
        hooks.onState?.(state)
        line.hangup()
        return state
      }
    }
    if (!listen) break
    const ev = await line.listen()
    ;({ state, effects } = payStep(state, ev, ctx))
    if (ev.type === "hangup") break
  }
  hooks.onState?.(state)
  line.hangup()
  return state
}

/**
  The callback after her missed call (callback.ts), over a line. redeem asks Samjha's server about
  the six digits she typed (an error there is "offline"). When her session opens, the call isn't
  hung up: the check goes on over the same line, with the same machine as the browser.
*/
export async function runCallback(
  line: CallLine,
  ctx: CallbackCtx,
  hooks: { redeem: (digits: string) => Promise<Redeem>; onEffect?: (e: CallbackEffect) => void; onState?: (s: CallbackState) => void },
): Promise<CallbackState> {
  let { state, effects } = startCallback(ctx)
  for (let turn = 0; turn < 30; turn++) {
    hooks.onState?.(state)
    let listen = false
    let next: CallbackEvent | null = null
    for (const e of effects) {
      hooks.onEffect?.(e)
      if (e.kind === "say") await line.say(e.text, e.lang)
      else if (e.kind === "listen") listen = true
      else if (e.kind === "redeem") next = { type: "redeemed", r: await hooks.redeem(e.digits).catch((): Redeem => ({ result: "offline" })) }
      else if (e.kind === "begin") return state
      else if (e.kind === "hangup") {
        line.hangup()
        return state
      }
    }
    if (!next && !listen) break
    const ev: CallbackEvent = next ?? (await line.listen())
    ;({ state, effects } = callbackStep(state, ev, ctx))
    if (ev.type === "hangup") {
      hooks.onState?.(state)
      line.hangup()
      return state
    }
  }
  hooks.onState?.(state)
  line.hangup()
  return state
}
