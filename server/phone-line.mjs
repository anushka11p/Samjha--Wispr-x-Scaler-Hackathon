/*
  The six digits that link a callback to the officer's session (src/phone/callback.ts). Her officer
  makes them on the console before any screen has opened the session's code; she types them on her
  phone's keypad during the call Samjha places after her missed call.

  - They link; they don't identify. Like the kiosk's code, they say which session, not who she is:
    that stays the officer's check at the branch.
  - Short-lived and single-use: ten minutes from when they're made, and once a call opens them they
    are spent. The same digits, from that call or another, never open the session again.
  - Bound to that call: opening them makes the call the session's one screen (live.mjs claimKiosk),
    so only the call's key sends where she is, and a later turn must carry the call's id (callOk).
    Another call, or a screen at the branch, is refused.
  - Guessing is limited: three wrong tries end a call, and twenty wrong from one address in ten
    minutes stop it trying (live.mjs limited). A telephony provider would add a limit per calling
    number; none is connected.
  - Held in memory with the live session, never written to disk.
*/
import crypto from "node:crypto"
import { claimKiosk, keyOk } from "./live.mjs"

export const PHONE_TTL = 10 * 60 * 1000
export const PHONE_TRIES = 3
const DIGITS_RE = /^[0-9]{6}$/
const CALL_RE = /^[A-Za-z0-9_-]{8,64}$/

/** A provider's id for one call: letters, digits, - and _, 8 to 64 of them. */
export const isCallId = (x) => typeof x === "string" && CALL_RE.test(x)

/** Six digits that no live session's phone code has. */
export function newDigits(taken, pick = () => crypto.randomInt(0, 1_000_000)) {
  for (;;) {
    const d = String(pick()).padStart(6, "0")
    if (DIGITS_RE.test(d) && !taken.has(d)) return d
  }
}

/** The digits for a session still waiting, before any screen opened it; made again, they replace the old ones. */
export function issuePhone(l, digits, now = Date.now()) {
  if (!l || l.kioskKey || l.status !== "waiting") return null
  return { ...l, phone: { digits, expires: now + PHONE_TTL, used: null, call: null }, updated: now }
}

/**
  A call types the digits. ok: the session opens for this call alone, which gets its screen's key.
  used: a call has opened them already. expired: past ten minutes. none: not this session's digits.
*/
export function redeemPhone(l, digits, callId, now = Date.now()) {
  const p = l?.phone
  if (!p || typeof digits !== "string" || !DIGITS_RE.test(digits) || !keyOk(p.digits, digits)) return { result: "none" }
  if (p.used !== null) return { result: "used" }
  if (now > p.expires) return { result: "expired" }
  if (!isCallId(callId)) return { result: "none" }
  const c = claimKiosk(l, undefined, now)
  if (!c) return { result: "used" }
  return { result: "ok", key: c.key, l: { ...c.l, phone: { ...p, used: now, call: callId } } }
}

/** A later turn of the call: only the call that opened the session. */
export const callOk = (l, callId) => !!l?.phone?.call && keyOk(l.phone.call, callId)

/** The live session whose phone digits these are: all six, compared in constant time. */
export function findPhone(lives, digits) {
  if (typeof digits !== "string" || !DIGITS_RE.test(digits)) return null
  for (const l of lives) if (l.phone && keyOk(l.phone.digits, digits)) return l
  return null
}
