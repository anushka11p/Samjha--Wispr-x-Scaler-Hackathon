/*
  Matching what she said against keyword tables: shared by Jeevan Chitra (profile.ts) and the
  scenario check (scenarios.ts). Fixed words, never a model.
*/
import { normText } from "./numbers"

const SPLIT = /[\s.,;:!?।॥()"“”'‘’\-–—/]+/
export const words = (s: string) => normText(s).split(SPLIT).filter(Boolean)
export const joined = (s: string) => " " + words(s).join(" ") + " "

/** Keywords for one thing: whole words ("गाय", never inside "गायब"), or parts of words for languages that join endings on ("दुध" in "दुधाचा"). */
export type Keys = { words?: string[]; parts?: string[] }
export function hit(text: string, k: Keys): boolean {
  const t = joined(text)
  if (k.words?.some((w) => t.includes(joined(w)))) return true
  return !!k.parts?.some((p) => t.includes(words(p).join(" ")))
}
export const firstOf = <T extends string>(text: string, table: Array<[T, Keys]>): T | null => table.find(([, k]) => hit(text, k))?.[0] ?? null

/** Remove phrases from what she said, so "एक जैसा" (the same) doesn't turn ₹10,000 into ₹10,001. */
export function without(text: string, k: Keys): string {
  let t = joined(text)
  for (const p of [...(k.parts ?? []), ...(k.words ?? [])]) t = t.split(words(p).join(" ")).join(" ")
  return t.trim()
}
