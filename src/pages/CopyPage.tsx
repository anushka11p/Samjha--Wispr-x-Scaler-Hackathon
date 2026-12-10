/*
  Her copy. Opened from the QR on her own phone: "my loan at a glance", the five facts of her
  loan in her language rebuilt from the record alone, how each was understood, a play button on
  everything, Sakhi's answers to common questions, and the integrity code re-checked right here.
  The link holds numbers and results only: never a recording or a transcript.
*/
import * as React from "react"
import { useSearchParams } from "react-router-dom"
import { Languages, Phone, Play, ShieldAlert, ShieldCheck } from "lucide-react"
import { verifyWithLender, type VerifyReply } from "@/lib/sync"
import { EXTRA, INTENTS, answerFor, type Intent } from "@/lib/ask"
import { SAKHI } from "@/lib/sakhi"
import { Award, BadgeCheck } from "lucide-react"
import { decodeCopy, loanFromRecord, sealCode, verify, type SealedRecord } from "@/lib/record"
import { PACKS } from "@/lib/i18n"
import { FACTS, terms } from "@/lib/kfs"
import { FactSwatch } from "@/components/app/visuals"
import { Logo } from "@/components/app/parts"
import { say } from "@/voice/speech"
import { cn, maskId, rupees } from "@/lib/utils"
import { hasScenarios } from "@/lib/scenarios"
import { SCENARIO_LINES } from "@/lib/scenario-lines"

export default function CopyPage() {
  const [params] = useSearchParams()
  const data = params.get("d") ?? ""
  const parsed = React.useMemo(() => decodeCopy(data), [data])
  const [ok, setOk] = React.useState<boolean | null>(null)
  const [lender, setLender] = React.useState<VerifyReply | null>(null)

  React.useEffect(() => {
    if (!parsed) return
    void verify(parsed.r, parsed.h).then(setOk)
    void verifyWithLender(parsed.h).then(setLender) // the lender's own signature, from its server
  }, [parsed])

  if (!parsed) {
    return (
      <div className="grid min-h-svh place-items-center bg-paper p-6 text-center text-forest">
        <div className="card rounded-3xl p-6">
          <ShieldAlert className="mx-auto size-9 text-haldi" />
          <p className="mt-3 text-[16px]">This copy link is incomplete or from an older version. Scan the QR code again.</p>
        </div>
      </div>
    )
  }

  const r: SealedRecord = parsed.r
  const pack = PACKS[r.lang]
  const t = terms(loanFromRecord(r))
  const fx = pack.facts(t)
  const playAll = () => void say([pack.say.copyIntro, ...FACTS.map((f) => fx[f].explain)].join(" "), r.lang)
  const sk = SAKHI[r.lang]

  return (
    <div className="min-h-svh bg-paper text-forest">
      <div className="mx-auto max-w-md px-5 pb-12 pt-6">
        <div className="flex items-center justify-between">
          <Logo />
          <span className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-semibold", ok === false ? "border-haldi text-[#8a3b30]" : "border-line text-forest")}>
            {ok === false ? <ShieldAlert className="size-4" /> : <ShieldCheck className="size-4" />}
            {ok === false ? "Code doesn't match" : pack.ui.verified}
          </span>
        </div>

        <h1 className="display mt-7 text-[36px] font-semibold leading-tight tracking-[-0.01em]">{pack.ui.yourCopyTitle}</h1>
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[14px]">
          <span className="font-semibold">{r.borrower}</span>
          <span className="mono rounded-full bg-forest/[0.06] px-2.5 py-0.5 text-[13px] text-forest/80" title="Loan number, last four shown">{maskId(r.loan.id)}</span>
          <span className="flex items-center gap-1 rounded-full bg-teal/10 px-2.5 py-0.5 text-[13px] font-semibold text-teal" aria-label={`Language: ${pack.native}`}>
            <Languages className="size-3.5" /> {pack.native}
          </span>
          <span className="text-forest/70">{new Date(r.sealed).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
        </div>

        {lender?.found && lender.valid ? (
          <div className="card mt-5 space-y-2 rounded-2xl p-4 text-[15px]">
            <div className="flex items-center gap-1.5 font-semibold text-teal">
              <BadgeCheck className="size-4" /> {EXTRA[r.lang].verifiedLender(r.loan.lender.replace(/\s*\(demo\)$/, ""))}
            </div>
            <div className="flex items-center gap-1.5">
              <Award className="size-4 shrink-0 text-haldi-ink" />
              <span>
                <b>{EXTRA[r.lang].badge}</b>
                <span className="ml-1.5 text-forest/75">{EXTRA[r.lang].badgeSub}</span>
              </span>
            </div>
            {lender.voucher ? (
              <div className="text-[14px] text-forest/75">
                {EXTRA[r.lang].voucher}: <span className="mono text-[13px]">{lender.voucher}</span>
              </div>
            ) : null}
          </div>
        ) : null}

        <button type="button" onClick={playAll} className="clay-tone clay-press mt-6 flex h-16 w-full items-center justify-center gap-3 rounded-full bg-forest text-[19px] font-semibold text-cream">
          <Play className="size-6 fill-cream" /> {pack.ui.listen}
        </button>

        <GlanceCard r={r} />

        <div className="mt-6 space-y-3">
          {FACTS.map((f) => {
            const rec = r.facts.find((x) => x.f === f)
            // the scenario check: a fact told to her but never asked was explained, not failed
            const explained = !!r.sc && rec?.n === 0
            const explainedLabel = hasScenarios(r.lang) ? SCENARIO_LINES[r.lang].ui.explained : null
            return (
              <div key={f} className="relative">
                <FactSwatch fact={f} pack={pack} t={t} n={f === "lateFee" ? 2 : undefined} />
                {/* the grace days the officer entered: no fee until then (lines in the five scenario languages) */}
                {f === "lateFee" && t.grace > 0 && hasScenarios(r.lang) ? <p className="mt-2 px-2 text-[15px] leading-snug text-forest/80">{SCENARIO_LINES[r.lang].graceCard(t.grace)}</p> : null}
                <button
                  type="button"
                  onClick={() => void say(fx[f].explain, r.lang)}
                  className="clay clay-press absolute right-4 top-4 grid size-10 place-items-center rounded-full text-forest"
                  aria-label={pack.ui.listen}
                >
                  <Play className="size-4 fill-forest" />
                </button>
                {rec && explained ? (
                  explainedLabel ? (
                    <div className="mt-2 flex flex-wrap items-center gap-2 px-2 text-[15px] text-forest/80">
                      <span className="rounded-full bg-forest/10 px-2.5 py-0.5 text-[13px] font-semibold">{explainedLabel}</span>
                    </div>
                  ) : null
                ) : rec ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2 px-2 text-[15px] text-forest/80">
                    <span className={cn("rounded-full px-2.5 py-0.5 text-[13px] font-semibold", !rec.ok ? "bg-rose/25" : rec.g === "approx" ? "bg-haldi/35" : "bg-moss/35")}>
                      {!rec.ok ? sk.officerWill : rec.g === "approx" ? sk.close : sk.exact}
                    </span>
                    {rec.ok && rec.g === "approx" && typeof rec.val === "number" ? (
                      <span className="text-forest/70">
                        {pack.ui.yourAnswer}: {rupees(rec.val)}
                      </span>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>

        <AskSakhi r={r} />

        <div className="card mt-6 rounded-3xl p-4">
          <div className="flex items-center gap-2 text-[14px] font-semibold">
            <Phone className="size-4 text-teal" /> {pack.ui.help}
          </div>
          <div className="mt-1 text-[14px] text-forest/75">
            {r.loan.lender}: {r.loan.grievance}
          </div>
          <div className="mt-1 text-[13px] text-forest/65">A fee that isn't in your Key Facts Statement cannot be charged (RBI, Oct 2024).</div>
        </div>
        <div className="mt-4 text-center">
          <div className="mono text-[12px] text-forest/60">{sealCode(parsed.h)}</div>
          <div className="mt-1 text-[12px] leading-snug text-forest/55">Integrity code: the lender's record carries the same code, and changing any word of this copy changes it.</div>
          <div className="mt-1 text-[12px] leading-snug text-forest/55">This link holds your loan's numbers and how each fact was understood. It holds no voice recording and none of the words you said.</div>
          <div className="mt-1 text-[12px] leading-snug text-forest/55">Your loan details travel inside the link itself; only the integrity code is sent to the lender, to check its signature. Anyone you share the link with can read it, so keep it like a paper copy.</div>
        </div>
      </div>
    </div>
  )
}

/** "My loan at a glance": every number she agreed to, on one card, with one play button. */
function GlanceCard({ r }: { r: SealedRecord }) {
  const pack = PACKS[r.lang]
  const sk = SAKHI[r.lang]
  const t = terms(loanFromRecord(r))
  const v = pack.v
  const fc = t.foreclosure
  const early = fc.pct > 0 ? `${v.before(fc.withinMonths)}: ${v.charge(t.charge.amount, t.charge.per)}. ${v.after(fc.withinMonths)}: ${v.noCharge}` : `${v.anyTime}: ${v.noCharge}`
  const rows: Array<[string, string]> = [
    [v.loan, rupees(t.amount)],
    [v.fee, rupees(t.processingFee)],
    [v.inHand, rupees(t.inHand)],
    [v.perMonth, rupees(t.emi)],
    [v.months, String(t.months)],
    [v.payBack, rupees(t.total)],
    [sk.costLabel, rupees(t.cost)],
    [v.perLate, rupees(t.lateFee)],
  ]
  const play = () => void say([sk.glance, ...rows.map(([k, x]) => `${k}: ${x}`), early].join(". "), r.lang)
  return (
    <section className="card mt-6 rounded-3xl p-5" aria-label={sk.glance}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="display text-[22px] font-semibold leading-tight">{sk.glance}</h2>
        <button type="button" onClick={play} className="clay clay-press grid size-10 shrink-0 place-items-center rounded-full" aria-label={pack.ui.listen}>
          <Play className="size-4 fill-forest" />
        </button>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
        {rows.map(([k, x]) => (
          <div key={k}>
            <dt className="text-[13px] text-forest/65">{k}</dt>
            <dd className="tabular text-[20px] font-semibold leading-tight">{x}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-[13px] leading-snug text-forest/65">
        {sk.aprLabel} {t.apr}%: {sk.aprMeaning}
      </p>
      <p className="mt-2 rounded-2xl bg-forest/[0.05] px-3 py-2 text-[14px] leading-snug">{early}</p>
    </section>
  )
}

/** Sakhi on her copy: the same answers as after sealing, from this loan's numbers only. */
function AskSakhi({ r }: { r: SealedRecord }) {
  const x = EXTRA[r.lang]
  const t = terms(loanFromRecord(r))
  const [ans, setAns] = React.useState<{ i: Intent; text: string } | null>(null)
  const ask = (i: Intent) => {
    const text = answerFor(i, r.lang, t)
    setAns({ i, text })
    void say(text, r.lang)
  }
  return (
    <section className="card mt-6 rounded-3xl p-4">
      <div className="text-[18px] font-semibold">
        {SAKHI[r.lang].name}: {x.askTitle}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {INTENTS.map((i) => (
          <button key={i} type="button" onClick={() => ask(i)} className={cn("clay-press rounded-full px-3 py-1.5 text-[13px] font-medium", ans?.i === i ? "clay-tone bg-forest text-cream" : "clay")}>
            {x.chips[i]}
          </button>
        ))}
      </div>
      {ans ? <p className="mt-3 rounded-2xl bg-forest/[0.06] p-3 text-[15px] leading-snug">{ans.text}</p> : null}
    </section>
  )
}
