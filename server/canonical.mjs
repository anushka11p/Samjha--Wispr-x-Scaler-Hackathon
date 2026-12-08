// The same canonical form as src/lib/record.ts, so the server can recompute a record's code
// and refuse anything that was edited on the way. A test keeps the two in step.
export function canonical(r) {
  const l = r.loan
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
