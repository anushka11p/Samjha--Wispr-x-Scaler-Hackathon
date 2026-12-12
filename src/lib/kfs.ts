/*
  A borrower's Key Facts Statement. Since 1 Oct 2024 the RBI requires one for every retail
  and MSME loan, and a fee that isn't in it can't be charged. Samjha teaches from these
  fields only: the lender doesn't get to choose what "understood" means. Any loan works;
  the officer types or dictates its numbers and everything she hears is generated from them.
*/

export type FactId = "inHand" | "monthly" | "total" | "lateFee" | "earlyPayoff"
export const FACTS: FactId[] = ["inHand", "monthly", "total", "lateFee", "earlyPayoff"]

export type Loan = {
  id: string
  lender: string
  product: string
  borrower: { name: string; place: string }
  officer: string
  amount: number
  processingFee: number
  months: number
  emi: number
  lateFee: number
  foreclosure: { pct: number; withinMonths: number }
  grievance: string
  /** the APR printed on the paper, if the officer entered it: checked against the APR the numbers give */
  printedApr?: number
  /** days after the due date with no late fee, if the KFS gives any. None entered means none: Sarathi never says "wait" then */
  graceDays?: number
  /** the day of the month the instalment is due (1 to 28), if entered */
  dueDay?: number
}

export const DEMO_LOAN: Loan = {
  id: "DHR-2026-0417",
  lender: "Dhara Gramin Finance (demo)",
  // a fixed-rate shop loan: RBI bars prepayment penalties on microfinance and floating-rate loans,
  // so a loan that carries an early-payoff charge can't honestly be labelled one
  product: "Small business loan · fixed rate",
  borrower: { name: "Mohana Devi", place: "Barhaj, Deoria, Uttar Pradesh" },
  officer: "R. Yadav",
  amount: 30000,
  processingFee: 600,
  months: 12,
  emi: 2860,
  lateFee: 250,
  foreclosure: { pct: 2, withinMonths: 6 },
  grievance: "1800-000-0000 (sample)",
}

/**
  Annual percentage rate the way the KFS states it: the monthly internal rate of return of
  "she receives the net amount, then pays the instalment every month", times twelve.
*/
export function apr(netReceived: number, emi: number, months: number): number {
  if (netReceived <= 0 || emi <= 0 || months <= 0 || emi * months <= netReceived) return 0
  const pv = (r: number) => (emi * (1 - Math.pow(1 + r, -months))) / r
  let lo = 1e-9,
    hi = 1
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2
    if (pv(mid) > netReceived) lo = mid
    else hi = mid
  }
  return Math.round(((lo + hi) / 2) * 12 * 1000) / 10
}

/**
  A percentage said as money she can picture: 2% is "₹2 on every ₹100". A percent that isn't
  whole is said on every ₹1,000 (2.5% is ₹25), or on every ₹10,000.
*/
export function chargePer(pct: number): { amount: number; per: number } {
  for (const per of [100, 1000, 10000]) {
    const a = (pct * per) / 100
    if (Math.abs(a - Math.round(a)) < 1e-9) return { amount: Math.round(a), per }
  }
  return { amount: Math.round(pct * 100), per: 10000 }
}

/** Everything she is taught, derived from the loan's own numbers. */
export function terms(loan: Loan) {
  const inHand = loan.amount - loan.processingFee
  const total = loan.emi * loan.months
  return { ...loan, inHand, total, cost: total - inHand, apr: apr(inHand, loan.emi, loan.months), charge: chargePer(loan.foreclosure.pct), grace: loan.graceDays ?? 0 }
}
export type Terms = ReturnType<typeof terms>

/** Plain-language problems with a loan's numbers, or [] if it's teachable. */
export function loanProblems(l: Loan): string[] {
  const p: string[] = []
  if (!(l.amount > 0)) p.push("Loan amount is missing")
  if (l.processingFee < 0 || l.processingFee >= l.amount) p.push("Processing fee must be less than the loan amount")
  if (!(Number.isInteger(l.months) && l.months >= 2 && l.months <= 120)) p.push("Months must be a whole number from 2 to 120")
  if (!(l.emi > 0)) p.push("Instalment is missing")
  else if (l.emi * l.months < l.amount - l.processingFee) p.push("The instalments add up to less than she receives: check the instalment")
  if (!(l.lateFee > 0)) p.push("Late fee is missing")
  if (!(l.foreclosure.pct >= 0 && l.foreclosure.pct <= 10)) p.push("Early payoff charge should be between 0% and 10%")
  else if (l.foreclosure.pct > 0 && !(Number.isInteger(l.foreclosure.withinMonths) && l.foreclosure.withinMonths >= 1 && l.foreclosure.withinMonths < l.months))
    p.push("The early payoff window must be shorter than the loan")
  if (l.graceDays !== undefined && !(Number.isInteger(l.graceDays) && l.graceDays >= 0 && l.graceDays <= 30)) p.push("Grace days must be a whole number from 0 to 30")
  if (l.dueDay !== undefined && !(Number.isInteger(l.dueDay) && l.dueDay >= 1 && l.dueDay <= 28)) p.push("The due day must be a date from 1 to 28")
  if (!l.borrower.name.trim()) p.push("Borrower's name is missing")
  return p
}

/** "Mohana Devi" → "Mohana". Her copy and the voice use the first name only. */
export const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] ?? ""

export type FactKind = "number" | "yesno"
export const KIND: Record<FactId, FactKind> = {
  inHand: "number",
  monthly: "number",
  total: "yesno",
  lateFee: "number",
  earlyPayoff: "yesno",
}

/** What each teach-back question checks: that she remembers an amount, or that she understands what a term means. */
export type CheckType = "recall" | "meaning"
export const CHECK: Record<FactId, CheckType> = {
  inHand: "recall",
  monthly: "recall",
  total: "meaning",
  lateFee: "recall",
  earlyPayoff: "meaning",
}
