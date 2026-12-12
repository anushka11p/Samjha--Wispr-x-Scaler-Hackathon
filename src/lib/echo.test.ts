/*
  The end of her check: before "well done", she hears what she showed she knows, in her own
  loan's numbers. Only facts she answered right herself; never one she missed or wasn't asked.
*/
import { describe, expect, it } from "vitest"
import { DEMO_LOAN, FACTS, terms, type FactId } from "@/lib/kfs"
import type { Lang } from "@/lib/numbers"
import { LANGS } from "@/lib/i18n"
import { ECHO_LANGS, echoLine } from "./echo"
import { PERSONAS, runPersona } from "@/app/personas.test"
import { saidIn } from "@/app/harness"

const t = terms({ ...DEMO_LOAN, graceDays: 5 })
const all = new Set<FactId>(FACTS)

describe("she hears what she showed she knows", () => {
  it("in Hindi: her name, each fact she got right in her loan's numbers, and that it's hers now", () => {
    const line = echoLine("hi", "सुनीता", t, all)!
    expect(line).toContain("सुनीता")
    expect(line).toContain("आपने खुद बताया")
    for (const amount of ["₹29,400", "₹2,860", "₹34,320", "₹250", "₹2", "₹100"]) expect(line).toContain(amount)
    expect(line).toContain("आपको याद है")
  })

  it("only the facts she answered right: a missed or unasked fact is never said as hers", () => {
    const line = echoLine("hi", "सुनीता", t, new Set<FactId>(["monthly", "lateFee"]))!
    expect(line).toContain("₹2,860")
    expect(line).toContain("₹250")
    expect(line).not.toContain("₹29,400")
    expect(line).not.toContain("₹34,320")
  })

  it("nothing she answered herself: no read-back, the usual well done instead", () => {
    expect(echoLine("hi", "सुनीता", t, new Set())).toBeNull()
  })

  it("in five languages, and never a percentage or 'APR' in any", () => {
    expect(ECHO_LANGS).toEqual(["hi", "mr", "ta", "kn", "en"])
    for (const lang of ECHO_LANGS) {
      const line = echoLine(lang, "Sunita", t, all)!
      expect(line, lang).toContain("₹2,860")
      expect(line, lang).not.toMatch(/%|APR|percent|प्रतिशत/i)
    }
  })

  it("no payoff charge, no fee: said as nothing to pay, never as ₹0", () => {
    const free = terms({ ...DEMO_LOAN, processingFee: 0, foreclosure: { pct: 0, withinMonths: 0 } })
    for (const lang of ECHO_LANGS) expect(echoLine(lang, "Sunita", free, all), lang).not.toContain("₹0")
  })

  it("the other six languages keep today's well done", () => {
    for (const lang of LANGS.filter((l) => !(ECHO_LANGS as Lang[]).includes(l))) expect(echoLine(lang, "Sunita", t, all), lang).toBeNull()
  })

  it("in a whole session: sealed, she hears her own facts back, and only the ones she answered", () => {
    for (let seed = 1000; seed < 1010; seed++) {
      const { outcome, s, log } = runPersona(PERSONAS[0], seed)
      expect(outcome).toBe("understood")
      // "you told me yourself": a fact whose amount (or yes/no) she gave right herself, never one only a situation's choice touched
      const answered = FACTS.filter((f) => s.facts[f].status === "passed" && s.facts[f].attempts.some((x) => x.ok && x.value !== null))
      const choiceOnly = FACTS.filter((f) => s.facts[f].tries > 0 && !answered.includes(f))
      if (choiceOnly.includes("monthly")) expect(saidIn(log).find((x) => x.includes("आपने खुद बताया"))).not.toContain("₹2,860")
      const end = saidIn(log).find((x) => x.includes("आपने खुद बताया"))!
      expect(end, `seed ${seed}`).toBeTruthy()
      // the same line, whatever form of her name the session uses
      expect(end).toContain(echoLine("hi", "@@", s.t, new Set(answered))!.split("@@")[1])
      if (answered.includes("monthly")) expect(end).toContain("₹2,860")
      if (!answered.includes("total")) expect(end).not.toContain("₹34,320")
    }
  })
})
