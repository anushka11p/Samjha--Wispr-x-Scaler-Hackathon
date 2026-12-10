/*
  When Samjha would call her, and what goes to a person. Fixed rules, no model.

  - The first instalment: a one-question check call two days before (reminder.ts). It is also
    Sarathi's first alert: "paisa nahi hai" can reach a person, with her yes.
  - Every later instalment: a reminder three days before.
  - Two late payments, or "paisa nahi hai" on a call: the SUPPORT queue, never collections.
  - Her low months (from her profile) and her other instalments' days stay on HER PHONE: the
    lender's server never has them, so these two rules run there, never on the server.

  DESIGNED, NOT PRODUCTION: these rules are code and tested, but nothing places a call yet.
*/

const pad = (n: number) => String(n).padStart(2, "0")
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()
const parse = (s: string) => s.split("-").map(Number) as [number, number, number]
/** A date some days before or after, as YYYY-MM-DD. */
export function shift(s: string, days: number) {
  const [y, m, d] = parse(s)
  const t = new Date(Date.UTC(y, m - 1, d) + days * 86400000)
  return iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}

/** Her instalments: the first due date's day each month, or the month's last day when it is shorter. */
export function dueDates(firstDue: string, months: number): string[] {
  const [y0, m0, d0] = parse(firstDue)
  return Array.from({ length: months }, (_, i) => {
    const m = ((m0 - 1 + i) % 12) + 1
    const y = y0 + Math.floor((m0 - 1 + i) / 12)
    return iso(y, m, Math.min(d0, lastDay(y, m)))
  })
}

export type Call = { on: string; kind: "check" | "remind"; due: string; n: number }
export const CHECK_DAYS_BEFORE = 2
export const REMIND_DAYS_BEFORE = 3

/** The check two days before the first instalment; a reminder three days before each one after. */
export function callsFor(firstDue: string, months: number): Call[] {
  return dueDates(firstDue, months).map((due, i) =>
    i === 0 ? { on: shift(due, -CHECK_DAYS_BEFORE), kind: "check", due, n: 1 } : { on: shift(due, -REMIND_DAYS_BEFORE), kind: "remind", due, n: i + 1 },
  )
}

/**
  Calling hours: 8 am to 7 pm. RBI bars recovery calls outside these hours; a reminder isn't a
  recovery call, but it shouldn't feel like one, so it keeps the same hours.
*/
export const CALL_HOURS = { from: 8, to: 19 } as const
export const mayCallAt = (hour: number) => hour >= CALL_HOURS.from && hour < CALL_HOURS.to

/** A person from the support team (never collections): two late payments, or "paisa nahi hai" on a call. */
export function supportReason(h: { late: number[]; noMoney: boolean }): "twoLate" | "noMoney" | null {
  if (h.noMoney) return "noMoney"
  return h.late.filter((d) => d > 0).length >= 2 ? "twoLate" : null
}

/** On her phone only: a heads-up a week before each low month (1–12) that has an instalment. */
export function lowMonthHeadsUps(dues: string[], lowMonths: number[]) {
  return dues.flatMap((due) => {
    const [y, m] = parse(due)
    return lowMonths.includes(m) ? [{ on: shift(iso(y, m, 1), -7), month: m, due }] : []
  })
}

/** "Several" instalments in one week: this many or more within seven days. */
export const TRAP_COUNT = 3

/**
  On her phone only: a debt-trap warning when this instalment's day and her other instalments'
  days put TRAP_COUNT or more within seven days, counting across the month's end. Her other
  instalments' days unknown: no warning, never a guess.
*/
export function debtTrap(dueDay: number, otherDays: number[]): boolean {
  const days = [dueDay, ...otherDays]
  if (days.length < TRAP_COUNT) return false
  // every start day of a seven-day window, wrapping a 30-day month
  return days.some((start) => days.filter((d) => (d - start + 30) % 30 < 7).length >= TRAP_COUNT)
}
