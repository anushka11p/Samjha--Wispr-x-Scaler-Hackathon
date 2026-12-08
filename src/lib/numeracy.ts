/*
  Assisted numeracy: Sakhi does the arithmetic out loud, in small steps, so she never has to
  multiply in her head. ₹2,000 for 15 months becomes three groups of five months, ₹10,000 each.
  Every step is computed here, deterministically, from her own Key Facts Statement.
*/
import type { Lang } from "./numbers"
import { SAKHI } from "./sakhi"

export type Group = { months: number; sum: number }

/** Preferred group sizes, most natural first. */
const SIZES = [5, 6, 4, 3, 10, 12, 2]

/**
  Split the instalments into 2–4 equal groups when a natural size divides the months;
  otherwise groups of five and whatever is left. The groups always add up to emi × months.
*/
export function groupSum(emi: number, months: number): Group[] {
  if (months <= 1) return [{ months: Math.max(0, months), sum: emi * Math.max(0, months) }]
  for (const size of SIZES) {
    const n = months / size
    if (Number.isInteger(n) && n >= 2 && n <= 4) return Array.from({ length: n }, () => ({ months: size, sum: emi * size }))
  }
  const size = months > 20 ? 10 : months > 5 ? 5 : 1
  const out: Group[] = []
  let left = months
  while (left > 0) {
    const m = Math.min(size, left)
    out.push({ months: m, sum: emi * m })
    left -= m
  }
  return out
}

/** The spoken breakdown of the total, one short sentence per step. */
export function totalSteps(lang: Lang, emi: number, months: number): string[] {
  const s = SAKHI[lang]
  const groups = groupSum(emi, months)
  const total = groups.reduce((a, g) => a + g.sum, 0)
  if (groups.length > 6) return [s.everyMonth(emi), s.altogether(total)]
  const lines = [s.everyMonth(emi)]
  groups.forEach((g, i) => lines.push(i === 0 ? s.first(g.months, g.sum) : i === groups.length - 1 ? s.last(g.months, g.sum) : s.next(g.months, g.sum)))
  lines.push(s.altogether(total))
  return lines
}

/** The late fee as repeated addition. */
export const lateSteps = (lang: Lang, fee: number) => [SAKHI[lang].lateAdd(fee)]
