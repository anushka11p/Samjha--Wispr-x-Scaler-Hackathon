/*
  The lender's view. Why a lender pays for Samjha, on one page:
  - which fees borrowers don't understand (so branches can fix how they explain them)
  - which officers' borrowers really understand, and a flag when answers look coached
  - "dispute shield": type a loan ID and see exactly what the borrower said back, signed
  - every session exportable as CSV for audits
*/
import * as React from "react"
import { Link } from "react-router-dom"
import { AlertTriangle, ArrowLeft, BadgeCheck, Download, Search, ShieldCheck, Trophy } from "lucide-react"
import { Logo } from "@/components/app/parts"
import { API } from "@/voice/cloud"
import { cn, rupees } from "@/lib/utils"
import type { FactId } from "@/lib/kfs"

type FactStat = { fact: FactId; asked: number; firstTry: number; needsOfficer: number }
type Officer = { officer: string; branch: string; sessions: number; sealed: number; firstTry: number; facts: number; flags: number; avgMinutes: number; score: number }
type Stats = {
  sessions: number
  samples: number
  sealed: number
  sealedRate: number
  avgMinutes: number
  vouchers: number
  perFact: FactStat[]
  confusing: FactStat | null
  flagged: Array<{ id: string; loanId: string; officer: string; medianMs: number | null }>
  officers: Officer[]
  langs: Record<string, number>
  recent: Array<{ id: string; loanId: string; borrower: string; officer: string; outcome: string; lang: string; ended: number; sample: boolean; signed: boolean }>
}
type Lookup = {
  sessions: Array<{
    id: string
    loanId: string
    borrower: string
    officer: string
    lang: string
    outcome: string
    ended: number
    sample: boolean
    signatureValid: boolean | null
    hash?: string
    voucher?: string
    record?: { facts: Array<{ f: FactId; ok: 0 | 1; n: number; heard: string; val: number | boolean | null; via: string }> }
    facts: Array<{ f: FactId; tries: number; firstTry: boolean; passed: boolean }>
  }>
}

const FACT_NAME: Record<FactId, string> = { inHand: "Money in hand", monthly: "Monthly instalment", total: "Total to pay back", lateFee: "Late fee", earlyPayoff: "Early payoff charge" }
const LANG_NAME: Record<string, string> = { hi: "Hindi", mr: "Marathi", ta: "Tamil", en: "English" }
const pct = (x: number) => `${Math.round(x * 100)}%`

export default function LenderPage() {
  const [stats, setStats] = React.useState<Stats | null>(null)
  const [offline, setOffline] = React.useState(false)
  const [samples, setSamples] = React.useState(true)
  const [q, setQ] = React.useState("")
  const [found, setFound] = React.useState<Lookup | null>(null)

  const load = React.useCallback(async () => {
    try {
      const r = await fetch(`${API}/stats?samples=${samples ? 1 : 0}`, { cache: "no-store" })
      if (!r.ok) throw new Error()
      setStats(await r.json())
      setOffline(false)
    } catch {
      setOffline(true)
    }
  }, [samples])
  React.useEffect(() => {
    void load()
    const t = setInterval(load, 5000) // new sessions show up live during a demo
    return () => clearInterval(t)
  }, [load])

  const search = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!q.trim()) return
    const r = await fetch(`${API}/lookup?loan=${encodeURIComponent(q.trim())}`)
    setFound(r.ok ? await r.json() : { sessions: [] })
  }
  const clearSamples = async () => {
    await fetch(`${API}/demo/clear-samples`, { method: "POST" })
    void load()
  }
  const reseed = async () => {
    await fetch(`${API}/demo/reseed`, { method: "POST" })
    void load()
  }

  return (
    <div className="min-h-svh bg-paper text-forest">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 pt-5">
        <div className="flex items-center gap-4">
          <Link to="/">
            <Logo />
          </Link>
          <span className="hidden text-[14px] font-medium text-forest/70 sm:inline">Lender dashboard · Dhara Gramin Finance (demo)</span>
        </div>
        <Link to="/app" className="flex items-center gap-1.5 rounded-full px-3 py-2 text-[14px] font-medium text-forest/75 hover:text-forest">
          <ArrowLeft className="size-4" /> Back to the app
        </Link>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-16 pt-6">
        <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.02em]">Did your borrowers understand their loans?</h1>
        <p className="mt-1 text-[15px] text-forest/72">Every session from every branch, live. Right or wrong is decided by fixed rules against each borrower's own Key Facts Statement.</p>

        {offline ? (
          <div className="card mt-6 rounded-2xl p-5 text-[15px]">
            The dashboard needs the Samjha server, which isn't running here (this is the static demo). Run <span className="mono text-[12px]">docker compose up</span> and open http://localhost:8080/#/lender.
          </div>
        ) : null}

        {stats ? (
          <>
            {stats.samples ? (
              <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-haldi/20 px-4 py-2.5 text-[13.5px]">
                <span className="font-semibold">Includes {stats.samples} sample sessions</span>
                <span className="text-forest/70">so the charts aren't empty on day one. Real sessions are added as borrowers finish.</span>
                <span className="flex-1" />
                <button type="button" onClick={() => setSamples((x) => !x)} className="rounded-full px-3 py-1 font-medium ring-1 ring-forest/25">
                  {samples ? "Hide samples" : "Show samples"}
                </button>
                <button type="button" onClick={() => void clearSamples()} className="rounded-full px-3 py-1 font-medium ring-1 ring-forest/25">
                  Delete samples
                </button>
              </div>
            ) : (
              <div className="mt-4 text-right">
                <button type="button" onClick={() => void reseed()} className="text-[12.5px] font-medium text-teal">
                  Add sample sessions for a demo
                </button>
              </div>
            )}

            {/* ---------- headline numbers ---------- */}
            <section className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-5">
              {[
                ["Sessions", String(stats.sessions), "borrowers taken through Samjha"],
                ["Understood", pct(stats.sealedRate), `${stats.sealed} said all 5 facts back`],
                ["Time per borrower", `${stats.avgMinutes.toFixed(1)} min`, "from handover to stamp"],
                ["Rewards issued", String(stats.vouchers), `₹20 recharges · ${rupees(stats.vouchers * 20)} total`],
                ["Coaching flags", String(stats.flagged.length), "instant, perfect answers"],
              ].map(([k, v, d], i) => (
                <div key={k} className="card rounded-2xl p-4">
                  <div className="text-[12px] font-semibold uppercase text-forest/65">{k}</div>
                  <div className={cn("tabular mt-1 text-[30px] font-semibold leading-none", i === 4 && Number(v) > 0 ? "text-[#9a6a12]" : "")}>{v}</div>
                  <div className="mt-1.5 text-[12.5px] leading-snug text-forest/68">{d}</div>
                </div>
              ))}
            </section>

            {/* ---------- what confuses borrowers ---------- */}
            <section className="mt-6 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
              <div className="card rounded-2xl p-5">
                <h2 className="text-[18px] font-semibold">Which facts borrowers understand on the first try</h2>
                <div className="mt-4 space-y-3">
                  {[...stats.perFact]
                    .sort((a, b) => a.firstTry - b.firstTry)
                    .map((f) => (
                      <div key={f.fact}>
                        <div className="flex justify-between text-[14px]">
                          <span className="font-medium">{FACT_NAME[f.fact]}</span>
                          <span className="tabular font-semibold">{pct(f.firstTry)}</span>
                        </div>
                        <div className="mt-1 h-3 rounded-full bg-forest/[0.08]">
                          <div className={cn("h-full rounded-full", f.fact === stats.confusing?.fact ? "bg-haldi" : "bg-moss")} style={{ width: `${Math.max(2, f.firstTry * 100)}%` }} />
                        </div>
                      </div>
                    ))}
                </div>
              </div>
              <div className="card flex flex-col rounded-2xl p-5">
                <h2 className="flex items-center gap-2 text-[18px] font-semibold">
                  <AlertTriangle className="size-5 text-[#9a6a12]" /> What to fix at the branch
                </h2>
                {stats.confusing ? (
                  <p className="mt-3 text-[15px] leading-relaxed">
                    <b>{FACT_NAME[stats.confusing.fact]}</b> is the least understood: only {pct(stats.confusing.firstTry)} of borrowers get it right the first time. Officers should explain it with an example before handing over the phone. Borrowers who don't understand a fee are the ones who later say "I was never told".
                  </p>
                ) : (
                  <p className="mt-3 text-[15px] text-forest/70">Not enough sessions yet.</p>
                )}
                <div className="mt-auto pt-4 text-[13px] text-forest/70">
                  Languages:{" "}
                  {Object.entries(stats.langs)
                    .map(([l, n]) => `${LANG_NAME[l] ?? l} ${n}`)
                    .join(" · ")}
                </div>
              </div>
            </section>

            {/* ---------- officers ---------- */}
            <section className="card mt-4 overflow-x-auto rounded-2xl p-5">
              <h2 className="flex items-center gap-2 text-[18px] font-semibold">
                <Trophy className="size-5 text-teal" /> Officer leaderboard
              </h2>
              <p className="mt-1 text-[13px] text-forest/70">Score = borrowers who understood (40%), first-try answers (30%), and no coaching flags (30%). It is recognition for explaining well, never a loan target.</p>
              <table className="mt-3 w-full min-w-[640px] text-left text-[14px]">
                <thead className="text-[12px] uppercase text-forest/65">
                  <tr>
                    <th className="py-2 font-semibold">Officer</th>
                    <th className="font-semibold">Branch</th>
                    <th className="font-semibold">Sessions</th>
                    <th className="font-semibold">Understood</th>
                    <th className="font-semibold">First try</th>
                    <th className="font-semibold">Avg time</th>
                    <th className="font-semibold">Flags</th>
                    <th className="text-right font-semibold">Score</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.officers.map((o, i) => (
                    <tr key={o.officer} className="border-t border-line">
                      <td className="py-2.5 font-semibold">
                        {i === 0 ? "🥇 " : i === 1 ? "🥈 " : i === 2 ? "🥉 " : ""}
                        {o.officer}
                      </td>
                      <td>{o.branch}</td>
                      <td className="tabular">{o.sessions}</td>
                      <td className="tabular">{pct(o.sessions ? o.sealed / o.sessions : 0)}</td>
                      <td className="tabular">{pct(o.facts ? o.firstTry / o.facts : 0)}</td>
                      <td className="tabular">{o.avgMinutes.toFixed(1)} min</td>
                      <td className={cn("tabular", o.flags ? "font-semibold text-[#9a6a12]" : "")}>{o.flags}</td>
                      <td className="tabular text-right text-[16px] font-semibold">{o.score}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {stats.flagged.length ? (
                <p className="mt-3 rounded-xl bg-haldi/15 px-3 py-2 text-[13.5px]">
                  <b>Coaching check:</b> {stats.flagged.length} sessions had all five answers right in under 1.5 seconds each, which is faster than people think. Mostly under{" "}
                  {Object.entries(stats.flagged.reduce<Record<string, number>>((m, f) => ((m[f.officer] = (m[f.officer] || 0) + 1), m), {}))
                    .sort((a, b) => b[1] - a[1])[0]?.[0]}
                  . Worth a visit.
                </p>
              ) : null}
            </section>

            {/* ---------- dispute shield ---------- */}
            <section className="mt-4 grid gap-4 lg:grid-cols-[1fr_1fr]">
              <div className="card rounded-2xl p-5">
                <h2 className="flex items-center gap-2 text-[18px] font-semibold">
                  <ShieldCheck className="size-5 text-teal" /> Dispute shield
                </h2>
                <p className="mt-1 text-[13.5px] text-forest/72">A borrower says she was never told about a fee? Look up her loan and hear what she said back, with the lender's signature.</p>
                <form onSubmit={search} className="mt-3 flex gap-2">
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Loan ID, e.g. DHR-2026-0417" className="min-w-0 flex-1 rounded-full bg-forest/[0.06] px-4 py-2.5 text-[14px] outline-none" />
                  <button type="submit" className="flex items-center gap-1.5 rounded-full bg-forest px-4 text-[14px] font-medium text-cream">
                    <Search className="size-4" /> Look up
                  </button>
                </form>
                {found ? (
                  found.sessions.length ? (
                    <div className="mt-3 space-y-3">
                      {found.sessions.slice(0, 3).map((s) => (
                        <div key={s.id} className="rounded-xl bg-forest/[0.045] p-3 text-[13.5px]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold">
                              {s.borrower} · {LANG_NAME[s.lang] ?? s.lang} · {new Date(s.ended).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                            </span>
                            {s.signatureValid ? (
                              <span className="flex items-center gap-1 font-semibold text-teal">
                                <BadgeCheck className="size-4" /> Signed, untouched
                              </span>
                            ) : (
                              <span className="text-forest/65">{s.outcome === "sealed" ? "not signed" : "not finished: officer explained in person"}</span>
                            )}
                          </div>
                          {s.record ? (
                            <ul className="mt-2 space-y-0.5">
                              {s.record.facts.map((f) => (
                                <li key={f.f}>
                                  {f.ok ? "✓" : "✗"} {FACT_NAME[f.f]}: she said <b>“{f.heard}”</b>
                                  {typeof f.val === "number" ? ` (${rupees(f.val)})` : ""} · {f.n} {f.n === 1 ? "try" : "tries"}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <ul className="mt-2 space-y-0.5">
                              {s.facts.map((f) => (
                                <li key={f.f}>
                                  {f.passed ? "✓" : "✗"} {FACT_NAME[f.f]} · {f.tries} {f.tries === 1 ? "try" : "tries"}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 text-[13.5px] text-forest/70">No session found for that loan ID.</p>
                  )
                ) : null}
              </div>

              <div className="card rounded-2xl p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-[18px] font-semibold">Latest sessions</h2>
                  <a href={`${API}/export.csv`} className="flex items-center gap-1.5 text-[13px] font-semibold text-teal">
                    <Download className="size-4" /> Export CSV
                  </a>
                </div>
                <ul className="mt-3 divide-y divide-line text-[13.5px]">
                  {stats.recent.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-2 py-2">
                      <button type="button" className="min-w-0 truncate text-left" onClick={() => (setQ(r.loanId), void fetch(`${API}/lookup?loan=${encodeURIComponent(r.loanId)}`).then((x) => x.json()).then(setFound))}>
                        <span className="font-semibold">{r.borrower}</span> · {r.loanId} · {r.officer}
                        {r.sample ? <span className="ml-1 rounded bg-haldi/25 px-1 text-[11px]">sample</span> : null}
                      </button>
                      <span className={cn("shrink-0 font-semibold", r.outcome === "sealed" ? "text-teal" : "text-[#9a6a12]")}>{r.outcome === "sealed" ? (r.signed ? "Understood · signed" : "Understood") : "Officer explained"}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </>
        ) : !offline ? (
          <div className="mt-8 text-forest/70">Loading…</div>
        ) : null}
      </main>
    </div>
  )
}
