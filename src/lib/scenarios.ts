/*
  The scenario check: can she use her loan's terms in a situation from her own life, not just
  say them back? It replaces the five recall questions as the main check, in the five languages
  with her life profile, when she has given one (a scenario is built from her life; without it,
  the five quick questions are the check, as before).

  One scenario: a trouble from her kind of work (a sick buffalo, a week of rain, wages paid
  late), her money that day, the instalment due in a few days, and money coming. Then:

    a CHOICE of three: pay now / wait for the money and pay within the grace days / tell the
      officer before the due date. The right one is what Sarathi's rule says (sarathi.ts), so
      the check and the help after signing can never disagree.
    a NUMBER that follows from her loan: what paying N days late costs, the instalment, the
      total, or the charge on every ₹100 for paying it all off early.

  Both must be right. A random tap gets one scenario right one time in nine.

  Fixed rules only, never a model: the situations are drawn with the session's dice (so every
  session and every retry is different), and each answer is checked against the loan's own
  numbers. Which number she is asked is weighted by her life: a seasonal earner most on the
  late fee and grace days, someone on a monthly wage most on the total.
*/
import type { FactId, Terms } from "./kfs"
import type { Lang } from "./numbers"
import { payoffMonths, type Question } from "./questions"
import { decide, type Light, type Snapshot } from "./sarathi"
import type { Archetype, Profile } from "./profile"
import { hit, words, type Keys } from "./keys"
import { shuffle } from "./utils"
import type { Attempt } from "./record"

export type ScenarioLang = "hi" | "mr" | "ta" | "kn" | "en"
export const SCENARIO_LANGS: ScenarioLang[] = ["hi", "mr", "ta", "kn", "en"]
export const hasScenarios = (l: Lang): l is ScenarioLang => (SCENARIO_LANGS as string[]).includes(l)

export type Action = "pay" | "wait" | "call"
export const ACTIONS: Action[] = ["pay", "wait", "call"]
/** The right thing to do, by Sarathi's light. */
export const ACTION_FOR: Record<Light, Action> = { green: "pay", amber: "wait", red: "call" }

export type Shock = "animalSick" | "milkDrop" | "illness" | "schoolFees" | "rain" | "monsoon" | "latePay" | "festival" | "harvest"

/** The troubles each kind of work meets. */
export const SHOCKS: Record<Archetype, Shock[]> = {
  dairy: ["animalSick", "milkDrop", "illness"],
  vendor: ["rain", "illness", "festival"],
  tailoring: ["festival", "latePay", "schoolFees"],
  dailyWage: ["rain", "latePay", "illness"],
  farming: ["monsoon", "harvest", "schoolFees"],
  kirana: ["festival", "latePay", "illness"],
  salaried: ["illness", "schoolFees", "latePay"],
  other: ["illness", "schoolFees", "latePay"],
}

/** Essentials that come first (medicine, school), as a share of the instalment. */
const MUST: Partial<Record<Shock, [number, number]>> = { animalSick: [0.4, 0.7], illness: [0.3, 0.6], schoolFees: [0.3, 0.5] }
/** Troubles where money is still coming, just later: told as "it comes in N days". */
const COMING: Shock[] = ["latePay", "festival", "harvest", "milkDrop"]

/** Two right in a row ends the check; three situations at most. */
export const STREAK = 2
export const MAX_SCENARIOS = 3

export type ScenarioFact = Extract<FactId, "lateFee" | "monthly" | "total" | "earlyPayoff">
export const SCENARIO_FACTS: ScenarioFact[] = ["lateFee", "monthly", "total", "earlyPayoff"]

export type Scenario = {
  id: string
  archetype: Archetype
  shock: Shock
  light: Light
  snap: Snapshot
  /** the three options, in the order she hears them */
  options: [Action, Action, Action]
  answer: 0 | 1 | 2
  /** what the number after the choice checks */
  fact: ScenarioFact
  /** lateFee: days late she is asked about */
  late?: number
  /** earlyPayoff: the month she pays it all off */
  month?: number
}

// ---------------- weighted by her life ----------------

type Weights = Record<ScenarioFact, number>
const WEIGHTS: Record<"seasonal" | "monthly" | "steady" | "unknown", Weights> = {
  // money that comes in lumps: the dates, the grace days and the late fee matter most
  seasonal: { lateFee: 4, earlyPayoff: 2, monthly: 1, total: 1 },
  // a monthly wage: what the loan costs in all
  monthly: { total: 4, earlyPayoff: 2, monthly: 1, lateFee: 1 },
  // money every day or week: the instalment and the late fee
  steady: { lateFee: 2, monthly: 2, total: 1, earlyPayoff: 1 },
  unknown: { lateFee: 2, monthly: 1, total: 1, earlyPayoff: 1 },
}

/** How likely each number is to be asked. The rhythm she gave wins over her kind of work. */
export function factWeights(p: Profile | null): Weights {
  const r = p?.rhythm
  if (r === "seasonal" || r === "lump") return WEIGHTS.seasonal
  if (r === "monthly") return WEIGHTS.monthly
  if (r === "daily" || r === "weekly") return WEIGHTS.steady
  switch (p?.archetype) {
    case "farming":
      return WEIGHTS.seasonal
    case "salaried":
      return WEIGHTS.monthly
    case undefined:
    case "other":
      return WEIGHTS.unknown
    default:
      return WEIGHTS.steady
  }
}

/** A number to ask about, by weight, among those she hasn't got right yet. */
export function pickFact(p: Profile | null, rnd: () => number, passed: ScenarioFact[]): ScenarioFact {
  const w = factWeights(p)
  const left = SCENARIO_FACTS.filter((f) => !passed.includes(f))
  const pool = left.length ? left : SCENARIO_FACTS
  const total = pool.reduce((a, f) => a + w[f], 0)
  let x = rnd() * total
  for (const f of pool) {
    x -= w[f]
    if (x < 0) return f
  }
  return pool[pool.length - 1]
}

// ---------------- one situation ----------------

const pick = <T>(xs: T[], rnd: () => number): T => xs[Math.floor(rnd() * xs.length) % xs.length]
const between = (a: number, b: number, rnd: () => number) => a + (b - a) * rnd()
const floor100 = (x: number) => Math.floor(x / 100) * 100
const ceil100 = (x: number) => Math.ceil(x / 100) * 100

/** Her money that day, built so that Sarathi's rule gives this light. */
function snapshotFor(light: Light, shock: Shock, t: Pick<Terms, "emi" | "grace">, rnd: () => number): Snapshot {
  const E = t.emi
  const m = MUST[shock]
  const mustSpend = m ? Math.max(100, ceil100(E * between(m[0], m[1], rnd))) : 0
  const daysToDue = 1 + Math.floor(rnd() * 4)
  const coming = COMING.includes(shock) ? rnd() < 0.7 : rnd() < 0.3
  // what is in hand beyond the essentials, when it is not enough: at most ~60% of the instalment
  const short = (hi: number) => Math.min(Math.max(100, floor100(E * between(0.15, hi, rnd))), Math.max(100, floor100(E - 1)))
  if (light === "green") {
    // enough today, after the essentials. Never "short today, enough by the due date": decide() calls that
    // green too, but then "pay now" and "pay when the money comes" would both be right.
    return { cash: ceil100(mustSpend + E) + ceil100(E * between(0.15, 0.6, rnd)), mustSpend, incoming: 0, incomingDaysAway: 0, daysToDue }
  }
  if (light === "amber") {
    const have = short(0.6)
    return { cash: mustSpend + have, mustSpend, incoming: ceil100(E - have + E * between(0.1, 0.5, rnd)), incomingDaysAway: daysToDue + 1 + Math.floor(rnd() * Math.max(1, t.grace)), daysToDue }
  }
  const have = short(0.45)
  if (coming) return { cash: mustSpend + have, mustSpend, incoming: ceil100(E * between(1.1, 1.5, rnd)), incomingDaysAway: daysToDue + t.grace + 4 + Math.floor(rnd() * 10), daysToDue }
  return { cash: mustSpend + have, mustSpend, incoming: 0, incomingDaysAway: 0, daysToDue }
}

export type ScenarioOptions = {
  id: string
  fact: ScenarioFact
  /** troubles already used this session: the next one is different */
  shocks?: Shock[]
  /** the last scenario's light: the next one differs, so the right option keeps changing */
  light?: Light
}

export function makeScenario(t: Terms, p: Profile | null, rnd: () => number, o: ScenarioOptions): Scenario {
  const archetype = p?.archetype ?? "other"
  const pool = SHOCKS[archetype]
  const fresh = pool.filter((s) => !o.shocks?.includes(s))
  const shock = pick(fresh.length ? fresh : pool, rnd)
  // no grace days on the loan: waiting is never right, so it is never the answer
  const lights: Light[] = t.grace > 0 ? ["green", "amber", "red"] : ["green", "red"]
  const others = lights.filter((l) => l !== o.light)
  const want = pick(others.length ? others : lights, rnd)
  const snap = snapshotFor(want, shock, t, rnd)
  // the rule decides, never the generator: built to give `want`, and checked by the tests
  const light = decide(t, snap).light
  const options = shuffle(ACTIONS, rnd) as [Action, Action, Action]
  const answer = options.indexOf(ACTION_FOR[light]) as 0 | 1 | 2
  const sc: Scenario = { id: o.id, archetype, shock, light, snap, options, answer, fact: o.fact }
  if (o.fact === "lateFee") {
    // inside the grace days or past them, either side; with none, any day late costs the fee
    const inside = t.grace > 0 && rnd() < 0.5
    sc.late = inside ? 1 + Math.floor(rnd() * t.grace) : t.grace + 1 + Math.floor(rnd() * 10)
  }
  if (o.fact === "earlyPayoff") {
    const { before, after } = payoffMonths(t)
    // never a month equal to an answer she might give: "2" would be taken as the month, not the ₹2
    const clash = new Set([t.charge.amount, t.charge.amount * 2, 2, 4])
    const ok = (xs: number[]) => xs.filter((m) => !clash.has(m))
    const sides = [ok(before), ok(after)].filter((s) => s.length)
    sc.month = sides.length ? pick(pick(sides, rnd), rnd) : 1
  }
  return sc
}

/** The number part, as a teach-back question the session already knows how to ask, hear, read back and grade. */
export function scenarioQuestion(sc: Scenario, t: Terms, rnd: () => number, id: string): Question {
  const base = { id, fact: sc.fact, kind: "number" as const, variant: 0, scenario: { late: sc.late } }
  switch (sc.fact) {
    case "lateFee":
      return { ...base, expected: sc.late! > t.grace ? t.lateFee : 0, exclude: [sc.late!], choices: shuffle([0, t.lateFee, t.lateFee * 2], rnd) }
    case "monthly": {
      const near = [Math.round((t.emi * 0.8) / 100) * 100, Math.round((t.emi * 1.25) / 100) * 100].map((v) => (v === t.emi ? v + 100 : v))
      return { ...base, expected: t.emi, exclude: [], choices: shuffle([t.emi, ...new Set(near)].slice(0, 3), rnd) }
    }
    case "total": {
      const wrong = [t.amount, t.total + t.emi].filter((v) => v !== t.total)
      return { ...base, expected: t.total, exclude: [], choices: shuffle([t.total, ...wrong], rnd) }
    }
    case "earlyPayoff": {
      const a = t.charge.amount || 2
      const charged = t.foreclosure.pct > 0 && sc.month! < t.foreclosure.withinMonths
      return { ...base, month: sc.month, expected: charged ? t.charge.amount : 0, exclude: [sc.month!, t.charge.per], choices: shuffle([0, a, a * 2], rnd) }
    }
  }
}

// ---------------- showing what she did ----------------

/** Facts whose number in a situation depends on it (days late, the month she pays off), so her answer isn't the loan's own figure. */
export const SITUATIONAL: readonly FactId[] = ["lateFee", "earlyPayoff"]

/** The situation an answer belongs to: its choice ("sc-2:choice") or its number ("sc-2:lateFee"). The five questions' answers ("lateFee-3") belong to none. */
export function situationOf(a: Pick<Attempt, "q">, list: Scenario[]): { sc: Scenario; choice: boolean } | null {
  const i = a.q.lastIndexOf(":")
  if (i < 0) return null
  const sc = list.find((x) => x.id === a.q.slice(0, i))
  return sc ? { sc, choice: a.q.slice(i + 1) === "choice" } : null
}

/**
  Her seal shows the loan's own figure, not hers, when hers isn't the loan's fact: after the situations
  (₹0 for paying off in month 9 is right there, and not her loan's charge), a close answer, the total's
  yes/no, or nothing said.
*/
export function sealUsesHeadline(f: FactId, last: Attempt | undefined, mode: "recall" | "scenario"): boolean {
  return mode === "scenario" || !last || last.value === null || last.grade === "approx" || f === "total"
}

// ---------------- hearing her choice ----------------

type ChoiceKeys = { ord: [Keys, Keys, Keys]; card: [string[], string[], string[]]; pay: Keys; wait: Keys; call: Keys; now: Keys; filler: string[] }

/** Machine-drafted for Marathi, Tamil and Kannada: needs native review (scenario-lines.ts). */
const CHOICE: Record<ScenarioLang, ChoiceKeys> = {
  hi: {
    // never "पहले": it means "before" as often as "first" ("पहले दवाई")
    ord: [{ parts: ["पहला", "पहली"], words: ["pehla", "pahla", "pehli", "pahli"] }, { parts: ["दूसरा", "दूसरी", "दुसरा", "दुसरी"], words: ["doosra", "dusra", "doosri", "dusri"] }, { parts: ["तीसरा", "तीसरी", "तिसरा"], words: ["teesra", "tisra", "teesri", "tisri"] }],
    card: [["एक", "ek"], ["दो", "do"], ["तीन", "teen", "tin"]],
    pay: { parts: ["किश्त दे", "किस्त दे", "किश्त भर", "किस्त भर", "दे दूंगी", "दे दूंगा", "भर दूंगी", "जमा कर"], words: ["pay"] },
    wait: { parts: ["बाद में", "रुक", "इंतजार", "पैसा आने", "पैसे आने", "आने पर", "आने के बाद", "छूट"], words: ["wait", "later", "baad"] },
    call: { parts: ["अफसर", "ऑफिसर", "आफिसर", "अधिकारी", "बताऊंगी", "बताउंगी", "बता दूंगी", "बताएं", "बताओ", "फोन"], words: ["officer", "afsar", "batao", "call"] },
    now: { parts: ["अभी"], words: ["abhi", "now"] },
    filler: ["नंबर", "वाला", "वाली", "number", "option", "ऑप्शन", "wala"],
  },
  mr: {
    ord: [{ parts: ["पहिला", "पहिली"] }, { parts: ["दुसरा", "दुसरी"] }, { parts: ["तिसरा", "तिसरी"] }],
    card: [["एक"], ["दोन"], ["तीन"]],
    pay: { parts: ["हप्ता भर", "हप्ता दे", "भरेन", "भरून टाक", "देईन", "भरते"] },
    wait: { parts: ["थांब", "नंतर", "आल्यावर", "सवलत"] },
    call: { parts: ["अधिका", "ऑफिसर", "अफसर", "सांगेन", "सांगते", "सांगू", "फोन"] },
    now: { parts: ["आता", "आत्ता", "लगेच"] },
    filler: ["नंबर", "पर्याय", "वाला"],
  },
  ta: {
    ord: [{ parts: ["முதலாவது", "முதல்ல"], words: ["முதல்"] }, { parts: ["இரண்டாவது", "ரெண்டாவது"] }, { parts: ["மூன்றாவது", "மூணாவது"] }],
    card: [["ஒன்று", "ஒன்னு", "ஒண்ணு"], ["இரண்டு", "ரெண்டு"], ["மூன்று", "மூணு"]],
    pay: { parts: ["கட்டுவேன்", "கட்டிடு", "கட்டி விடு", "கட்டிவிடு", "கட்டுங்கள்", "செலுத்து", "தவணை கட்டு"] },
    wait: { parts: ["காத்திரு", "பிறகு", "அப்புறம்", "வந்ததும்", "வந்த பிறகு", "வந்தவுடன்"] },
    call: { parts: ["அதிகாரி", "ஆபீசர்", "ஆபிசர்", "சொல்வேன்", "சொல்லுவேன்", "சொல்லு", "போன்"] },
    now: { parts: ["இப்போது", "இப்போ", "இப்பவே", "உடனே"] },
    filler: ["நம்பர்", "எண்"],
  },
  kn: {
    ord: [{ parts: ["ಮೊದಲನೆ", "ಮೊದಲನೇ"] }, { parts: ["ಎರಡನೆ", "ಎರಡನೇ"] }, { parts: ["ಮೂರನೆ", "ಮೂರನೇ"] }],
    card: [["ಒಂದು"], ["ಎರಡು"], ["ಮೂರು"]],
    pay: { parts: ["ಕಟ್ಟುತ್ತೇನೆ", "ಕಟ್ಟಿಬಿಡು", "ಕಟ್ಟು", "ಕಟ್ಟಿ", "ಪಾವತಿ"] },
    wait: { parts: ["ಕಾಯು", "ಕಾಯುತ್ತೇನೆ", "ನಂತರ", "ಆಮೇಲೆ", "ಬಂದ ಮೇಲೆ", "ಬಂದಾಗ"] },
    call: { parts: ["ಅಧಿಕಾರಿ", "ಆಫೀಸರ್", "ಹೇಳುತ್ತೇನೆ", "ಹೇಳು", "ಫೋನ್"] },
    now: { parts: ["ಈಗ", "ತಕ್ಷಣ"] },
    filler: ["ನಂಬರ್", "ಸಂಖ್ಯೆ"],
  },
  en: {
    ord: [{ words: ["first", "1st"] }, { words: ["second", "2nd"] }, { words: ["third", "3rd"] }],
    card: [["one"], ["two"], ["three"]],
    pay: { words: ["pay"] },
    wait: { words: ["wait", "later", "grace"], parts: ["when the money", "money comes"] },
    call: { words: ["officer", "call", "tell"] },
    now: { words: ["now", "today", "immediately"] },
    filler: ["number", "option", "the"],
  },
}

/** What she said she'd do, in her own words: "pay later" is waiting; the officer with anything else is asked again. */
function actionIn(text: string, k: ChoiceKeys): Action | null {
  const call = hit(text, k.call)
  const wait = hit(text, k.wait)
  const pay = hit(text, k.pay)
  if (call) return wait || pay ? null : "call"
  // "अभी किश्त दूँगी, दवाई बाद में": paying now, whatever comes later
  if (pay && hit(text, k.now)) return "pay"
  if (wait) return "wait"
  return pay ? "pay" : null
}

/**
  Which of the three she chose: its number ("दूसरा", "second", or the number alone), or what
  she'd do in her own words. Both, and they disagree: null, and she is asked again (never
  guessed, never counted against her).
*/
export function choiceOf(text: string, lang: Lang, options: Action[]): number | null {
  if (!hasScenarios(lang)) return null
  const k = CHOICE[lang]
  const ws = words(text)
  let pos = k.ord.map((o, i) => (hit(text, o) ? i : -1)).filter((i) => i >= 0)
  if (!pos.length) {
    // a number said on its own: "दो", "नंबर तीन", "2" (never the "दो" in "दवाई दो")
    const rest = ws.filter((w) => !k.filler.some((f) => words(f).includes(w)))
    if (rest.length === 1) pos = k.card.map((c, i) => (c.some((x) => words(x)[0] === rest[0]) || rest[0] === String(i + 1) ? i : -1)).filter((i) => i >= 0)
  }
  const act = actionIn(text, k)
  const byAct = act ? options.indexOf(act) : -1
  if (pos.length > 1) return null
  if (pos.length === 1) return byAct >= 0 && byAct !== pos[0] ? null : pos[0]
  return byAct >= 0 ? byAct : null
}
