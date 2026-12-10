// The same canonical form as src/lib/record.ts, so the server can recompute a record's code
// and refuse anything that was edited on the way. A test keeps the two in step.
const loanArr = (l) => {
  const a = [l.id, l.lender, l.product, l.amount, l.fee, l.months, l.emi, l.late, l.fcPct, l.fcWithin, l.grievance]
  // grace days and the due day are signed when entered; a loan without them keeps the code it always had
  return l.grace !== undefined || l.due !== undefined ? [...a, l.grace ?? 0, l.due ?? 0] : a
}

export function canonical(r) {
  const l = r.loan
  if (r.v === 3) {
    const v3 = [
      3,
      r.sid ?? "",
      loanArr(l),
      r.kfs ?? "",
      r.borrower,
      r.lang,
      [r.consent.voice, r.consent.keepAudio, r.consent.at ?? 0],
      r.started,
      r.sealed,
      r.facts.map((f) => [f.f, f.ok, f.n, f.g ?? "", f.d ?? 0, f.u ?? 0, f.h ?? 0, f.val, f.via]),
    ]
    // the scenario check, when it was the check: a record without one keeps the code it always had
    if (r.sc) v3.push(r.sc.map((x) => [x.l, x.f, x.c ?? -1, x.n ?? -1, x.ok]))
    return JSON.stringify(v3)
  }
  return JSON.stringify([
    r.v,
    [l.id, l.lender, l.product, l.amount, l.fee, l.months, l.emi, l.late, l.fcPct, l.fcWithin, l.grievance],
    r.borrower,
    r.lang,
    [r.consent.voice, r.consent.keepAudio],
    r.started,
    r.sealed,
    r.facts.map((f) => [f.f, f.ok, f.n, f.heard, f.val, f.via]),
  ])
}
