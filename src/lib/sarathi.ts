/*
  Samjha Sarathi: "samjha, paisa de doon?" (should I pay?). A fixed rule over her own numbers,
  never a model, and never advice beyond her loan's own terms and the cash she names. Not a
  financial adviser, not collections: it reads her loan paper against what she tells it.

    free = cash − essentials + money she is SURE comes by the due date
           essentials (food, medicine, school) always come first; money she isn't sure of, or
           that comes after the date, is never counted as hers yet
    gap  = instalment − free

    green  what is in hand after essentials covers the instalment (pay, and this much is left),
           or money she is sure of arrives by the due date (pay when it comes)
    amber  short on the due date, but money she is sure of arrives inside the grace days her
           loan paper STATES: pay when it comes, with no late fee. Not stated, or none: no amber
    red    short, and nothing she is sure of arrives in time: the late fee from her paper, and
           the officer before the due date, only with her yes

  What it can't confirm, it says rather than guess (Decision.unsure): money she isn't sure of
  that would have changed the answer; grace days her paper doesn't state, when the money comes
  just after the due date; no late fee on her paper; a number that can't be right (no light).

  The same rule decides the right answer in the scenario check (scenarios.ts), so what she is
  tested on before signing is exactly what Sarathi helps her with after.
*/
import type { FactId, Terms } from "./kfs"
import { extractNumbers, type Lang } from "./numbers"
import { hit, type Keys } from "./keys"
import { saysDontKnow, yesNo } from "./intent"

export type Light = "green" | "amber" | "red"

/** Her money right now, in her words: days are counted from today. */
export type Snapshot = {
  cash: number
  /** money she expects (milk money, wages, a harvest) after her work's own costs, and in how many days */
  incoming: number
  incomingDaysAway: number
  /** she says that money will surely come; money she isn't sure of is never counted (false when none is coming) */
  sure: boolean
  /** essentials that cannot wait: food, medicine, school */
  mustSpend: number
  daysToDue: number
}

/**
  What Sarathi can't confirm, said instead of a confident light:
  input    a number that can't be right (below zero, not a number, a due date months away): no light
  emi      no instalment on her loan paper: no light
  income   she isn't sure the money comes, and counting it would have changed the answer: not counted
  grace    her paper doesn't say whether there are grace days, and the money comes just after the
           due date: whether paying then costs the late fee can't be confirmed
  lateFee  no late fee on her paper: what paying late costs can't be said
*/
export type Unsure = "input" | "emi" | "income" | "grace" | "lateFee"

export type Decision = {
  /** null: no light at all, only a request to change a number or ask the officer (see unsure) */
  light: Light | null
  /** cash − essentials + money she is sure comes by the due date */
  free: number
  /** instalment − free: above zero, she is short on the due date */
  gap: number
  /** green: what is left after paying */
  left: number | null
  /** green or amber: the day (from today) she can pay; 0 is today */
  payOnDay: number | null
  /** amber: how many days after the due date the money comes (inside the grace days) */
  afterDue: number | null
  /** red: what paying after the grace days costs, from her KFS */
  lateCost: number
  /** red: offer the officer before the due date (only her yes tells them) */
  callOfficer: boolean
  /** money she expects that isn't in `free`: it comes after the due date, or she isn't sure of it */
  notCounted: number
  unsure: Unsure[]
}

/** The furthest an answer can be: the next instalment of a monthly loan, and money she expects. */
export const MAX_DUE_DAYS = 62
export const MAX_COMING_DAYS = 366
const MAX_AMOUNT = 10_000_000
const amountOk = (v: number) => Number.isFinite(v) && v >= 0 && v <= MAX_AMOUNT
const dayOk = (v: number, most: number) => Number.isInteger(v) && v >= 0 && v <= most
/** Numbers Sarathi can read: ₹0 to ₹1 crore, whole days ahead, a yes or no for "sure". */
export const readable = (s: Snapshot) =>
  amountOk(s.cash) && amountOk(s.mustSpend) && amountOk(s.incoming) && dayOk(s.daysToDue, MAX_DUE_DAYS) && (s.incoming === 0 || dayOk(s.incomingDaysAway, MAX_COMING_DAYS)) && typeof s.sure === "boolean"

/** Her loan paper's terms; graceDays left out means the paper doesn't say. */
type PaperTerms = Pick<Terms, "emi" | "lateFee" | "grace"> & { graceDays?: number }

export function decide(t: PaperTerms, s: Snapshot): Decision {
  const none = (why: Unsure): Decision => ({ light: null, free: 0, gap: 0, left: null, payOnDay: null, afterDue: null, lateCost: 0, callOfficer: false, notCounted: 0, unsure: [why] })
  if (!(Number.isFinite(t.emi) && t.emi > 0)) return none("emi")
  if (!readable(s)) return none("input")
  const nowFree = s.cash - s.mustSpend
  const comes = s.incoming > 0
  const counted = comes && s.sure
  const byDue = counted && s.incomingDaysAway <= s.daysToDue
  const free = nowFree + (byDue ? s.incoming : 0)
  const base = { free, gap: t.emi - free, notCounted: comes && !byDue ? s.incoming : 0 }
  const fine = { afterDue: null, lateCost: 0, callOfficer: false, unsure: [] as Unsure[] }
  if (nowFree >= t.emi) return { ...base, ...fine, light: "green", left: nowFree - t.emi, payOnDay: 0 }
  if (byDue && free >= t.emi) return { ...base, ...fine, light: "green", left: free - t.emi, payOnDay: s.incomingDaysAway }
  // grace days count only as her paper states them
  const coversLater = counted && nowFree + s.incoming >= t.emi
  if (coversLater && t.grace > 0 && s.incomingDaysAway <= s.daysToDue + t.grace)
    return { ...base, ...fine, light: "amber", left: nowFree + s.incoming - t.emi, payOnDay: s.incomingDaysAway, afterDue: s.incomingDaysAway - s.daysToDue }
  const unsure: Unsure[] = []
  // her doubt is said only when counting the money would have changed the answer
  if (comes && !s.sure && decide(t, { ...s, sure: true }).light !== "red") unsure.push("income")
  if (coversLater && t.graceDays === undefined && s.incomingDaysAway > s.daysToDue) unsure.push("grace")
  const fee = Number.isFinite(t.lateFee) && t.lateFee > 0
  if (!fee) unsure.push("lateFee")
  return { ...base, light: "red", left: null, payOnDay: null, afterDue: null, lateCost: fee ? t.lateFee : 0, callOfficer: true, unsure }
}

// ---------------- asking her: "paisa de doon?" ----------------

/** Her numbers so far, as she says them; null is not asked yet. */
export type Draft = { cash: number | null; mustSpend: number | null; incoming: number | null; incomingDaysAway: number | null; sure: boolean | null; daysToDue: number | null }
export type SarathiStep = "cash" | "must" | "incoming" | "inDays" | "sure" | "due"
/** the steps answered with a number; "sure" is a yes or no */
export type NumberStep = Exclude<SarathiStep, "sure">
export const emptyDraft = (daysToDue: number | null = null): Draft => ({ cash: null, mustSpend: null, incoming: null, incomingDaysAway: null, sure: null, daysToDue })

/** The next thing to ask, one at a time; null when decide() has all it needs. */
export function sarathiNext(d: Draft): SarathiStep | null {
  if (d.cash === null) return "cash"
  if (d.mustSpend === null) return "must"
  if (d.incoming === null) return "incoming"
  if (d.incoming > 0 && d.incomingDaysAway === null) return "inDays"
  if (d.incoming > 0 && d.sure === null) return "sure"
  if (d.daysToDue === null) return "due"
  return null
}

export function snapOf(d: Draft): Snapshot | null {
  if (sarathiNext(d) !== null) return null
  const incoming = d.incoming as number
  return { cash: d.cash as number, mustSpend: d.mustSpend as number, incoming, incomingDaysAway: incoming > 0 ? (d.incomingDaysAway as number) : 0, sure: incoming > 0 && d.sure === true, daysToDue: d.daysToDue as number }
}

// machine-drafted for mr, ta and kn: needs a native speaker's review
const SURE: Keys = {
  words: ["पक्का", "पक्की", "pakka", "pakki", "pukka", "ज़रूर", "जरूर", "zaroor", "zarur", "sure", "definitely", "certainly", "नक्की", "निश्चित", "நிச்சயம்", "நிச்சயமா", "உறுதி", "உறுதியா", "கண்டிப்பா", "ಖಂಡಿತ", "ಖಂಡಿತಾ", "ಖಚಿತ", "ಗ್ಯಾರಂಟಿ"],
  parts: ["for sure", "निश्चित", "நிச்சய", "ಖಚಿತ"],
}

/**
  "Is that money sure to come?" in her words: true, false, or null (ask again). Not knowing is
  not sure: money she can't count on is never counted.
*/
export function sureOf(text: string): boolean | null {
  if (saysDontKnow(text) || /\bnot sure\b|\bunsure\b/i.test(text)) return false
  const yn = yesNo(text)
  if (yn === false) return false
  if (yn === true || hit(text, SURE)) return true
  return null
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
