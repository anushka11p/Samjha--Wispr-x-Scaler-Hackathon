/*
  How strong the evidence is: the chance that someone tapping at random would be sealed by the same
  check. It comes from the check's own rules, and guess.test.ts holds it against random tappers run
  through the real machine. It is for the lender, never said to her.

  - Situations (scenarios.ts): one situation is a choice of three and a picture of three, so a
    random tap gets it right one time in nine (p). Two right of at most three seals:
    p² + 2·p²·(1 − p) = p²(3 − 2p) = 25/729, about 1 in 29. When the loan has a fee, the money in
    hand is then asked as a choice of two (life.ts) with two tries: 3 in 4 by tapping, so about
    1 in 39 in all.
  - The five quick questions: three amounts from three pictures and two yes-or-no, and a wrong
    answer is asked once more. Each fact is passed by a tapper with 1 − (1 − 1/k)², all five:
    (5/9)³ · (3/4)², about 1 in 10.

  Answers she said in her own words can't be had by tapping; the record counts them apart, rather
  than claiming a number for how hard a spoken amount is to guess.
*/
import { KIND, type FactId } from "./kfs"

const P_SITUATION = 1 / 9
export const SITUATIONS_FLOOR = P_SITUATION * P_SITUATION * (3 - 2 * P_SITUATION)
/** the money-in-hand choice after the situations: two pictures, two tries */
export const LIFE_TAP = 1 - (1 / 2) ** 2

/** a fact passed by a tapper with two tries: three pictures for an amount, two for yes or no */
const twoTries = (f: FactId) => {
  const k = KIND[f] === "yesno" ? 2 : 3
  return 1 - (1 - 1 / k) ** 2
}
export const FIVE_QUESTIONS_FLOOR = (["inHand", "monthly", "total", "lateFee", "earlyPayoff"] as FactId[]).reduce((p, f) => p * twoTries(f), 1)

export type Guess = { check: "situations" | "five"; oneIn: number; spoken: number; right: number }

/** For one record: which check sealed it, about one in how many random tappers would pass it, and how many of her right answers were spoken. */
export function guessOf(r: { facts: ReadonlyArray<{ f: string; ok: 0 | 1; via: string; n?: number }>; sc?: ReadonlyArray<unknown> }): Guess {
  const situations = !!r.sc && r.sc.length > 0
  // with situations, the money in hand is asked only as the choice from her life
  const life = situations && (r.facts.find((x) => x.f === "inHand")?.n ?? 0) > 0
  const right = r.facts.filter((x) => x.ok === 1)
  return {
    check: situations ? "situations" : "five",
    oneIn: Math.round(1 / (situations ? SITUATIONS_FLOOR * (life ? LIFE_TAP : 1) : FIVE_QUESTIONS_FLOOR)),
    spoken: right.filter((x) => x.via === "voice").length,
    right: right.length,
  }
}

/** The line the lender reads. */
export const guessLine = (g: Guess) =>
  `About 1 in ${g.oneIn} people tapping at random would pass this check (${g.check === "situations" ? "situations from her life" : "the five quick questions"}). ${g.spoken} of her ${g.right} right answers were in her own words, not tapped.`
