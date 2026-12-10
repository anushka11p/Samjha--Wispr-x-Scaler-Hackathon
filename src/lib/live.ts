/*
  The officer's console and her kiosk, linked by a six-character code (server/live.mjs).
  The kiosk sends where she is, never what she said; the console gets that status only.
*/
import { API } from "@/voice/cloud"
import type { FactId, Loan } from "./kfs"
import type { CoverFact } from "./coverage"
import type { Lang } from "./numbers"

export type LiveStatus = "waiting" | "inProgress" | "needsYou" | "passed" | "stopped"
export type LiveSettings = { handsFree: boolean; fastVoice: boolean; voiceEngine: "natural" | "phone"; speaker: string; recordAudio: boolean }
export type KioskLive = { code: string; loan: Loan; lang: Lang; settings: LiveSettings; status: LiveStatus; explained: number }
/** recap: at her seal, the facts required for everyone that no situation asked, for the officer to go over in person */
export type OfficerLive = { code: string; status: LiveStatus; facts: FactId[]; recap: CoverFact[]; explained: number; reason: string | null; updated: number }

async function call<T>(path: string, body?: unknown): Promise<T | null> {
  try {
    const r = await fetch(`${API}/live${path}`, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
    return r.ok ? ((await r.json()) as T) : null
  } catch {
    return null
  }
}

/** The officer starts a session for her screen: the code, or null if the server can't be reached. */
export const createLive = async (b: { loan: Loan; lang: Lang; settings: LiveSettings }) => (await call<{ code: string }>("", b))?.code ?? null
export const kioskLive = (code: string) => call<KioskLive>(`/${code}`)
export const officerLive = (code: string) => call<OfficerLive>(`/${code}/status`)
export const sendStatus = (code: string, st: { status: string; facts: FactId[]; recap: CoverFact[] }) => call<{ ok: boolean }>(`/${code}/status`, st)
export const sayExplained = (code: string) => call<OfficerLive>(`/${code}/explained`, {})
export const overrideLive = (code: string, reason: string) => call<OfficerLive>(`/${code}/override`, { reason })

/** Her screen's address: this app, at /#/b/CODE. */
export const kioskUrl = (code: string) => `${location.origin}${location.pathname}#/b/${code}`
