/*
  What she'd like explained again: borrower-support information, hers (domain B in domains.ts).

  One of three words for each of the five facts, from what the check saw:
    shown    she showed it, the first time, with no help
    again    she missed it once (even if she put it right), the officer explained it, she asked
             for the officer or wasn't sure, or she asked Sakhi about it after the seal
    notYet   the check never asked it

  A later reminder explains the "again" facts once more (phone/reminder.ts), and she can tap any
  fact to change its word. It is never a score, never a list of borrowers, and never an input to
  approval, pricing, eligibility or collections. It is kept only with her yes, in a store apart
  from the lender's records (server/learning.mjs), and only the key on her own phone opens it.
  Speech that couldn't be made out says nothing about her understanding, so it makes no need.
*/
import type { Intent } from "./ask"
import { FACTS, type FactId } from "./kfs"
import type { FactRecord } from "./record"

export type Need = "shown" | "again" | "notYet"
export const NEED_WORDS: readonly Need[] = ["shown", "again", "notYet"]
export type Needs = Record<FactId, Need>

/** What each question she can ask after the seal is about; a complaint is about no fact. */
export const INTENT_FACT: Partial<Record<Intent, FactId>> = { missPayment: "lateFee", repayEarly: "earlyPayoff", totalCost: "total", fee: "inHand" }

export function needsOf(facts: Record<FactId, FactRecord>, asked: readonly Intent[] = []): Needs {
  const wanted = new Set(asked.map((i) => INTENT_FACT[i]))
  const out = {} as Needs
  for (const f of FACTS) {
    const r = facts[f]
    const missed = r.attempts.some((a) => !a.ok)
    const helped = r.status === "help" || !!r.helped || !!r.askedOfficer || (r.unsure ?? 0) > 0
    out[f] = missed || helped || wanted.has(f) ? "again" : r.status === "passed" ? "shown" : "notYet"
  }
  return out
}

/** The facts a reminder explains again, in the cards' order. */
export const againOf = (n: Partial<Needs>): FactId[] => FACTS.filter((f) => n[f] === "again")

/** Her tap on a fact: "explain again" becomes "I understand it"; anything else, "explain again". */
export const nextNeed = (n: Need): Need => (n === "again" ? "shown" : "again")

/** Exactly the five facts, each with one of the three words, or nothing at all. */
export function cleanNeeds(v: unknown): Needs | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null
  const keys = Object.keys(v)
  if (keys.length !== FACTS.length || !FACTS.every((f) => keys.includes(f))) return null
  const o = v as Record<string, unknown>
  return FACTS.every((f) => NEED_WORDS.includes(o[f] as Need)) ? (Object.fromEntries(FACTS.map((f) => [f, o[f]])) as Needs) : null
}
