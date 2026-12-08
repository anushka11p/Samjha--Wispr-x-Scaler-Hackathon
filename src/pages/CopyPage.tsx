/*
  Her copy. Opened from the QR on her own phone: the five facts of her loan in her language,
  rebuilt from the record alone, her own answers, a play button on everything, and the
  integrity code re-checked right here on the device.
*/
import * as React from "react"
import { useSearchParams } from "react-router-dom"
import { Phone, Play, ShieldAlert, ShieldCheck } from "lucide-react"
import { verifyWithLender, type VerifyReply } from "@/lib/sync"
import { EXTRA } from "@/lib/ask"
import { Award, BadgeCheck } from "lucide-react"
import { decodeCopy, loanFromRecord, sealCode, verify, type SealedRecord } from "@/lib/record"
import { PACKS } from "@/lib/i18n"
import { FACTS, terms } from "@/lib/kfs"
import { FactSwatch } from "@/components/app/visuals"
import { Logo } from "@/components/app/parts"
import { say } from "@/voice/speech"
import { cn, rupees } from "@/lib/utils"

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
          <span className="mono rounded-full bg-forest/[0.06] px-2.5 py-0.5 text-[13px] text-forest/80">{r.loan.id}</span>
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

        <div className="mt-6 space-y-3">
          {FACTS.map((f) => {
            const rec = r.facts.find((x) => x.f === f)
            return (
              <div key={f} className="relative">
                <FactSwatch fact={f} pack={pack} t={t} n={f === "lateFee" ? 2 : undefined} />
                <button
                  type="button"
                  onClick={() => void say(fx[f].explain, r.lang)}
                  className="clay clay-press absolute right-4 top-4 grid size-10 place-items-center rounded-full text-forest"
                  aria-label={pack.ui.listen}
                >
                  <Play className="size-4 fill-forest" />
                </button>
                {rec ? (
                  <div className="mt-2 px-2 text-[15px] text-forest/80">
                    {pack.ui.yourAnswer}: <span className="font-semibold text-forest">“{rec.heard}”</span>
                    {typeof rec.val === "number" ? <span className="text-forest/60"> = {rupees(rec.val)}</span> : null}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>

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
        </div>
      </div>
    </div>
  )
}
