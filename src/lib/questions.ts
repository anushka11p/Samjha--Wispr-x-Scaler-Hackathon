/*
  Teach-back questions built from the Key Facts Statement. Payoff months are drawn fresh every
  session (and again after a wrong answer), so an agent can't coach her to recite answers; the
  fixed facts are the things she should simply know. The late fee is asked for one instalment:
  we check that she knows the charge, not that she can multiply.
*/
import { KIND, type FactId, type Terms } from "./kfs"
import { shuffle } from "./utils"

export type Question = {
  id: string
  fact: FactId
  kind: "number" | "yesno" | "words"
  /** a check beyond the five facts: a wrong statement to catch, the same fact asked again another way, or her own words */
  role?: "trap" | "recheck" | "own"
  /** why a fact is asked again: every meaning check is asked both ways; an instant perfect answer is asked again */
  reason?: "meaning" | "quick"
  n?: number
  month?: number
  variant: number
  expected: number | boolean
  /** numbers that belong to the question itself, never taken as her answer */
  exclude: number[]
  /** picture fallback when the microphone can't hear her */
  choices: Array<number | boolean>
}

let seq = 0
const pickOther = <T,>(pool: T[], avoid: T | undefined, rnd: () => number) => {
  const opts = pool.length > 1 ? pool.filter((x) => x !== avoid) : pool
  return opts[Math.floor(rnd() * opts.length)]
}

const round100 = (n: number) => Math.max(100, Math.round(n / 100) * 100)

/** Two wrong picture choices that look plausible, never equal to the right one or each other. */
function wrongChoices(right: number, candidates: number[]): number[] {
  const out: number[] = []
  for (const c of [...candidates, right * 2, Math.round(right / 2), right + 100, right + 500]) {
    const v = Math.round(c)
    if (v > 0 && v !== right && !out.includes(v)) out.push(v)
    if (out.length === 2) break
  }
  return out
}

/**
  Months to ask about for early payoff. Never the window month itself ("within six months"
  shouldn't be a trick question). With a charge, both sides of the line; without one, any month.
*/
export function payoffMonths(t: Terms) {
  const all = Array.from({ length: Math.max(0, t.months - 1) }, (_, i) => i + 1)
  if (t.foreclosure.pct === 0) return { before: [] as number[], after: all }
  const W = t.foreclosure.withinMonths
  return { before: all.filter((m) => m < W), after: all.filter((m) => m > W) }
}

export function makeQuestion(fact: FactId, t: Terms, rnd: () => number = Math.random, prev?: Question): Question {
  const variant = prev ? (prev.variant + 1) % 2 : Math.floor(rnd() * 2)
  const id = `${fact}-${++seq}`
  const base = { id, fact, kind: KIND[fact], variant }
  switch (fact) {
    case "inHand": {
      const wrong = wrongChoices(t.inHand, [t.amount, t.amount + t.processingFee, t.inHand - t.processingFee, round100(t.inHand * 0.9)])
      return { ...base, expected: t.inHand, exclude: [], choices: shuffle([t.inHand, ...wrong], rnd) }
    }
    case "monthly": {
      const wrong = wrongChoices(t.emi, [round100(t.emi * 0.85), round100(t.emi * 1.2), round100(t.emi * 0.7)])
      return { ...base, expected: t.emi, exclude: [t.months], choices: shuffle([t.emi, ...wrong], rnd) }
    }
    case "total": {
      // a meaning check, not a memory test: does she know she pays back more than she borrowed?
      // variant 0 asks "more than the loan?" (yes), variant 1 asks "only the loan?" (no)
      const more = t.total > t.amount
      return { ...base, expected: variant === 0 ? more : !more, exclude: [t.amount], choices: [true, false] }
    }
    case "lateFee": {
      // one late instalment: she is asked what it costs, never to multiply in her head
      const n = 1
      const right = t.lateFee * n
      const wrong = wrongChoices(right, n === 1 ? [t.lateFee * 2, t.lateFee * 3] : [t.lateFee, right + t.lateFee])
      return { ...base, n, expected: right, exclude: [n], choices: shuffle([right, ...wrong], rnd) }
    }
    case "earlyPayoff": {
      const { before, after } = payoffMonths(t)
      const sides = [before, after].filter((s) => s.length)
      // after a wrong answer, ask about the other side of the line when there is one
      let side = sides[Math.floor(rnd() * sides.length)] ?? [1]
      if (prev?.month !== undefined && sides.length === 2) side = before.includes(prev.month) ? after : before
      const month = pickOther(side, prev?.month, rnd)
      const charged = t.foreclosure.pct > 0 && month < t.foreclosure.withinMonths
      return { ...base, month, expected: charged, exclude: [month, t.foreclosure.withinMonths, t.foreclosure.pct], choices: [true, false] }
    }
  }
}

export function isCorrect(q: Question, answer: number | boolean) {
  return q.kind === "yesno" ? answer === q.expected : typeof answer === "number" && Math.abs(answer - (q.expected as number)) < 0.5
}

/** A statement that is wrong on purpose, about one fact: the right answer is always "no". */
export function makeTrap(fact: FactId): Question {
  return { id: `trap-${fact}-${++seq}`, fact, kind: "yesno", role: "trap", variant: 0, expected: false, exclude: [], choices: [true, false] }
}

/** The same fact asked again a different way (the other side of a yes/no, or other words for an amount). */
export function makeRecheck(prev: Question, t: Terms, reason: "meaning" | "quick", rnd: () => number = Math.random): Question {
  return { ...makeQuestion(prev.fact, t, rnd, prev), role: "recheck", reason }
}

/** Her own words for one idea; credited by fixed keyword lists (checks.ts), never by a model. */
export function makeOwn(fact: FactId): Question {
  return { id: `own-${fact}-${++seq}`, fact, kind: "words", role: "own", variant: 0, expected: true, exclude: [], choices: [] }
}
