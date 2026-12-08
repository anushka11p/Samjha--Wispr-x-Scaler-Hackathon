/*
  The "Samjha" record: the loan's own numbers, what she was told, what she said back, her
  consent, and when. It carries a SHA-256 integrity code, so any later edit to the record
  changes the code, and it travels to her phone inside a QR link, so she needs no account to open it.

  Honest limits: the code proves the copy and the lender's record are the same record. It
  doesn't prove who made it; anyone holding a record can compute a code. So the lender's
  server also signs the code (server/index.mjs), and her copy shows "verified by lender".
*/
import { FACTS, firstNameOf, type FactId, type Loan } from "./kfs"
import type { Lang } from "./numbers"

export type Via = "voice" | "picture" | "typed"

export type Attempt = {
  q: string // question id
  heard: string // what the recogniser wrote, verbatim
  value: number | boolean | null
  ok: boolean
  via: Via
  at: number // ms since session start
  ms: number // how long she took to answer
}

export type FactRecord = { fact: FactId; status: "pending" | "passed" | "help"; tries: number; attempts: Attempt[] }

/** The Key Facts Statement as it was explained to her: enough to rebuild every sentence. */
export type LoanSnapshot = {
  id: string
  lender: string
  product: string
  amount: number
  fee: number
  months: number
  emi: number
  late: number
  fcPct: number
  fcWithin: number
  grievance: string
}

export type Consent = { voice: boolean; keepAudio: boolean }

export type SealedRecord = {
  v: 2
  loan: LoanSnapshot
  /** first name only: her copy travels in a QR code */
  borrower: string
  lang: Lang
  consent: { voice: 0 | 1; keepAudio: 0 | 1 }
  started: number // epoch ms
  sealed: number
  facts: Array<{ f: FactId; ok: 0 | 1; n: number; heard: string; val: number | boolean | null; via: Via }>
}

function hex(buf: ArrayBuffer) {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

export async function sha256(text: string) {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))
}

/** Canonical JSON (fixed order) so the same record always gives the same code. */
export function canonical(r: SealedRecord) {
  const l = r.loan
  return JSON.stringify([
    r.v,
    [l.id, l.lender, l.product, l.amount, l.fee, l.months, l.emi, l.late, l.fcPct, l.fcWithin, l.grievance],
    r.borrower,
    r.lang,
    [r.consent.voice, r.consent.keepAudio],
    r.started,
    r.sealed,
    r.facts.map((f) => [f.f, f.ok, f.n, f.heard, f.val, f.via]),
  ])
}

export const sealCode = (hash: string) => "SMJ-" + hash.slice(0, 12).toUpperCase().replace(/(.{4})(?=.)/g, "$1-")

export function snapshot(loan: Loan): LoanSnapshot {
  return {
    id: loan.id,
    lender: loan.lender,
    product: loan.product,
    amount: loan.amount,
    fee: loan.processingFee,
    months: loan.months,
    emi: loan.emi,
    late: loan.lateFee,
    fcPct: loan.foreclosure.pct,
    fcWithin: loan.foreclosure.withinMonths,
    grievance: loan.grievance,
  }
}

/** Back from the record to a loan, so her copy is rebuilt from the record alone. */
export function loanFromRecord(r: SealedRecord): Loan {
  const s = r.loan
  return {
    id: s.id,
    lender: s.lender,
    product: s.product,
    borrower: { name: r.borrower, place: "" },
    officer: "",
    amount: s.amount,
    processingFee: s.fee,
    months: s.months,
    emi: s.emi,
    lateFee: s.late,
    foreclosure: { pct: s.fcPct, withinMonths: s.fcWithin },
    grievance: s.grievance,
  }
}

export function buildRecord(lang: Lang, started: number, facts: Record<FactId, FactRecord>, loan: Loan, consent: Consent, sealed = Date.now()): SealedRecord {
  return {
    v: 2,
    loan: snapshot(loan),
    borrower: firstNameOf(loan.borrower.name),
    lang,
    consent: { voice: consent.voice ? 1 : 0, keepAudio: consent.keepAudio ? 1 : 0 },
    started,
    sealed,
    facts: FACTS.map((f) => {
      const rec = facts[f]
      const last = [...rec.attempts].reverse().find((a) => a.ok) ?? rec.attempts[rec.attempts.length - 1]
      return { f, ok: rec.status === "passed" ? 1 : 0, n: rec.tries, heard: last?.heard ?? "", val: last?.value ?? null, via: last?.via ?? "voice" }
    }),
  }
}

// ---- the link inside the QR code ----

const b64url = (s: string) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
const unb64url = (s: string) => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/"))))

export function encodeCopy(r: SealedRecord, hash: string) {
  return b64url(JSON.stringify({ r, h: hash }))
}

export function decodeCopy(data: string): { r: SealedRecord; h: string } | null {
  try {
    const o = JSON.parse(unb64url(data))
    return o && o.r && o.r.v === 2 && o.r.loan && Array.isArray(o.r.facts) && typeof o.h === "string" ? o : null
  } catch {
    return null
  }
}

export async function verify(r: SealedRecord, hash: string) {
  return (await sha256(canonical(r))) === hash
}

/** The public site: the Android app's own pages live at http://localhost, which no other phone can open. */
export const PUBLIC_SITE = "https://anushka11p.github.io/Samjha--Wispr-x-Scaler-Hackathon/"

export function copyUrl(data: string) {
  const native = typeof window !== "undefined" && !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
  const base = native ? PUBLIC_SITE : location.href.split("#")[0]
  return `${base}#/copy?d=${data}`
}
