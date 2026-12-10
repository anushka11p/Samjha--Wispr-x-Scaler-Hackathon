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
import type { Terms } from "./kfs"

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
  /** red: what paying after the grace days costs, from her KFS */
  lateCost: number
  /** red: tell the officer before the due date */
  callOfficer: boolean
}

export function decide(t: Pick<Terms, "emi" | "lateFee" | "grace">, s: Snapshot): Decision {
  const nowFree = s.cash - s.mustSpend
  const free = nowFree + s.incoming
  const base = { free, gap: t.emi - free }
  if (nowFree >= t.emi) return { ...base, light: "green", left: nowFree - t.emi, payOnDay: 0, lateCost: 0, callOfficer: false }
  const comes = s.incoming > 0 && free >= t.emi
  if (comes && s.incomingDaysAway <= s.daysToDue) return { ...base, light: "green", left: free - t.emi, payOnDay: s.incomingDaysAway, lateCost: 0, callOfficer: false }
  if (comes && t.grace > 0 && s.incomingDaysAway <= s.daysToDue + t.grace) return { ...base, light: "amber", left: free - t.emi, payOnDay: s.incomingDaysAway, lateCost: 0, callOfficer: false }
  return { ...base, light: "red", left: null, payOnDay: null, lateCost: t.lateFee, callOfficer: true }
}
