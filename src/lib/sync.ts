/*
  Sending each session to the lender's server. If the phone is offline (or the app is running
  without a server, as on GitHub Pages), the session waits in an outbox on the phone and is sent
  the next time the app opens with a connection. Nothing is lost when the signal drops. One that
  Samjha's server refuses for good (say, a record that doesn't match its code) is set aside, so it
  can never hold up the sessions behind it.
*/
import { API } from "@/voice/cloud"
import type { FactId } from "./kfs"
import type { SealedRecord, Via } from "./record"
import type { ChecksPayload } from "./checks"
import type { CoverFact } from "./coverage"
import type { Rule } from "./scenarios"

export type SessionFact = {
  f: FactId
  tries: number
  firstTry: boolean
  passed: boolean
  /** how close the accepted answer was; approximate is never sent as exact */
  grade: "exact" | "approx" | null
  /** every graded attempt, in order */
  grades: Array<"exact" | "approx" | "incorrect">
  disclosed: boolean
  /** answers that couldn't be made out: speech recognition, tracked apart from understanding */
  unclear: number
  askedOfficer: boolean
  helped: boolean
  ms: number[]
  via: Via[]
}

/**
  One situation of the scenario check, as the lender sees it: Sarathi's light, the number it
  asked, and how she did; the loan facts it tested and those her answers showed (coverage.ts);
  the rule behind its number, the template version, and the review status of the language she
  heard it in, so a line later found wrong can be traced to the sessions that heard it.
  FIREWALL: never the story, the trouble or her kind of work (profile.ts).
*/
export type ScenarioPayload = {
  light: "green" | "amber" | "red"
  fact: FactId
  choiceOk: boolean
  numberOk: boolean | null
  ok: boolean
  ms: number
  tests: CoverFact[]
  shown: CoverFact[]
  rule: Rule
  v: number
  review: "team" | "drafted" | "reviewed"
}

/**
  Time and effort, measured apart (machine.ts FlowState.metrics): how long her profile and the
  check took, explanations said again, answers the microphone couldn't make out. Counts and
  durations only. null: not measured (a returning borrower skips the profile; a check that
  stopped partway has no check time).
*/
export type SessionMetrics = { profileMs: number | null; checkMs: number | null; repeats: number; micFails: number }

export type SessionPayload = {
  id: string
  loanId: string
  lender: string
  officer: string
  branch: string
  borrower: string
  lang: string
  voice: "sarvam" | "browser"
  consentVoice: boolean
  keepAudio: boolean
  /** ISO time she answered the consent question */
  consentAt: string | null
  /** fingerprint of the Key Facts Statement that was explained */
  kfs: string
  outcome: "sealed" | "handback" | "incomplete"
  started: number
  ended: number
  facts: SessionFact[]
  /** the checks that catch a "yes" without understanding: nothing about her money */
  checks?: ChecksPayload
  record?: SealedRecord
  hash?: string
  /** FIREWALL: her support data is never sent to the lender (domains.ts). These make code that tried not compile. */
  profile?: never
  sarathi?: never
  units?: never
  needs?: never
  /** what she asked Sakhi is hers too */
  asked?: never
  /** which check she did: the five questions, or situations from her life (older apps send neither) */
  mode?: "recall" | "scenario"
  scenarios?: ScenarioPayload[]
  /** older apps send none */
  metrics?: SessionMetrics
}

export type SignedReply = { id: string; signed: boolean; signature?: string; signedAt?: number; voucher?: string }

const OUTBOX = "samjha.outbox"

function readOutbox(): SessionPayload[] {
  try {
    return JSON.parse(localStorage.getItem(OUTBOX) ?? "[]")
  } catch {
    return []
  }
}
function writeOutbox(list: SessionPayload[]) {
  try {
    localStorage.setItem(OUTBOX, JSON.stringify(list.slice(-50)))
  } catch {
    /* private mode */
  }
}

/**
  How one send went. "refused": Samjha's server said no to this very item, with its own error (a
  4xx such as 422 hash_mismatch; 408 and 429 only mean "later"), so sending it again can never
  work. "later": no connection, a server error (5xx), 408 or 429, or an answer that isn't from
  Samjha's server (a static host such as GitHub Pages, a tunnel that is down): it waits for the next try.
*/
type Refused = { kind: "refused"; status: number; error: string }
type Sent = { kind: "ok"; res: Response } | Refused | { kind: "later" }

async function send(path: string, body: unknown): Promise<Sent> {
  try {
    const res = await fetch(`${API}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
    if (res.ok) return { kind: "ok", res }
    if (res.status < 400 || res.status >= 500 || res.status === 408 || res.status === 429) return { kind: "later" }
    const { error } = (await res.json()) as { error?: unknown }
    return typeof error === "string" ? { kind: "refused", status: res.status, error } : { kind: "later" }
  } catch {
    return { kind: "later" }
  }
}

const REJECTED = "samjha.rejected"
/**
  What Samjha's server refused is set apart, where it can't hold up an outbox: the last ten, each
  with the server's reason. Kept on this phone only, and never sent again.
*/
function setAside(kind: "session" | "support" | "tally", item: unknown, no: Refused) {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(REJECTED) ?? "[]")
    localStorage.setItem(REJECTED, JSON.stringify([...(Array.isArray(list) ? list : []), { kind, status: no.status, error: no.error, item }].slice(-10)))
  } catch {
    /* private mode */
  }
}

/** Send one session: the server's reply; "refused" if the server said no to it for good (it's set aside); null if it should wait for another try. */
async function post(p: SessionPayload): Promise<SignedReply | "refused" | null> {
  const s = await send("/sessions", p)
  if (s.kind === "refused") {
    setAside("session", p, s)
    return "refused"
  }
  if (s.kind === "later") return null
  try {
    return (await s.res.json()) as SignedReply
  } catch {
    return null
  }
}

/**
  Send now; if that fails (null), keep it in the outbox for later. "refused": the server said no to
  it for good, so it is set aside, never kept in the outbox, and will not be signed.
*/
export async function sendSession(p: SessionPayload): Promise<SignedReply | "refused" | null> {
  const reply = await post(p)
  const rest = readOutbox().filter((x) => x.id !== p.id)
  writeOutbox(reply === null ? [...rest, p] : rest)
  if (reply && reply !== "refused") void flushOutbox()
  return reply
}

let flushing = false
export async function flushOutbox() {
  if (flushing) return
  flushing = true
  try {
    for (const p of readOutbox()) {
      // not sent but worth another try: stop, and keep this one and those behind it, in order
      if ((await post(p)) === null) break
      // sent, or refused and set aside: either way it leaves, and the next one goes
      writeOutbox(readOutbox().filter((x) => x.id !== p.id))
    }
  } finally {
    flushing = false
  }
}

export const outboxCount = () => readOutbox().length

export type VerifyReply = { found: boolean; valid?: boolean; signedAt?: number; loanId?: string; lender?: string; officer?: string; voucher?: string }

export async function verifyWithLender(hash: string): Promise<VerifyReply | null> {
  try {
    const r = await fetch(`${API}/verify?hash=${encodeURIComponent(hash)}`, { cache: "no-store" })
    return r.ok ? ((await r.json()) as VerifyReply) : null
  } catch {
    return null
  }
}

// ---------------- Sarathi: a person calls her, with her yes ----------------

const SUPPORT_OUTBOX = "samjha.support"
type SupportAsk = { loanId: string; lang: string; reason: string; sessionId: string }

function readSupport(): SupportAsk[] {
  try {
    return JSON.parse(localStorage.getItem(SUPPORT_OUTBOX) ?? "[]")
  } catch {
    return []
  }
}
function writeSupport(list: SupportAsk[]) {
  try {
    localStorage.setItem(SUPPORT_OUTBOX, JSON.stringify(list.slice(-20)))
  } catch {
    /* private mode */
  }
}

/**
  Her yes on a red day goes to the lender's SUPPORT queue (never collections): who, in what
  language, and why. Never her cash, her spending or her income. Kept and sent again if offline;
  one the server refuses is set aside, never sent again.
*/
export async function sendSupport(ask: SupportAsk): Promise<boolean> {
  const pending = [...readSupport().filter((x) => !(x.sessionId === ask.sessionId && x.reason === ask.reason)), ask]
  const left: SupportAsk[] = []
  let sent = false
  for (const a of pending) {
    const s = await send("/support", a)
    if (s.kind === "later") left.push(a)
    else if (s.kind === "refused") setAside("support", a, s)
    else if (a === ask) sent = true
  }
  writeSupport(left)
  return sent
}

// ---------------- the lender's running totals by kind of work ----------------

const TALLY_OUTBOX = "samjha.tally"
/** sent only once this many are waiting, shuffled, so no one count can be matched to a session by its time */
export const TALLY_BATCH = 3

/**
  Kept on the phone until a batch is ready; then sent with no loan, no session and no time. Offline,
  they wait for the next batch; a batch the server refuses is set aside, never sent again.
*/
export async function queueTally(item: { archetype: string; sealed: boolean }) {
  let list: Array<{ archetype: string; sealed: boolean }> = []
  try {
    list = JSON.parse(localStorage.getItem(TALLY_OUTBOX) ?? "[]")
  } catch {
    list = []
  }
  list.push({ archetype: item.archetype, sealed: item.sealed })
  if (list.length >= TALLY_BATCH) {
    const items = [...list].sort(() => Math.random() - 0.5)
    const s = await send("/tally", { items })
    if (s.kind === "refused") setAside("tally", items, s)
    if (s.kind !== "later") list = []
  }
  try {
    localStorage.setItem(TALLY_OUTBOX, JSON.stringify(list.slice(-50)))
  } catch {
    /* private mode */
  }
}
