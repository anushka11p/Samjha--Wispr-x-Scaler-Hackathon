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
import type { Grade } from "./grade"

export type Via = "voice" | "picture" | "typed"

export type Attempt = {
  q: string // question id
  heard: string // what the recogniser wrote, verbatim
  value: number | boolean | null
  ok: boolean
  via: Via
  at: number // ms since session start
  ms: number // how long she took to answer
  /** exact / approx / incorrect / ambiguous: approximate is never stored as exact */
  grade?: Grade
}

export type FactRecord = {
  fact: FactId
  status: "pending" | "passed" | "help"
  tries: number
  attempts: Attempt[]
  /** times the answer couldn't be made out (speech, not her understanding) */
  unclear?: number
  /** she asked for the officer herself */
  askedOfficer?: boolean
  /** the officer explained this one in person before she said it back */
  helped?: boolean
  /** times she said "not sure" this round: the second time, the officer explains it */
  unsure?: number
}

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
  /** grace days after the due date, and the due day, when the officer entered them (signed only then, so older records keep their code) */
  grace?: number
  due?: number
}

export type Consent = { voice: boolean; keepAudio: boolean }

/**
  One fact in the sealed record. v3 keeps no transcript: what she said stays on the lender's
  server (and only with her consent), never in the QR code.
*/
export type SealedFact = {
  f: FactId
  ok: 0 | 1
  /** tries it took */
  n: number
  /** v2 only: the recogniser's words */
  heard?: string
  val: number | boolean | null
  via: Via
  /** v3: how close her accepted answer was */
  g?: "exact" | "approx"
  /** v3: the explanation was shown to her (1) */
  d?: 0 | 1
  /** v3: answers that couldn't be made out */
  u?: number
  /** v3: the officer explained it in person first (1) */
  h?: 0 | 1
}

export type SealedRecord = {
  v: 2 | 3
  /** v3: the session this record came from */
  sid?: string
  loan: LoanSnapshot
  /** v3: fingerprint of the Key Facts Statement that was explained (first 16 hex of its SHA-256) */
  kfs?: string
  /** first name only: her copy travels in a QR code */
  borrower: string
  lang: Lang
  /** at (v3): when she answered the consent question, epoch ms */
  consent: { voice: 0 | 1; keepAudio: 0 | 1; at?: number }
  started: number // epoch ms
  sealed: number
  facts: SealedFact[]
  /** FIREWALL: her life profile is never in the record the lender verifies (profile.ts) */
  profile?: never
  /** the scenario check, when it was the check (scenarios.ts): one entry per situation, no story, no kind of work */
  sc?: SealedScenario[]
}

/** One situation: Sarathi's light, the number it asked, her choice and her number (1 right, 0 not, null not asked), and both together. */
export type SealedScenario = { l: "green" | "amber" | "red"; f: FactId; c: 0 | 1 | null; n: 0 | 1 | null; ok: 0 | 1 }

function hex(buf: ArrayBuffer) {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

export async function sha256(text: string) {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))
}

const loanArr = (l: LoanSnapshot) => {
  const a: Array<string | number> = [l.id, l.lender, l.product, l.amount, l.fee, l.months, l.emi, l.late, l.fcPct, l.fcWithin, l.grievance]
  // grace days and the due day are signed when entered; a loan without them keeps the code it always had
  return l.grace !== undefined || l.due !== undefined ? [...a, l.grace ?? 0, l.due ?? 0] : a
}

/** The Key Facts Statement alone, canonical, for its fingerprint. */
export const canonicalLoan = (l: LoanSnapshot) => JSON.stringify(loanArr(l))
export const kfsFingerprint = async (l: LoanSnapshot) => (await sha256(canonicalLoan(l))).slice(0, 16)

/** Canonical JSON (fixed order) so the same record always gives the same code. */
export function canonical(r: SealedRecord) {
  const l = r.loan
  if (r.v === 3) {
    const v3: unknown[] = [
      3,
      r.sid ?? "",
      loanArr(l),
      r.kfs ?? "",
      r.borrower,
      r.lang,
      [r.consent.voice, r.consent.keepAudio, r.consent.at ?? 0],
      r.started,
      r.sealed,
      r.facts.map((f) => [f.f, f.ok, f.n, f.g ?? "", f.d ?? 0, f.u ?? 0, f.h ?? 0, f.val, f.via]),
    ]
    // the scenario check, when it was the check: a record without one keeps the code it always had
    if (r.sc) v3.push(r.sc.map((x) => [x.l, x.f, x.c ?? -1, x.n ?? -1, x.ok]))
    return JSON.stringify(v3)
  }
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
    ...(loan.graceDays !== undefined ? { grace: loan.graceDays } : {}),
    ...(loan.dueDay !== undefined ? { due: loan.dueDay } : {}),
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
    ...(s.grace !== undefined ? { graceDays: s.grace } : {}),
    ...(s.due !== undefined ? { dueDay: s.due } : {}),
  }
}

export type RecordMeta = { sid: string; kfs: string; consentAt: number | null; disclosed: FactId[] }

export function buildRecord(lang: Lang, started: number, facts: Record<FactId, FactRecord>, loan: Loan, consent: Consent, meta: RecordMeta, sealed = Date.now(), sc?: SealedScenario[]): SealedRecord {
  return {
    ...(sc?.length ? { sc } : {}),
    v: 3,
    sid: meta.sid,
    loan: snapshot(loan),
    kfs: meta.kfs,
    borrower: firstNameOf(loan.borrower.name),
    lang,
    consent: { voice: consent.voice ? 1 : 0, keepAudio: consent.keepAudio ? 1 : 0, at: meta.consentAt ?? 0 },
    started,
    sealed,
    facts: FACTS.map((f): SealedFact => {
      const rec = facts[f]
      const last = [...rec.attempts].reverse().find((a) => a.ok) ?? rec.attempts[rec.attempts.length - 1]
      return {
        f,
        ok: rec.status === "passed" ? 1 : 0,
        n: rec.tries,
        g: last?.ok ? (last.grade === "approx" ? "approx" : "exact") : undefined,
        d: meta.disclosed.includes(f) ? 1 : 0,
        u: rec.unclear ?? 0,
        h: rec.helped ? 1 : 0,
        val: last?.value ?? null,
        via: last?.via ?? "voice",
      }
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
    return o && o.r && (o.r.v === 2 || o.r.v === 3) && o.r.loan && Array.isArray(o.r.facts) && typeof o.h === "string" ? o : null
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
