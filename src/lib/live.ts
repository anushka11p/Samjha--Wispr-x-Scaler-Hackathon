/*
  The officer's console and her kiosk, linked by a six-character code (server/live.mjs).
  The kiosk sends where she is, never what she said; the console gets that status only.
  Each side has its own key: the console's comes when it starts the session, her screen's when it
  first opens the code. The server refuses each side's actions without its key.
*/
import { API } from "@/voice/cloud"
import type { FactId, Loan } from "./kfs"
import type { CoverFact } from "./coverage"
import type { Lang } from "./numbers"
import type { Redeem } from "@/phone/callback"

export type LiveStatus = "waiting" | "inProgress" | "needsYou" | "passed" | "stopped"
export type LiveSettings = { handsFree: boolean; fastVoice: boolean; voiceEngine: "natural" | "phone"; speaker: string; recordAudio: boolean }
export type KioskLive = { code: string; loan: Loan; lang: Lang; settings: LiveSettings; status: LiveStatus; explained: number }
/** recap: at her seal, the facts required for everyone that no situation asked, for the officer to go over in person; byPhone: her callback opened the code, not a screen here */
export type OfficerLive = { code: string; status: LiveStatus; facts: FactId[]; recap: CoverFact[]; opened: boolean; byPhone: boolean; explained: number; reason: string | null; updated: number }
/** The console's session: the code to give her, and the console's own key. */
export type OfficerSession = { code: string; officerKey: string }

async function send<T>(path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; data: T | null }> {
  try {
    const r = await fetch(
      `${API}/live${path}`,
      body === undefined ? { cache: "no-store", headers } : { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) },
    )
    return { status: r.status, data: r.ok ? ((await r.json()) as T) : null }
  } catch {
    return { status: 0, data: null }
  }
}
const call = async <T,>(path: string, body?: unknown, headers?: Record<string, string>) => (await send<T>(path, body, headers)).data
const asOfficer = (key: string) => ({ "x-officer-key": key })
const asKiosk = (key: string) => ({ "x-kiosk-key": key })

/** The officer starts a session for her screen: the code and the console's key, or null if the server can't be reached. */
export const createLive = (b: { loan: Loan; lang: Lang; settings: LiveSettings }) => call<OfficerSession>("", b)
/**
  What asking after a code heard: its news; gone (it closed, or isn't this side's: the server
  answers both the same), so stop asking; or no answer from the server, so ask again.
*/
export type Heard<T> = { kind: "ok"; live: T } | { kind: "gone" } | { kind: "offline" }
const heard = <T,>(r: { status: number; data: T | null }): Heard<T> => (r.data ? { kind: "ok", live: r.data } : r.status === 404 ? { kind: "gone" } : { kind: "offline" })

export const officerLive = async (code: string, key: string) => heard(await send<OfficerLive>(`/${code}/status`, undefined, asOfficer(key)))
export const sayExplained = (code: string, key: string) => call<OfficerLive>(`/${code}/explained`, {}, asOfficer(key))
export const overrideLive = (code: string, reason: string, key: string) => call<OfficerLive>(`/${code}/override`, { reason }, asOfficer(key))
/** Six digits for her callback, made before any screen has opened the code (server/phone-line.mjs); null if a screen has, or no answer. */
export const phoneDigits = (code: string, key: string) => call<{ digits: string; expires: number }>(`/${code}/phone`, {}, asOfficer(key))

/** A callback types her six digits (phone/callback.ts): the server's answer for this call; offline if it can't be asked. */
export async function redeemDigits(callId: string, digits: string): Promise<Redeem> {
  try {
    const r = await fetch(`${API}/phone/redeem`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ callId, digits }) })
    const b = (await r.json().catch(() => null)) as { result?: string; code?: string; key?: string } | null
    if (r.ok && b?.result === "ok" && b.code && b.key) return { result: "ok", code: b.code, key: b.key }
    if (b?.result === "none" || b?.result === "used" || b?.result === "expired" || b?.result === "locked") return { result: b.result }
    return { result: "offline" }
  } catch {
    return { result: "offline" }
  }
}

/**
  Her screen opens the code: the first time it gets the loan and its key; with that key (after a
  reload) it opens again. Otherwise why not: no such code, another screen has it, too many tries
  from here, or no server.
*/
export type KioskOpen = { kind: "open"; live: KioskLive; key: string } | { kind: "missing" | "taken" | "limited" | "offline" }
export async function openKiosk(code: string, key: string | null): Promise<KioskOpen> {
  const r = await send<KioskLive & { kioskKey: string }>(`/${code}/claim`, {}, key ? asKiosk(key) : {})
  if (r.data) {
    const { kioskKey, ...live } = r.data
    return { kind: "open", live, key: kioskKey }
  }
  return { kind: r.status === 404 ? "missing" : r.status === 409 ? "taken" : r.status === 429 ? "limited" : "offline" }
}
export const kioskLive = async (code: string, key: string) => heard(await send<KioskLive>(`/${code}`, undefined, asKiosk(key)))
export const sendStatus = (code: string, st: { status: string; facts: FactId[]; recap: CoverFact[] }, key: string) => call<{ ok: boolean }>(`/${code}/status`, st, asKiosk(key))

/**
  Asks now, then `ms` after each answer, until an answer says stop (false) or the screen stops it
  (the function it returns). One ask at a time: a slow server never gets a queue of them.
*/
export function poll(ms: number, ask: () => Promise<boolean>): () => void {
  let on = true
  let t: ReturnType<typeof setTimeout> | undefined
  const run = async () => {
    let again = true
    try {
      again = await ask()
    } catch {
      // one answer that went wrong doesn't end the watching
    }
    if (on && again) t = setTimeout(run, ms)
  }
  void run()
  return () => {
    on = false
    clearTimeout(t)
  }
}

/** Her screen's address: this app, at /#/b/CODE. */
/** Where a screen keeps its key for a code, in this tab only (KioskPage; a callback hands its key over here). */
export const kioskKeyName = (code: string) => `samjha.kiosk.${code}`

export const kioskUrl = (code: string) => `${location.origin}${location.pathname}#/b/${code}`
