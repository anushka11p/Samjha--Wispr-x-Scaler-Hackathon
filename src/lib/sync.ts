/*
  Sending each session to the lender's server. If the phone is offline (or the app is running
  without a server, as on GitHub Pages), the session waits in an outbox on the phone and is sent
  the next time the app opens with a connection. Nothing is lost when the signal drops.
*/
import { API } from "@/voice/cloud"
import type { FactId } from "./kfs"
import type { SealedRecord, Via } from "./record"
import type { Intent } from "./ask"

export type SessionFact = { f: FactId; tries: number; firstTry: boolean; passed: boolean; ms: number[]; via: Via[] }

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
  outcome: "sealed" | "handback"
  started: number
  ended: number
  facts: SessionFact[]
  asked: Intent[]
  record?: SealedRecord
  hash?: string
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

async function post(p: SessionPayload): Promise<SignedReply | null> {
  try {
    const r = await fetch(`${API}/sessions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(p) })
    if (!r.ok) return null
    return (await r.json()) as SignedReply
  } catch {
    return null
  }
}

/** Send now; if that fails, keep it in the outbox for later. */
export async function sendSession(p: SessionPayload): Promise<SignedReply | null> {
  const reply = await post(p)
  const rest = readOutbox().filter((x) => x.id !== p.id)
  writeOutbox(reply ? rest : [...rest, p])
  if (reply) void flushOutbox()
  return reply
}

let flushing = false
export async function flushOutbox() {
  if (flushing) return
  flushing = true
  try {
    for (const p of readOutbox()) {
      const reply = await post(p)
      if (!reply) break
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
