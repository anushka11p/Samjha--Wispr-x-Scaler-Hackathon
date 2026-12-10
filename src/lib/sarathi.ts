/*
  Samjha Sarathi: "samjha, paisa de doon?" (should I pay?). A fixed rule over her own numbers,
  never a model, and never advice beyond her loan's own terms and the cash she names.

    free = cash + incoming − mustSpend      essentials (food, medicine, school) always come first
    gap  = instalment − free

    green  what is in hand after essentials covers the instalment, or money arriving by the due
           date does: pay, and this much is left
    amber  short on the due date, but enough arrives inside the KFS grace days: wait, and pay
           when it comes, with no late fee. No grace days entered means none, so no amber
    red    short, and nothing enough arrives before the grace days end: the late fee from her
           KFS, and a call to the officer BEFORE the due date

  The same rule decides the right answer in the scenario check (scenarios.ts), so what she is
  tested on before signing is exactly what Sarathi helps her with after.
*/
import type { FactId, Terms } from "./kfs"
import { extractNumbers, type Lang } from "./numbers"
import { hit, type Keys } from "./keys"

export type Light = "green" | "amber" | "red"

/** Her money right now, in her words: days are counted from today. */
export type Snapshot = {
  cash: number
  /** money she expects (milk money, wages, a harvest), and in how many days */
  incoming: number
  incomingDaysAway: number
  /** essentials that cannot wait: food, medicine, school */
  mustSpend: number
  daysToDue: number
}

export type Decision = {
  light: Light
  /** cash + incoming − essentials */
  free: number
  /** instalment − free: above zero, she is short even with what comes */
  gap: number
  /** green: what is left after paying */
  left: number | null
  /** green or amber: the day (from today) she can pay; 0 is today */
  payOnDay: number | null
  /** amber: how many days after the due date the money comes (inside the grace days) */
  afterDue: number | null
  /** red: what paying after the grace days costs, from her KFS */
  lateCost: number
  /** red: tell the officer before the due date */
  callOfficer: boolean
}

export function decide(t: Pick<Terms, "emi" | "lateFee" | "grace">, s: Snapshot): Decision {
  const nowFree = s.cash - s.mustSpend
  const free = nowFree + s.incoming
  const base = { free, gap: t.emi - free }
  if (nowFree >= t.emi) return { ...base, light: "green", left: nowFree - t.emi, payOnDay: 0, afterDue: null, lateCost: 0, callOfficer: false }
  const comes = s.incoming > 0 && free >= t.emi
  if (comes && s.incomingDaysAway <= s.daysToDue) return { ...base, light: "green", left: free - t.emi, payOnDay: s.incomingDaysAway, afterDue: null, lateCost: 0, callOfficer: false }
  if (comes && t.grace > 0 && s.incomingDaysAway <= s.daysToDue + t.grace)
    return { ...base, light: "amber", left: free - t.emi, payOnDay: s.incomingDaysAway, afterDue: s.incomingDaysAway - s.daysToDue, lateCost: 0, callOfficer: false }
  return { ...base, light: "red", left: null, payOnDay: null, afterDue: null, lateCost: t.lateFee, callOfficer: true }
}

// ---------------- asking her: "paisa de doon?" ----------------

/** Her numbers so far, as she says them; null is not asked yet. */
export type Draft = { cash: number | null; mustSpend: number | null; incoming: number | null; incomingDaysAway: number | null; daysToDue: number | null }
export type SarathiStep = "cash" | "must" | "incoming" | "inDays" | "due"
export const emptyDraft = (daysToDue: number | null = null): Draft => ({ cash: null, mustSpend: null, incoming: null, incomingDaysAway: null, daysToDue })

/** The next thing to ask, one number at a time; null when decide() has all it needs. */
export function sarathiNext(d: Draft): SarathiStep | null {
  if (d.cash === null) return "cash"
  if (d.mustSpend === null) return "must"
  if (d.incoming === null) return "incoming"
  if (d.incoming > 0 && d.incomingDaysAway === null) return "inDays"
  if (d.daysToDue === null) return "due"
  return null
}

export function snapOf(d: Draft): Snapshot | null {
  if (sarathiNext(d) !== null) return null
  const incoming = d.incoming as number
  return { cash: d.cash as number, mustSpend: d.mustSpend as number, incoming, incomingDaysAway: incoming > 0 ? (d.incomingDaysAway as number) : 0, daysToDue: d.daysToDue as number }
}

/** Days from today to the instalment's day of the month (the officer's due day); 0 is today. */
export function daysToDueDay(dueDay: number, now: number): number {
  const d = new Date(now)
  const y = d.getFullYear()
  const m = d.getMonth()
  const today = d.getDate()
  const inMonth = (mm: number) => new Date(y, mm + 1, 0).getDate()
  const thisDue = Math.min(dueDay, inMonth(m))
  if (thisDue >= today) return thisDue - today
  return inMonth(m) - today + Math.min(dueDay, inMonth(m + 1))
}

const TODAY: Keys = { words: ["आज", "aaj", "आजच", "இன்று", "இன்னைக்கு", "இன்றைக்கு", "ಇಂದು", "ಇವತ್ತು", "today"] }
const TOMORROW: Keys = { words: ["कल", "kal", "उद्या", "நாளை", "நாளைக்கு", "ನಾಳೆ", "tomorrow"] }
const DAY_AFTER: Keys = { words: ["परसों", "परसो", "parson", "parso", "परवा", "நாளன்னைக்கு", "ನಾಡಿದ್ದು"], parts: ["நாளை மறுநாள்", "day after tomorrow"] }
// not "हप्ता": in Marathi that is the instalment
const WEEK: Keys = { parts: ["हफ़्त", "हफ्त", "सप्ताह", "hafte", "hafta", "आठवड", "வாரம்", "வாரத்", "ವಾರ", "week"] }
const MONTH: Keys = { parts: ["महीन", "महिन", "mahine", "mahina", "மாசம்", "மாசத்", "மாதம்", "மாதத்", "ತಿಂಗಳ", "month"] }

/**
  When the money comes, or when the instalment is due, in her words: "do din mein", "kal",
  "ek hafte mein". null when she named no day ("kuch din mein", "pata nahi"). Of two numbers the
  later is taken ("2-3 din": 3), so a guess never makes Sarathi say "pay" too early; an amount said
  with it ("10 din mein 3000") is not a number of days.
*/
export function daysOf(text: string, lang: Lang): number | null {
  const ns = extractNumbers(text, lang).filter((n) => !n.currency && n.value <= 400).map((n) => n.value)
  const n = ns.length ? Math.max(...ns) : null
  if (hit(text, WEEK)) return (n ?? 1) * 7
  if (hit(text, MONTH)) return (n ?? 1) * 30
  if (n !== null) return n
  if (hit(text, DAY_AFTER)) return 2
  if (hit(text, TOMORROW)) return 1
  if (hit(text, TODAY)) return 0
  return null
}

/**
  The facts she tripped on in the check: a wrong answer at least once, or the officer explained it.
  Taken from her answers as the session already holds them, so nothing new is stored about her.
  Sarathi says these rules again whenever it answers her.
*/
export function weakFacts(list: Array<{ fact: FactId; misses: number; help?: boolean }>): FactId[] {
  return list.filter((f) => f.misses > 0 || !!f.help).map((f) => f.fact)
}
