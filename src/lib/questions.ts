/*
  Teach-back questions built from the Key Facts Statement. Payoff months are drawn fresh every
  session (and again after a wrong answer), so an agent can't coach her to recite answers; the
  fixed facts are the things she should simply know. The late fee is asked for one instalment:
  we check that she knows the charge, not that she can multiply.

  Her two yes-or-no questions never both have "yes" for their answer (meaningKeys), and a retry
  keeps its right answer. So a borrower who agrees with everything gets one wrong, and stays
  wrong, without a single extra question and without Sakhi ever saying something false on purpose.
*/
import { KIND, type FactId, type Terms } from "./kfs"
import { shuffle } from "./utils"

export type Question = {
  id: string
  fact: FactId
  kind: "number" | "yesno"
  n?: number
  month?: number
  variant: number
  expected: number | boolean
  /** numbers that belong to the question itself, never taken as her answer */
  exclude: number[]
  /** picture fallback when the microphone can't hear her */
  choices: Array<number | boolean>
  /** the number part of a scenario (scenarios.ts): asked in its own words; late is the days late it asks about */
  scenario?: { late?: number }
  /** the money in hand asked as a choice from her life: the full loan, or a little less (life.ts) */
  life?: true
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

/** The yes-or-no facts, and the right answer each is asked with this session. */
export type MeaningKeys = { total: boolean; earlyPayoff: boolean }

/**
  Right answers for her two yes-or-no questions: one "yes" and one "no" whenever the loan allows,
  so agreeing with everything can't get both right. The total question can be asked either way;
  early payoff depends on the loan (no charge at all means its answer is always "no").
*/
export function meaningKeys(t: Terms, rnd: () => number = Math.random): MeaningKeys {
  const { before, after } = payoffMonths(t)
  const payoffYes = before.length > 0 && after.length > 0 ? rnd() < 0.5 : before.length > 0
  return { earlyPayoff: payoffYes, total: !payoffYes }
}

/**
  One teach-back question. prev: the question she just got wrong (a number question changes its
  words; a yes-or-no question keeps its right answer). want: the right answer for a yes-or-no
  question's first asking (meaningKeys). id: given by a caller that numbers its own questions
  (the session machine), so nothing outside it changes.
*/
export function makeQuestion(fact: FactId, t: Terms, rnd: () => number = Math.random, prev?: Question, want?: boolean, id = `${fact}-${++seq}`): Question {
  const variant = prev ? (KIND[fact] === "yesno" ? prev.variant : (prev.variant + 1) % 2) : Math.floor(rnd() * 2)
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
      const v = prev || want === undefined ? variant : want === more ? 0 : 1
      return { ...base, variant: v, expected: v === 0 ? more : !more, exclude: [t.amount], choices: [true, false] }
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
      let side = sides[Math.floor(rnd() * sides.length)] ?? [1]
      // asked with a chosen answer: before the line is "yes, a charge", after it is "no"
      if (want !== undefined && (want ? before : after).length) side = want ? before : after
      // after a wrong answer: another month on the same side, so the right answer stays the same
      if (prev?.month !== undefined) side = before.includes(prev.month) ? before : after.length ? after : side
      const month = pickOther(side, prev?.month, rnd)
      const charged = t.foreclosure.pct > 0 && month < t.foreclosure.withinMonths
      return { ...base, month, expected: charged, exclude: [month, t.foreclosure.withinMonths, t.foreclosure.pct], choices: [true, false] }
    }
  }
}

export function isCorrect(q: Question, answer: number | boolean) {
  return q.kind === "yesno" ? answer === q.expected : typeof answer === "number" && Math.abs(answer - (q.expected as number)) < 0.5
}

