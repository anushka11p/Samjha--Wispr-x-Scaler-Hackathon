/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Loan } from "@/lib/kfs"
export type LiveStatus = "waiting" | "inProgress" | "needsYou" | "passed" | "stopped"
export type LiveSettings = { handsFree: boolean; fastVoice: boolean; voiceEngine: "natural" | "phone"; speaker: string; recordAudio: boolean }
export type Live = { code: string; loan: Loan; lang: string; settings: LiveSettings; status: LiveStatus; facts: string[]; recap: string[]; explained: number; reason: string | null; created: number; updated: number }
export type Override = { id: string; code: string; loanId: string; officer: string; branch?: string; lang: string; reason: string; at: number; status: LiveStatus; facts: string[]; sample?: boolean }
export const LIVE_TTL: number
export const CODE_CHARS: string
export const LIVE_STATUSES: LiveStatus[]
export function newCode(taken: Set<string>, rnd?: () => number): string
export function createLive(body: any, code: string, now?: number): Live | null
export function liveForKiosk(l: Live): { code: string; loan: Loan; lang: string; settings: LiveSettings; status: LiveStatus; explained: number }
export function liveForOfficer(l: Live): { code: string; status: LiveStatus; facts: string[]; recap: string[]; explained: number; reason: string | null; updated: number }
export function applyStatus(l: Live, b: any, now?: number): Live
export function explained(l: Live, now?: number): Live
export function normalizeOverride(l: Live, b: any, now?: number): { flag: Override; stopped: Live } | null
export function pruneLive(m: Map<string, Live>, now?: number): Map<string, Live>
