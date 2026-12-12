/*
  The lender's view. Why a lender pays for Samjha, on one page:
  - completed, needing help, incomplete, unresolved gaps and speech issues, counted apart
  - which facts borrowers don't understand (so branches can fix how they explain them)
  - per language: how sessions went, with speech-recognition trouble shown as ours, not hers
  - officer coaching: what each officer should explain better, and a flag when answers look coached;
    never a time, a pass rate or a ranking, so handing a hard case back never counts against anyone
  - by branch (five sessions or more): where explanations need work, never who struggled
  - time and effort measured apart, as medians against targets, never as a claim
  - "dispute shield": type a loan ID and see how each fact was understood, signed
  - every session exportable as CSV for audits (behind DASHBOARD_KEY when the server sets one)
*/
import * as React from "react"
import { Link } from "react-router-dom"
import { AlertTriangle, ArrowLeft, BadgeCheck, Building2, Check, Download, GraduationCap, Languages, Lock, Search, ShieldCheck, Smartphone, Timer, X } from "lucide-react"
import { Logo } from "@/components/app/parts"
import { API } from "@/voice/cloud"
import { SITUATIONAL } from "@/lib/scenarios"
import { guessLine, guessOf } from "@/lib/guess"
import { cn, rupees } from "@/lib/utils"
import type { FactId } from "@/lib/kfs"

type FactStat = { fact: FactId; check?: "recall" | "meaning"; asked: number; firstTry: number; needsOfficer: number; approx: number; clarified: number; unclearPer: number; open: number }
/** What to explain better and the audit flags: no time, no pass rate, nothing to rank by */
type Officer = { officer: string; branch: string; sessions: number; facts: number; flags: number; overrides?: number; focus: FactId | null }
/** A branch with five sessions or more: the facts that needed a second explanation, as a share of its sessions */
type Branch = { branch: string; sessions: number; clarify: Array<{ fact: FactId; share: number }> }
/** Medians of the sessions that measured each (ms), and counts per session */
type Time = {
  profile: { ms: number | null; n: number }
  check: { ms: number | null; n: number }
  elapsed: { ms: number | null; n: number }
  repeats: { perSession: number | null; n: number }
  micFails: { perSession: number | null; n: number }
}
type Rule = "inGrace" | "afterGrace" | "instalment" | "total" | "payoffCharged" | "payoffFree"
type HowWent = { asked: number; choiceRight: number; numberRight: number }
/** The officer stopped the check from the console, with a reason typed in */
type Override = { id: string; loanId: string; officer: string; lang: string; reason: string; at: number; status: string; facts: FactId[]; sample?: boolean }
type LangRow = { lang: string; sessions: number; sealedRate: number; firstTry: number; approx: number; unclearPerSession: number; speechIssues: number; unresolved?: number }
type Recent = {
  id: string
  loanId: string
  borrower: string
  officer: string
  outcome: string
  lang: string
  ended: number
  sample: boolean
  signed: boolean
  consent: string
  disclosed: number
  exact: number
  approx: number
  open: number
  helped: number
  unclear: number
  needsReview: boolean
  flags?: string[]
  qr: boolean
}
type Honesty = {
  sessions: number
  trapAsked: number
  trapCaught: number
  notSure: number
  officerAway: number
  aprMismatch: number
}
const FLAG_NAME: Record<string, string> = {
  "agreed-to-wrong": "Said yes when the answer was no",
  "apr-mismatch": "Printed APR differs",
}
type Stats = {
  sessions: number
  samples: number
  sealed: number
  sealedRate: number
  completed: number
  needingHelp: number
  incomplete: number
  unresolvedGaps: number
  speechIssues: number
  vouchers: number
  perFact: FactStat[]
  understanding?: Record<"recall" | "meaning", { asked: number; firstTry: number; understood: number }>
  honesty?: Honesty
  confusing: FactStat | null
  flagged: Array<{ id: string; loanId: string; officer: string; medianMs: number | null }>
  officers: Officer[]
  langs: Record<string, number>
  languages: LangRow[]
  recent: Recent[]
  /** Sarathi's red days, with her yes: a support queue, never collections */
  support?: { open: number; done: number; byReason: Record<Reason, number> }
  scenario?: { sessions: number; byLight: Record<Light, HowWent>; byRule?: Record<Rule, HowWent> }
  minutesByMode?: { recall: number; scenario: number }
  time?: Time
  branches?: Branch[]
  /** branches held back because they had fewer than five sessions */
  branchesHidden?: number
  overrides?: Override[]
  /** running totals by kind of work, sent in batches with nothing that names her */
  byArchetype?: Array<{ archetype: string; sessions: number; sealedRate: number }>
  /** kinds of work held back because fewer than five sessions had them */
  byArchetypeHidden?: number
}
type Light = "green" | "amber" | "red"
const RULES: Rule[] = ["inGrace", "afterGrace", "instalment", "total", "payoffCharged", "payoffFree"]
const RULE_NAME: Record<Rule, string> = {
  inGrace: "Late, inside the grace days",
  afterGrace: "Late, past the grace days",
  instalment: "The instalment",
  total: "All she pays back",
  payoffCharged: "Paying off early, with a charge",
  payoffFree: "Paying off early, no charge",
}
/** A duration for people: seconds under a minute and a half, else minutes */
const dur = (ms: number | null) => (ms === null ? "–" : ms < 90_000 ? `${Math.round(ms / 1000)} s` : `${(ms / 60000).toFixed(1)} min`)
const each = (n: number | null) => (n === null ? "–" : n.toFixed(1))
type Reason = "sarathi" | "twoLate" | "noMoney"
type SupportItem = { id: string; loanId: string; lang: string; reason: Reason; at: number; status: "open" | "done"; sample?: boolean }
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
    record?: { v: number; kfs?: string; facts: Array<{ f: FactId; ok: 0 | 1; n: number; heard?: string; g?: "exact" | "approx"; val: number | boolean | null; via: string; h?: 0 | 1 }>; sc?: Array<{ l: string; f: FactId; c: 0 | 1 | null; n: 0 | 1 | null; ok: 0 | 1 }> }
    facts: Array<{ f: FactId; tries: number; firstTry: boolean; passed: boolean; grade?: "exact" | "approx" | null; helped?: boolean; askedOfficer?: boolean; unclear?: number }>
    /** the scenario check: situations from her life instead of the five questions */
    mode?: "recall" | "scenario"
    scenarios?: Array<{ light: "green" | "amber" | "red"; fact: FactId; choiceOk: boolean; numberOk: boolean | null; ok: boolean }>
  }>
}

const FACT_NAME: Record<FactId, string> = { inHand: "Money in hand", monthly: "Monthly instalment", total: "Total to pay back", lateFee: "Late fee", earlyPayoff: "Early payoff charge" }
const LANG_NAME: Record<string, string> = { hi: "Hindi", mr: "Marathi", ta: "Tamil", kn: "Kannada", bn: "Bengali", te: "Telugu", gu: "Gujarati", pa: "Punjabi", ml: "Malayalam", or: "Odia", en: "English" }
const pct = (x: number) => `${Math.round(x * 100)}%`
const OUTCOME: Record<string, string> = { sealed: "Completed", handback: "Needs officer", incomplete: "Incomplete" }

const KEY_STORE = "samjha.dashboardKey"
const readKey = () => {
  try {
    return localStorage.getItem(KEY_STORE) ?? ""
  } catch {
    return ""
  }
}

function GradeBadge({ g, ok, explained }: { g?: "exact" | "approx" | null; ok: boolean; explained?: boolean }) {
  if (explained) return <span className="rounded-full bg-forest/[0.08] px-2 py-0.5 text-[12.5px] font-semibold">Explained, not asked</span>
  if (!ok) return <span className="rounded-full bg-rose/25 px-2 py-0.5 text-[12.5px] font-semibold">Unresolved</span>
  return g === "approx" ? <span className="rounded-full bg-haldi/35 px-2 py-0.5 text-[12.5px] font-semibold">Approximate</span> : <span className="rounded-full bg-moss/35 px-2 py-0.5 text-[12.5px] font-semibold">Exact</span>
}

const LIGHT_NAME = { green: "pay on time", amber: "pay inside the grace days", red: "tell the officer early" } as const
const LAMP: Record<Light, string> = { red: "#c4553f", amber: "#e0a526", green: "#4f8a3c" }
const LIGHT_TITLE: Record<Light, string> = { green: "Pay now", amber: "Wait for the money", red: "Tell the officer early" }
const REASON_NAME: Record<Reason, string> = { sarathi: "Short before the due date (asked Sarathi)", twoLate: "Two late payments", noMoney: "Said there's no money, on the reminder call" }
const ARCHETYPE_NAME: Record<string, string> = { dairy: "Dairy", vendor: "Selling (vendor)", tailoring: "Tailoring", dailyWage: "Daily wages", farming: "Farming", kirana: "Shop (kirana)", salaried: "Salaried", other: "Other work" }
/** The scenario check, as the lender sees it: each situation's right answer and how she did. Never the story or her work. */
function Situations({ list }: { list: NonNullable<Lookup["sessions"][number]["scenarios"]> }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[13px]">
      <span className="font-semibold">Situations:</span>
      {list.map((x, i) => (
        <span key={i} className={cn("rounded-full px-2 py-0.5 font-medium", x.ok ? "bg-moss/35" : "bg-rose/25")}>
          {x.ok ? "right" : x.choiceOk ? "choice right, amount wrong" : "wrong choice"}: {LIGHT_NAME[x.light]}, then {FACT_NAME[x.fact].toLowerCase()}
        </span>
      ))}
    </div>
  )
}

export default function LenderPage() {
  const [stats, setStats] = React.useState<Stats | null>(null)
  const [offline, setOffline] = React.useState(false)
  const [samples, setSamples] = React.useState(true)
  const [q, setQ] = React.useState("")
  const [found, setFound] = React.useState<Lookup | null>(null)
  const [key, setKey] = React.useState(readKey)
  const [locked, setLocked] = React.useState(false)
  const [supportItems, setSupportItems] = React.useState<SupportItem[]>([])
  const headers = React.useMemo(() => (key ? { "x-dashboard-key": key } : undefined), [key])

  const load = React.useCallback(async () => {
    try {
      const r = await fetch(`${API}/stats?samples=${samples ? 1 : 0}`, { cache: "no-store", headers })
      if (r.status === 401) {
        setLocked(true)
        setOffline(false)
        return
      }
      if (!r.ok) throw new Error()
      setStats(await r.json())
      setLocked(false)
      setOffline(false)
      const q = await fetch(`${API}/support`, { cache: "no-store", headers })
      if (q.ok) setSupportItems(((await q.json()).items as SupportItem[]).filter((x) => samples || !x.sample))
    } catch {
      setOffline(true)
    }
  }, [samples, headers])
  React.useEffect(() => {
    void load()
    const t = setInterval(load, 5000) // new sessions show up live during a demo
    return () => clearInterval(t)
  }, [load])

  const search = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!q.trim()) return
    lookup(q.trim())
  }
  const lookup = (loan: string) =>
    void fetch(`${API}/lookup?loan=${encodeURIComponent(loan)}`, { headers })
      .then((r) => (r.ok ? r.json() : { sessions: [] }))
      .then(setFound)
  const supportDone = async (id: string) => {
    await fetch(`${API}/support/done`, { method: "POST", headers: { "content-type": "application/json", ...(headers ?? {}) }, body: JSON.stringify({ id }) })
    void load()
  }
  const clearSamples = async () => {
    await fetch(`${API}/demo/clear-samples`, { method: "POST", headers })
    void load()
  }
  const reseed = async () => {
    await fetch(`${API}/demo/reseed`, { method: "POST", headers })
    void load()
  }
  const saveKey = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const k = String(new FormData(e.currentTarget).get("key") || "").trim()
    try {
      localStorage.setItem(KEY_STORE, k)
    } catch {
      /* private mode: kept for this visit */
    }
    setKey(k)
  }
  const csvHref = `${API}/export.csv${key ? `?key=${encodeURIComponent(key)}` : ""}`

  return (
    <div className="min-h-svh bg-paper text-forest">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 pt-5">
        <div className="flex items-center gap-4">
          <Link to="/">
            <Logo />
          </Link>
          <span className="hidden items-center gap-2 sm:flex">
            <span className="text-[15px] font-semibold">Lender dashboard</span>
            <span className="rounded-full bg-forest/[0.06] px-3 py-1 text-[13px] font-medium text-forest/75">Dhara Gramin Finance (demo)</span>
          </span>
        </div>
        <Link to="/app" className="flex items-center gap-1.5 rounded-full px-3 py-2 text-[14px] font-medium text-forest/75 hover:text-forest">
          <ArrowLeft className="size-4" /> Back to the app
        </Link>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-16 pt-10">
        <h1 className="h-section max-w-3xl">Did your borrowers understand their loans?</h1>
        <p className="mt-4 max-w-[62ch] text-[17px] leading-relaxed text-forest/72">Every session from every branch, live. Right or wrong is decided by fixed rules against each borrower's own Key Facts Statement.</p>

        {locked ? (
          <form onSubmit={saveKey} className="card mt-6 flex max-w-xl flex-wrap items-center gap-3 rounded-2xl p-5 text-[15px]">
            <Lock className="size-5 text-teal" />
            <span className="flex-1">This dashboard is protected. Enter the dashboard key your administrator set on the server.</span>
            <input name="key" type="password" autoComplete="off" className="min-w-0 flex-1 rounded-full bg-forest/[0.06] px-4 py-2.5 text-[14px] outline-none" placeholder="Dashboard key" />
            <button type="submit" className="rounded-full bg-forest px-4 py-2.5 text-[14px] font-medium text-cream">
              Open
            </button>
          </form>
        ) : null}

        {offline ? (
          <div className="card mt-6 rounded-2xl p-5 text-[15px]">
            The dashboard needs the Samjha server, which isn't running here (this is the static demo). Run <span className="mono text-[13px]">docker compose up</span> and open http://localhost:8080/#/lender.
          </div>
        ) : null}

        {stats ? (
          <>
            {stats.samples ? (
              <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-haldi/20 px-4 py-2.5 text-[14.5px]">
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
            <section className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              {(
                [
                  ["Completed", String(stats.completed), `${pct(stats.sealedRate)} of ${stats.sessions} sessions: all five facts said back`, false],
                  ["Needing help", String(stats.needingHelp), "officer is explaining in person", stats.needingHelp > 0],
                  ["Incomplete", String(stats.incomplete), "stopped partway; never counted as done", stats.incomplete > 0],
                  ["Unresolved gaps", String(stats.unresolvedGaps), "facts still to be understood", stats.unresolvedGaps > 0],
                  ["Speech issues", String(stats.speechIssues), "sessions where we often couldn't hear the answer", false],
                  ["Coaching flags", String(stats.flagged.length), "instant, perfect answers", stats.flagged.length > 0],
                ] as const
              ).map(([k, v, d, warn]) => (
                <div key={k} className="card rounded-2xl p-5">
                  <div className="text-[14px] font-semibold text-forest/70">{k}</div>
                  <div className={cn("display tabular mt-2 text-[38px] font-semibold leading-none tracking-tight", warn ? "text-haldi-ink" : "")}>{v}</div>
                  <div className="mt-2 text-[14px] leading-snug text-forest/70">{d}</div>
                </div>
              ))}
            </section>
            <p className="mt-2 text-[13.5px] text-forest/60">
              {stats.vouchers} rewards issued ({rupees(stats.vouchers * 20)} in ₹20 recharges).
            </p>

            {/* ---------- what confuses borrowers ---------- */}
            <section className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-[1.2fr_0.8fr] [&>*]:min-w-0">
              <div className="card rounded-2xl p-5">
                <h2 className="text-[20px] font-semibold tracking-[-0.01em]">Fact by fact</h2>
                <p className="mt-1 text-[14px] text-forest/70">First try, close-but-not-exact answers, facts that needed a second explanation, and those left for the officer.</p>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[600px] text-left text-[14px]">
                    <thead className="text-forest/65">
                      <tr>
                        <th className="py-2 font-semibold">Fact</th>
                        <th className="font-semibold">Checks</th>
                        <th className="font-semibold">First try</th>
                        <th className="font-semibold">Approximate</th>
                        <th className="font-semibold">Clarified</th>
                        <th className="font-semibold">Officer</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...stats.perFact]
                        .sort((a, b) => a.firstTry - b.firstTry)
                        .map((f) => (
                          <tr key={f.fact} className="border-t border-line">
                            <td className="py-2.5 font-medium">
                              <span className="flex items-center gap-2">
                                <span className={cn("size-2.5 shrink-0 rounded-full", f.fact === stats.confusing?.fact ? "bg-haldi" : "bg-moss")} />
                                {FACT_NAME[f.fact]}
                              </span>
                            </td>
                            <td className="text-forest/75">{f.check === "meaning" ? "Meaning" : "Amount"}</td>
                            <td className="tabular font-semibold">{pct(f.firstTry)}</td>
                            <td className="tabular">{pct(f.approx)}</td>
                            <td className="tabular">{pct(f.clarified)}</td>
                            <td className="tabular">{pct(f.needsOfficer)}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="card flex flex-col rounded-2xl p-5">
                <h2 className="flex items-center gap-2 text-[20px] font-semibold tracking-[-0.01em]">
                  <AlertTriangle className="size-5 text-haldi-ink" /> What to fix at the branch
                </h2>
                {stats.confusing ? (
                  <p className="mt-3 text-[15px] leading-relaxed">
                    <b>{FACT_NAME[stats.confusing.fact]}</b> is the least understood: only {pct(stats.confusing.firstTry)} of borrowers get it right the first time. Officers could explain it with an example before handing over the phone: a fee she doesn't understand now is one she may later say she was never told about.
                  </p>
                ) : (
                  <p className="mt-3 text-[15px] text-forest/70">Not enough sessions yet.</p>
                )}
                {stats.understanding ? (
                  <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4">
                    {(
                      [
                        ["recall", "Remembers the amounts", "what reaches her hand, the monthly instalment, the late fee"],
                        ["meaning", "Understands the terms", "she pays back more than she borrowed; when early payoff costs extra"],
                      ] as const
                    ).map(([k, title, d]) => (
                      <div key={k}>
                        <div className="text-[14px] font-semibold text-forest/70">{title}</div>
                        <div className="display tabular mt-1 text-[30px] font-semibold leading-none">{pct(stats.understanding![k].firstTry)}</div>
                        <div className="mt-1 text-[13px] leading-snug text-forest/65">first try; {pct(stats.understanding![k].understood)} in the end. Checks {d}.</div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </section>

            {/* ---------- is she really following? ---------- */}
            {stats.honesty && stats.honesty.sessions > 0 ? (
              <section className="card mt-4 rounded-2xl p-5">
                <h2 className="text-[20px] font-semibold tracking-[-0.01em]">Is she following, or just saying yes?</h2>
                <p className="mt-1 max-w-[72ch] text-[14px] leading-relaxed text-forest/70">
                  A borrower who doesn't follow often agrees with everything. Sakhi catches that without asking her anything extra: one of her two yes-or-no questions always has "no" for its answer, and a wrong answer is asked again the same way, so agreeing can't get through. None of these block a loan. They tell you where to look.
                </p>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  {(
                    [
                      ["Said no when the answer was no", stats.honesty.trapCaught, `of ${stats.honesty.trapAsked} asked "will you pay back only what you borrowed?" or similar`],
                      ["Officer stepped away", stats.honesty.officerAway, `of ${stats.honesty.sessions} sessions, so the answers were hers`],
                    ] as const
                  ).map(([title, v, d]) => (
                    <div key={title}>
                      <div className="text-[14px] font-semibold text-forest/70">{title}</div>
                      <div className="display tabular mt-1 text-[30px] font-semibold leading-none">{pct(v)}</div>
                      <div className="mt-1 text-[13px] leading-snug text-forest/65">{d}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-5 grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
                  <div>
                    <div className="text-[14px] font-semibold text-forest/70">She said "I'm not sure"</div>
                    <p className="mt-1 text-[14.5px] leading-relaxed">
                      <b>{stats.honesty.notSure}</b> times. Sakhi thanks her and tells it a simpler way; if she is still unsure, the officer explains it in person, so she never goes round in circles.
                      {stats.honesty.aprMismatch ? ` In ${stats.honesty.aprMismatch} sessions the APR printed on the paper didn't match the loan's own numbers.` : ""}
                    </p>
                  </div>
                </div>
              </section>
            ) : null}

            {/* ---------- situations from her life ---------- */}
            {stats.scenario && stats.scenario.sessions > 0 ? (
              <section className="card mt-4 rounded-2xl p-5">
                <h2 className="text-[20px] font-semibold tracking-[-0.01em]">Situations from her life</h2>
                <p className="mt-1 max-w-[72ch] text-[14px] leading-relaxed text-forest/70">
                  {stats.scenario.sessions} borrowers were checked with situations from their own work instead of the five questions: what they would do, then one amount from their loan. The right choice comes from the same fixed rule Sarathi uses after the loan, never from a model.
                </p>
                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                  {(["green", "amber", "red"] as const).map((l) => {
                    const x = stats.scenario!.byLight[l]
                    return (
                      <div key={l}>
                        <div className="flex items-start gap-2 text-[14px] font-semibold text-forest/70 sm:min-h-[2.6em]">
                          <span className="mt-[5px] size-2.5 shrink-0 rounded-full" style={{ background: LAMP[l] }} /> {LIGHT_TITLE[l]}
                        </div>
                        <div className="display tabular mt-1 text-[30px] font-semibold leading-none">{x.asked ? pct(x.choiceRight) : "–"}</div>
                        <div className="mt-1 text-[13px] leading-snug text-forest/65">
                          {x.asked ? `chose right, of ${x.asked} situations${l === "amber" ? " (money comes inside the grace days)" : ""}; then ${pct(x.numberRight)} said the amount right` : "none asked yet"}
                        </div>
                      </div>
                    )
                  })}
                </div>
                {stats.scenario.byRule ? (
                  <div className="mt-5 border-t border-line pt-4">
                    <div className="text-[14px] font-semibold text-forest/70">By the rule from her paper, hardest first</div>
                    <ul className="mt-1.5 divide-y divide-line">
                      {RULES.filter((r) => stats.scenario!.byRule![r].asked > 0)
                        .sort((a, b) => stats.scenario!.byRule![a].choiceRight - stats.scenario!.byRule![b].choiceRight)
                        .map((r) => {
                          const x = stats.scenario!.byRule![r]
                          return (
                            <li key={r} className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5 text-[14px]">
                              <span className="font-medium">{RULE_NAME[r]}</span>
                              <span className="tabular text-forest/70">
                                {pct(x.choiceRight)} chose right, of {x.asked}; then {pct(x.numberRight)} said the amount
                              </span>
                            </li>
                          )
                        })}
                    </ul>
                  </div>
                ) : null}
                <div className="mt-5 grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
                  {stats.minutesByMode ? (
                    <div>
                      <div className="text-[14px] font-semibold text-forest/70">Minutes with each borrower</div>
                      <p className="mt-1 text-[14.5px] leading-relaxed">
                        Situations: <b>{stats.minutesByMode.scenario.toFixed(1)} min</b>. Five questions: <b>{stats.minutesByMode.recall.toFixed(1)} min</b>. The situations take longer: her life profile adds four short questions first.
                      </p>
                    </div>
                  ) : null}
                  <div>
                    <div className="text-[14px] font-semibold text-forest/70">Missed most</div>
                    <p className="mt-1 text-[14.5px] leading-relaxed">
                      {[...stats.perFact]
                        .filter((p) => p.asked > 0)
                        .sort((a, b) => a.firstTry - b.firstTry)
                        .slice(0, 2)
                        .map((p) => `${FACT_NAME[p.fact]}: ${pct(1 - p.firstTry)} not right the first time`)
                        .join(". ")}
                      .
                    </p>
                  </div>
                </div>
              </section>
            ) : null}

            {/* ---------- by kind of work ---------- */}
            {stats.byArchetype && stats.byArchetype.length ? (
              <section className="card mt-4 rounded-2xl p-5">
                <h2 className="text-[20px] font-semibold tracking-[-0.01em]">By kind of work</h2>
                <p className="mt-1 max-w-[72ch] text-[14px] leading-relaxed text-forest/70">
                  Running totals only. Each phone sends her kind of work and whether the check sealed, three sessions at a time and shuffled, with no loan, no session and no time. Her life profile itself never leaves the phone. A kind of work with fewer than five sessions isn't shown. These totals show where explanations need work, and are never an input to who gets a loan or at what price.
                </p>
                <div className="mt-4 space-y-2.5">
                  {stats.byArchetype.map((a) => (
                    <div key={a.archetype} className="grid grid-cols-[9rem_1fr_9rem] items-center gap-3 text-[14px]">
                      <span className="font-medium">{ARCHETYPE_NAME[a.archetype] ?? a.archetype}</span>
                      <span className="h-2.5 overflow-hidden rounded-full bg-forest/[0.08]">
                        <span className="block h-full rounded-full bg-moss" style={{ width: pct(a.sealedRate) }} />
                      </span>
                      <span className="tabular text-forest/70">
                        {pct(a.sealedRate)} sealed, of {a.sessions}
                      </span>
                    </div>
                  ))}
                </div>
                {stats.byArchetypeHidden ? <p className="mt-3 text-[13px] text-forest/60">{stats.byArchetypeHidden === 1 ? "1 kind of work" : `${stats.byArchetypeHidden} kinds of work`} held back: fewer than five sessions.</p> : null}
              </section>
            ) : null}

            {/* ---------- support queue ---------- */}
            {stats.support ? (
              <section className="card mt-4 rounded-2xl p-5">
                <h2 className="text-[20px] font-semibold tracking-[-0.01em]">Support queue</h2>
                <p className="mt-1 max-w-[72ch] text-[14px] leading-relaxed text-forest/70">
                  Borrowers who asked Sarathi "should I pay?" on a day they were short, and said yes to a call before the due date. This is a support queue, never collections: it shows who and why, never what she has or earns.
                </p>
                <div className="mt-4 flex flex-wrap items-baseline gap-x-6 gap-y-2">
                  <div>
                    <span className="display tabular text-[30px] font-semibold">{stats.support.open}</span> <span className="text-[14px] text-forest/70">to call</span>
                  </div>
                  <div>
                    <span className="display tabular text-[30px] font-semibold">{stats.support.done}</span> <span className="text-[14px] text-forest/70">called</span>
                  </div>
                  {(Object.keys(REASON_NAME) as Reason[]).map((r) => (
                    <span key={r} className="rounded-full bg-forest/[0.06] px-3 py-1 text-[13px]">
                      {REASON_NAME[r]}: <b className="tabular">{stats.support!.byReason[r]}</b>
                    </span>
                  ))}
                </div>
                {supportItems.some((x) => x.status === "open") ? (
                  <ul className="mt-4 divide-y divide-line border-t border-line">
                    {supportItems
                      .filter((x) => x.status === "open")
                      .map((x) => (
                        <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-[14px]">
                          <span className="mono font-medium">{x.loanId}</span>
                          <span className="rounded-full bg-forest/[0.06] px-2 py-0.5 text-[12.5px]">{LANG_NAME[x.lang] ?? x.lang}</span>
                          <span className="text-forest/75">{REASON_NAME[x.reason]}</span>
                          {x.sample ? <span className="rounded-full bg-haldi/35 px-2 py-0.5 text-[12px] font-semibold">sample</span> : null}
                          <span className="text-forest/55">{new Date(x.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                          <button type="button" onClick={() => void supportDone(x.id)} className="ml-auto rounded-full px-3 py-1 text-[13px] font-medium ring-1 ring-line hover:bg-forest/[0.04]">
                            Called her
                          </button>
                        </li>
                      ))}
                  </ul>
                ) : null}
              </section>
            ) : null}

            {/* ---------- languages ---------- */}
            <section className="card mt-4 overflow-x-auto rounded-2xl p-5">
              <h2 className="flex items-center gap-2 text-[20px] font-semibold tracking-[-0.01em]">
                <Languages className="size-5 text-teal" /> By language
              </h2>
              <p className="mt-1 max-w-[70ch] text-[14px] text-forest/70">
                Speech issues count answers our recogniser couldn't make out. They measure how well Samjha hears that language, not how well borrowers understand. Small numbers in a language are not a pattern.
              </p>
              <table className="mt-3 w-full min-w-[680px] text-left text-[14px]">
                <thead className="text-forest/65">
                  <tr>
                    <th className="py-2 font-semibold">Language</th>
                    <th className="font-semibold">Sessions</th>
                    <th className="font-semibold">Completed</th>
                    <th className="font-semibold">First try</th>
                    <th className="font-semibold">Approximate</th>
                    <th className="font-semibold">Unclear answers / session</th>
                    <th className="font-semibold">Speech issues</th>
                    <th className="font-semibold">Unresolved facts</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.languages.map((l) => (
                    <tr key={l.lang} className="border-t border-line">
                      <td className="py-2.5 font-semibold">{LANG_NAME[l.lang] ?? l.lang}</td>
                      <td className="tabular">{l.sessions}</td>
                      <td className="tabular">{pct(l.sealedRate)}</td>
                      <td className="tabular">{pct(l.firstTry)}</td>
                      <td className="tabular">{pct(l.approx)}</td>
                      <td className="tabular">{l.unclearPerSession.toFixed(1)}</td>
                      <td className="tabular">{l.speechIssues}</td>
                      <td className={cn("tabular", l.unresolved ? "font-semibold text-haldi-ink" : "")}>{l.unresolved ?? 0}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            {/* ---------- time and effort, measured apart ---------- */}
            {stats.time ? (
              <section className="card mt-4 rounded-2xl p-5">
                <h2 className="flex items-center gap-2 text-[20px] font-semibold tracking-[-0.01em]">
                  <Timer className="size-5 text-teal" /> Time and effort, measured apart
                </h2>
                <p className="mt-1 max-w-[72ch] text-[14px] leading-relaxed text-forest/70">
                  Medians, each from the sessions that measured it. The targets are what Samjha is designed for, not results: her profile in about 60 to 90 seconds (a returning borrower skips it), the check in three minutes or less. A faster session is never a better one: Sakhi explains again whenever she needs it, and no officer is shown or ranked by time.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                  {(
                    [
                      ["Her profile", dur(stats.time.profile.ms), `target about 60–90 s; ${stats.time.profile.n} measured`],
                      ["The check", dur(stats.time.check.ms), `target 3 min or less; ${stats.time.check.n} finished checks`],
                      ["The whole visit", dur(stats.time.elapsed.ms), `from the officer's start to the end; ${stats.time.elapsed.n} sessions`],
                      ["Said again", each(stats.time.repeats.perSession), "explanations per session, when she asked or a situation was told more simply"],
                      ["Microphone missed", each(stats.time.micFails.perSession), "answers per session we couldn't make out: ours to fix, not hers"],
                    ] as const
                  ).map(([k, v, d]) => (
                    <div key={k}>
                      <div className="text-[14px] font-semibold text-forest/70">{k}</div>
                      <div className="display tabular mt-1 text-[30px] font-semibold leading-none">{v}</div>
                      <div className="mt-1 text-[13px] leading-snug text-forest/65">{d}</div>
                    </div>
                  ))}
                </div>
                <p className="mt-4 border-t border-line pt-3 text-[14px] text-forest/75">
                  Counted apart, never folded into time: <b>{stats.incomplete}</b> stopped partway, and <b>{stats.needingHelp}</b> went back to the officer to explain in person.
                </p>
              </section>
            ) : null}

            {/* ---------- by branch ---------- */}
            {stats.branches ? (
              <section className="card mt-4 overflow-x-auto rounded-2xl p-5">
                <h2 className="flex items-center gap-2 text-[20px] font-semibold tracking-[-0.01em]">
                  <Building2 className="size-5 text-teal" /> Where disclosure needs work, by branch
                </h2>
                <p className="mt-1 max-w-[72ch] text-[14px] leading-relaxed text-forest/70">
                  For each branch, the facts that needed explaining a second time (answered again, explained again, or explained by the officer), as a share of its sessions. It shows where a branch's explanation needs work, never who struggled. Only branches with five sessions or more are shown
                  {stats.branchesHidden ? `; ${stats.branchesHidden} held back` : ""}.
                </p>
                {stats.branches.length ? (
                  <table className="mt-3 w-full min-w-[520px] text-left text-[14px]">
                    <thead className="text-[14px] text-forest/65">
                      <tr>
                        <th className="py-2 pr-4 font-semibold">Branch</th>
                        <th className="pr-4 font-semibold">Sessions</th>
                        <th className="font-semibold">Needed a second explanation</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.branches.map((b) => (
                        <tr key={b.branch} className="border-t border-line">
                          <td className="py-3 pr-4 font-semibold">{b.branch}</td>
                          <td className="tabular pr-4">{b.sessions}</td>
                          <td>{b.clarify.length ? b.clarify.slice(0, 3).map((c) => `${FACT_NAME[c.fact]} ${pct(c.share)}`).join(" · ") : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="mt-3 text-[15px] text-forest/70">No branch has five sessions yet.</p>
                )}
              </section>
            ) : null}

            {/* ---------- after she signs ---------- */}
            <section className="card mt-4 rounded-2xl p-5">
              <h2 className="flex items-center gap-2 text-[20px] font-semibold tracking-[-0.01em]">
                <Smartphone className="size-5 text-teal" /> After she signs, she can come back to it
              </h2>
              <p className="mt-1 max-w-[72ch] text-[14px] leading-relaxed text-forest/70">
                Her copy of the signed record opens from a QR code on her own phone: the record travels in the link, not through a server. She can hear her answers again and ask Sakhi. With her yes, what to explain again is kept in a store no page here can read, and the reminder call (simulated in this demo) explains it once more. What she does there is hers, so this dashboard counts none of it.
              </p>
            </section>

            {/* ---------- officers ---------- */}
            <section className="card mt-4 overflow-x-auto rounded-2xl p-5">
              <h2 className="flex items-center gap-2 text-[20px] font-semibold tracking-[-0.01em]">
                <GraduationCap className="size-5 text-teal" /> Officer coaching
              </h2>
              <p className="mt-1 max-w-[72ch] text-[14px] text-forest/70">What each officer's borrowers found hardest, so training goes where it helps. Not a ranking: no time and no pass rate are shown, because a faster session is never a better one, and handing a hard case back to explain in person is the job, never a mark against anyone.</p>
              <table className="mt-3 w-full min-w-[520px] text-left text-[14px]">
                <thead className="text-[14px] text-forest/65">
                  <tr>
                    <th className="py-2 font-semibold">Officer</th>
                    <th className="font-semibold">Branch</th>
                    <th className="font-semibold">Sessions</th>
                    <th className="font-semibold">Explain better</th>
                    <th className="text-right font-semibold">Flags</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.officers.map((o) => (
                    <tr key={o.officer} className="border-t border-line">
                      <td className="py-3 font-semibold">{o.officer}</td>
                      <td>{o.branch}</td>
                      <td className="tabular">{o.sessions}</td>
                      <td>{o.focus ? FACT_NAME[o.focus] : "—"}</td>
                      <td className={cn("tabular text-right", o.flags || o.overrides ? "font-semibold text-haldi-ink" : "")}>
                        {o.flags}
                        {o.overrides ? <span className="ml-1 text-[12.5px]">+ {o.overrides} {o.overrides === 1 ? "override" : "overrides"}</span> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {stats.flagged.length ? (
                <p className="mt-3 rounded-xl bg-haldi/15 px-3 py-2 text-[14.5px]">
                  <b>Coaching check:</b> {stats.flagged.length} sessions had all five answers right in under 1.5 seconds each, which is faster than people think. Mostly under{" "}
                  {Object.entries(stats.flagged.reduce<Record<string, number>>((m, f) => ((m[f.officer] = (m[f.officer] || 0) + 1), m), {}))
                    .sort((a, b) => b[1] - a[1])[0]?.[0]}
                  . Worth a visit.
                </p>
              ) : null}
              {stats.overrides?.length ? (
                <div className="mt-4 border-t border-line pt-3">
                  <h3 className="text-[15px] font-semibold">Overrides: the officer stopped the check</h3>
                  <p className="mt-0.5 text-[13.5px] text-forest/70">From the officer console, always with a reason typed in. An override never marks a fact understood.</p>
                  <ul className="mt-2 divide-y divide-line">
                    {stats.overrides.slice(0, 6).map((o) => (
                      <li key={o.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2 text-[14px]">
                        <span className="font-semibold">{o.officer}</span>
                        <span className="mono text-[13px]">{o.loanId}</span>
                        <span className="text-forest/80">"{o.reason}"</span>
                        {o.facts.length ? <span className="text-[13px] text-forest/60">while {o.facts.map((f) => FACT_NAME[f]).join(", ")} needed explaining</span> : null}
                        {o.sample ? <span className="rounded-full bg-haldi/35 px-2 py-0.5 text-[12px] font-semibold">sample</span> : null}
                        <span className="ml-auto text-[13px] text-forest/55">{new Date(o.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>

            {/* ---------- dispute shield ---------- */}
            <section className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1fr] [&>*]:min-w-0">
              <div className="card rounded-2xl p-5">
                <h2 className="flex items-center gap-2 text-[20px] font-semibold tracking-[-0.01em]">
                  <ShieldCheck className="size-5 text-teal" /> Dispute shield
                </h2>
                <p className="mt-1 text-[14.5px] text-forest/72">A borrower says she was never told about a fee? Look up her loan: each fact, how close her answer was, and the lender's signature on the record.</p>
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
                        <div key={s.id} className="rounded-xl bg-forest/[0.045] p-3 text-[14.5px]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold">{s.borrower}</span>
                              <span className="rounded-full bg-forest/[0.07] px-2 py-0.5 text-[12.5px] font-medium">{LANG_NAME[s.lang] ?? s.lang}</span>
                              <span className="text-forest/65">{new Date(s.ended).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
                            </span>
                            {s.signatureValid ? (
                              <span className="flex items-center gap-1 font-semibold text-teal">
                                <BadgeCheck className="size-4" /> Signed, untouched
                              </span>
                            ) : (
                              <span className="text-forest/65">{s.outcome === "sealed" ? "not signed" : s.outcome === "incomplete" ? "incomplete: stopped partway" : "not finished: officer explaining in person"}</span>
                            )}
                          </div>
                          {s.scenarios?.length ? <Situations list={s.scenarios} /> : null}
                          {s.record && s.outcome === "sealed" ? <p className="mt-1.5 text-[13px] text-forest/70">{guessLine(guessOf(s.record))}</p> : null}
                          {s.record ? (
                            <ul className="mt-2 space-y-0.5">
                              {s.record.facts.map((f) => (
                                <li key={f.f} className="flex flex-wrap items-center gap-2">
                                  {s.record?.sc && f.n === 0 ? <span className="grid size-4 shrink-0 place-items-center text-forest/50">·</span> : f.ok ? <Check className="size-4 shrink-0 text-teal" strokeWidth={3} /> : <X className="size-4 shrink-0 text-haldi-ink" strokeWidth={3} />}
                                  <span>{FACT_NAME[f.f]}</span>
                                  <GradeBadge g={f.g} ok={!!f.ok} explained={!!s.record?.sc && f.n === 0} />
                                  {s.record?.sc && f.n === 0 ? null : (
                                    <span className="text-forest/65">
                                      {/* a situation's late fee or payoff answer is for its own days late or month: not the loan's figure */}
                                      {s.record?.sc && SITUATIONAL.includes(f.f) ? "in a situation, " : typeof f.val === "number" ? `${rupees(f.val)}, ` : ""}
                                      {f.n} {f.n === 1 ? "try" : "tries"}
                                      {f.h ? ", officer explained first" : ""}
                                    </span>
                                  )}
                                  {f.heard ? <span className="text-forest/60">(older record: “{f.heard}”)</span> : null}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <ul className="mt-2 space-y-0.5">
                              {s.facts.map((f) => (
                                <li key={f.f} className="flex flex-wrap items-center gap-2">
                                  {s.mode === "scenario" && f.tries === 0 ? <span className="grid size-4 shrink-0 place-items-center text-forest/50">·</span> : f.passed ? <Check className="size-4 shrink-0 text-teal" strokeWidth={3} /> : <X className="size-4 shrink-0 text-haldi-ink" strokeWidth={3} />}
                                  <span>{FACT_NAME[f.f]}</span>
                                  <GradeBadge g={f.grade} ok={f.passed} explained={s.mode === "scenario" && f.tries === 0} />
                                  {s.mode === "scenario" && f.tries === 0 ? null : (
                                    <span className="text-forest/65">
                                      {f.tries} {f.tries === 1 ? "try" : "tries"}
                                      {f.askedOfficer ? ", she asked for the officer" : ""}
                                    </span>
                                  )}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 text-[14.5px] text-forest/70">No session found for that loan ID.</p>
                  )
                ) : null}
              </div>

              <div className="card rounded-2xl p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-[20px] font-semibold tracking-[-0.01em]">Latest sessions</h2>
                  <a href={csvHref} className="flex items-center gap-1.5 text-[14px] font-semibold text-teal">
                    <Download className="size-4" /> Export CSV
                  </a>
                </div>
                <ul className="mt-3 divide-y divide-line text-[14.5px]">
                  {stats.recent.map((r) => (
                    <li key={r.id} className="py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <button type="button" className="min-w-0 truncate text-left" onClick={() => (setQ(r.loanId), lookup(r.loanId))}>
                          <span className="font-semibold">{r.borrower}</span>
                          <span className="mono ml-2 text-[13px] text-forest/65">{r.loanId}</span>
                          <span className="ml-2 text-forest/65">{r.officer}</span>
                          {r.sample ? <span className="ml-1 rounded bg-haldi/25 px-1 text-[12px]">sample</span> : null}
                        </button>
                        <span className={cn("shrink-0 font-semibold", r.outcome === "sealed" ? "text-teal" : "text-haldi-ink")}>
                          {OUTCOME[r.outcome] ?? r.outcome}
                          {r.outcome === "sealed" && r.signed ? ", signed" : ""}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1.5 text-[12.5px] text-forest/75">
                        <span className="rounded-full bg-forest/[0.06] px-2 py-0.5">{LANG_NAME[r.lang] ?? r.lang}</span>
                        <span className="rounded-full bg-forest/[0.06] px-2 py-0.5">Consent: {r.consent}</span>
                        <span className="rounded-full bg-forest/[0.06] px-2 py-0.5">Disclosed {r.disclosed}/5</span>
                        <span className="rounded-full bg-moss/30 px-2 py-0.5">{r.exact} exact</span>
                        {r.approx ? <span className="rounded-full bg-haldi/30 px-2 py-0.5">{r.approx} approximate</span> : null}
                        {r.open ? <span className="rounded-full bg-rose/25 px-2 py-0.5">{r.open} unresolved</span> : null}
                        {r.unclear >= 2 ? <span className="rounded-full bg-forest/[0.06] px-2 py-0.5">speech issue</span> : null}
                        {(r.flags ?? []).map((f) => (
                          <span key={f} className="rounded-full bg-haldi/35 px-2 py-0.5 font-medium">
                            {FLAG_NAME[f] ?? f}
                          </span>
                        ))}
                        {r.sample ? null : <span className="rounded-full bg-forest/[0.06] px-2 py-0.5">{r.qr ? "QR copy issued" : "No QR copy"}</span>}
                      </div>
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
