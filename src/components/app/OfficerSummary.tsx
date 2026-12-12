/*
  What the lender sees: per fact, did she understand, how many tries, her exact words,
  how she answered (voice / picture / typed) and how long she took, plus her consent.
  Unusually fast, perfect answers across a branch are the tell-tale of coaching, and
  they're visible here.
*/
import { Check, CircleDashed, Clock, LifeBuoy, Play, ShieldCheck } from "lucide-react"
import { useFlow, clipKey } from "@/app/flow"
import { FACTS, type FactId } from "@/lib/kfs"
import { PACKS } from "@/lib/i18n"
import { sealCode } from "@/lib/record"
import { guessLine, guessOf } from "@/lib/guess"
import { situationOf } from "@/lib/scenarios"
import { cn, rupees } from "@/lib/utils"
import { FACT_TONE } from "./visuals"

const EN_TITLE: Record<FactId, string> = {
  inHand: "Money in hand",
  monthly: "Monthly instalment",
  total: "Total repayment",
  lateFee: "Late fee",
  earlyPayoff: "Early payoff",
}

const LIGHT_DOT = { green: "bg-moss", amber: "bg-haldi", red: "bg-rose" } as const
/** each situation's right answer, said to the officer */
const LIGHT_EN = { green: "pay now", amber: "pay inside the grace days", red: "tell you early" } as const

export function OfficerSummary({ className }: { className?: string }) {
  const s = useFlow()
  const passed = FACTS.filter((f) => s.facts[f].status === "passed").length
  // the scenario check: some facts are explained but never asked, and the score is out of those she was asked
  const scenario = s.mode === "scenario"
  const asked = scenario ? FACTS.filter((f) => s.facts[f].tries > 0 || s.facts[f].status === "help").length : 5
  const elapsed = Math.max(0, Math.round((Date.now() - s.started) / 1000))
  const consent = s.consent ? (s.consent.voice ? `Voice consent given${s.consent.keepAudio ? ", audio kept" : ""}` : "No voice consent: pictures used") : "Consent not asked yet"
  const chip = "inline-flex items-center gap-1 rounded-full bg-forest/[0.06] px-2.5 py-1 text-[13px] font-medium text-forest/80"
  return (
    <div className={className}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[13px] font-medium text-forest/60">Officer record</div>
          <div className="mt-0.5 truncate text-[20px] font-semibold tracking-[-0.01em]">{s.loan.borrower.name}</div>
        </div>
        <div className="text-right">
          <div className="tabular text-[36px] font-semibold leading-none tracking-tight">
            {passed}
            <span className="text-forest/40">/{asked}</span>
          </div>
          <div className="mt-1 text-[13px] font-medium text-forest/65">{scenario ? "understood, of those asked" : "understood"}</div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        <span className={cn(chip, "tabular")}>{s.loan.id}</span>
        <span className={chip}>{PACKS[s.lang].native}</span>
        <span className={chip}>
          <Clock className="size-3.5" />
          {s.phase === "officer" ? "Not started" : `${Math.floor(elapsed / 60)}m ${elapsed % 60}s`}
        </span>
      </div>
      <div className="mt-2.5 flex items-center gap-1.5 text-[13px] text-forest/70">
        <ShieldCheck className="size-4 shrink-0 text-teal" />
        {consent}
      </div>

      {scenario && s.scen.results.length ? (
        <div className="mt-3 rounded-2xl bg-forest/[0.045] px-3.5 py-3">
          <div className="text-[13px] font-semibold">Situations from her life</div>
          <ul className="mt-1.5 space-y-1 text-[13px] text-forest/80">
            {s.scen.results.map((r, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className={cn("mt-[5px] size-2.5 shrink-0 rounded-full", LIGHT_DOT[r.light])} aria-label={r.light} />
                <span>
                  <span className="font-medium">{r.ok ? "Right" : r.choiceOk ? "Right choice, wrong amount" : "Wrong choice"}</span>{" "}
                  <span className="text-forest/60">
                    ({r.choiceOk ? "" : "answer: "}
                    {LIGHT_EN[r.light]}), then {EN_TITLE[r.fact].toLowerCase()}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-4 space-y-2">
        {FACTS.map((f) => {
          const r = s.facts[f]
          const last = r.attempts[r.attempts.length - 1]
          const clip = s.clips[clipKey(f, r.attempts.length - 1)]
          // an answer in a situation: her choice, or a number for so many days late or for paying off in some month
          const sit = last ? situationOf(last, s.scen.list) : null
          return (
            <div key={f} className="flex items-center gap-3 rounded-2xl bg-forest/[0.045] px-3.5 py-3">
              <span className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: FACT_TONE[f].bg === "#fbf9e8" ? "#c9c7a6" : FACT_TONE[f].bg }} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-[15px] font-semibold">
                  {EN_TITLE[f]}
                  {r.tries ? <span className="rounded-full bg-forest/[0.07] px-2 py-0.5 text-[12px] font-medium text-forest/70">{r.tries} {r.tries === 1 ? "try" : "tries"}</span> : null}
                  {r.status === "passed" && last?.grade === "approx" ? <span className="rounded-full bg-haldi/30 px-2 py-0.5 text-[12px] font-medium">approximate</span> : null}
                  {r.askedOfficer ? <span className="rounded-full bg-rose/25 px-2 py-0.5 text-[12px] font-medium">asked for you</span> : null}
                  {r.unsure ? <span className="whitespace-nowrap rounded-full bg-haldi/30 px-2 py-0.5 text-[12px] font-medium">not sure{r.unsure > 1 ? ` ×${r.unsure}` : ""}</span> : null}
                  {r.unclear ? <span className="rounded-full bg-forest/[0.07] px-2 py-0.5 text-[12px] font-medium text-forest/70">{r.unclear} unclear</span> : null}
                </div>
                <div className="mt-0.5 truncate text-[13px] text-forest/72">
                  {last ? (
                    <>
                      {sit?.choice ? "chose " : null}“{last.heard}”{typeof last.value === "number" ? <span className="text-forest/60"> → {rupees(last.value)}</span> : null}
                      {sit && !sit.choice && sit.sc.late !== undefined ? <span className="text-forest/60"> for {sit.sc.late} days late</span> : null}
                      {sit && !sit.choice && sit.sc.month !== undefined ? <span className="text-forest/60">, paying off in month {sit.sc.month}</span> : null}
                      <span className="ml-2 text-forest/55">
                        by {last.via}, {(last.ms / 1000).toFixed(1)}s
                      </span>
                    </>
                  ) : (
                    <span className="text-forest/50">{r.askedOfficer ? "she asked you to explain this one" : r.status === "help" && r.unsure ? "please explain this one" : scenario && s.phase !== "choose" ? "explained to her, not asked" : "not asked yet"}</span>
                  )}
                </div>
              </div>
              {clip ? (
                <button type="button" onClick={() => void new Audio(clip).play()} className="grid size-7 place-items-center rounded-full border border-line" aria-label="Play her answer">
                  <Play className="size-3 fill-forest" />
                </button>
              ) : null}
              {r.status === "passed" ? (
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-moss">
                  <Check className="size-3.5" strokeWidth={3} />
                </span>
              ) : r.status === "help" ? (
                <LifeBuoy className="size-5 shrink-0 text-haldi" />
              ) : (
                <CircleDashed className={cn("size-5 shrink-0 text-forest/35")} />
              )}
            </div>
          )
        })}
      </div>

      {s.signed ? (
        <div className="mt-3 rounded-2xl bg-teal/10 px-3.5 py-3 text-[13px] leading-snug">
          <b>Signed by the lender</b> and stored on its server. {s.signed.voucher ? <>Reward code {s.signed.voucher}. </> : null}If she ever says she wasn't told, look up {s.loan.id} in the lender dashboard.
        </div>
      ) : s.phase === "sealed" ? (
        <div className="mt-3 text-[13px] text-forest/65">{s.sync === "refused"
            ? "The lender's server refused this record, so it won't be signed. It's kept apart on this phone and won't be sent again."
            : s.sync === "queued"
              ? "Saved on this phone; it will be sent and signed when there's a connection."
              : "Sending to the lender for signing…"}</div>
      ) : null}
      {s.sealHash ? (
        <div className="mt-3 flex items-center justify-between rounded-2xl bg-forest px-3.5 py-3 text-[13px] text-cream">
          <span className="tabular font-semibold tracking-wide">{sealCode(s.sealHash)}</span>
          <span className="opacity-80">Integrity code (SHA-256)</span>
        </div>
      ) : null}
      {/* how strong the evidence is: for the lender, never said to her */}
      {s.record && s.phase === "sealed" ? <p className="mt-2 text-[12.5px] leading-snug text-forest/65">{guessLine(guessOf(s.record))}</p> : null}
    </div>
  )
}
