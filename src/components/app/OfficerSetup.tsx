/*
  The officer's screen: her Key Facts Statement as a form. Type the numbers, or hold the mic
  and read the KFS aloud; the fields fill in as the officer speaks, by the same kind of fixed
  rules that check her answers. Everything she hears is generated from these numbers.
*/
import * as React from "react"
import { AnimatePresence, motion } from "motion/react"
import { ArrowRight, Mic, RotateCcw } from "lucide-react"
import { flow, useFlow } from "@/app/flow"
import { useVoice } from "@/voice/speech"
import { ISSUE_TEXT } from "@/voice/support"
import { applyDictated, parseDictation, type Field } from "@/lib/dictation"
import { firstNameOf, loanProblems, terms, type Loan } from "@/lib/kfs"
import { LANGS, PACKS } from "@/lib/i18n"
import type { Lang } from "@/lib/numbers"
import { cn, rupees } from "@/lib/utils"
import { Logo } from "./parts"
import { Link } from "react-router-dom"
import { BarChart3, Volume2 } from "lucide-react"
import { useCloud } from "@/voice/cloud"

const EXAMPLE: Partial<Record<Lang, string>> = {
  hi: "“तीस हज़ार का लोन, छह सौ फीस, बारह महीने, अट्ठाईस सौ साठ की किश्त, लेट फीस ढाई सौ, छह महीने से पहले दो प्रतिशत”",
  mr: "“तीस हजार कर्ज, सहाशे फी, बारा महिने, अठ्ठावीसशे साठ हप्ता, उशिरा भरल्यास अडीचशे, सहा महिन्यांच्या आधी दोन टक्के”",
  en: "“Loan 30,000, fee 600, 12 months, EMI 2,860, late fee 250, 2% foreclosure within 6 months”",
}
const DICTATE_LANGS: Array<[Lang, string]> = [
  ["hi", "हिंदी"],
  ["mr", "मराठी"],
  ["en", "English"],
]

const fmt = (n: number) => (Number.isFinite(n) ? n.toLocaleString("en-IN") : "")

function NumberField({ value, onChange, lit, prefix, suffix, label, className }: { value: number; onChange: (n: number) => void; lit?: boolean; prefix?: string; suffix?: string; label: string; className?: string }) {
  const [text, setText] = React.useState<string | null>(null)
  return (
    <label className={cn("flex items-center gap-1 rounded-lg px-2.5 py-1.5 transition-colors duration-500", lit ? "bg-moss/30" : "bg-forest/[0.05]", className)}>
      {prefix ? <span className="text-[14px] text-forest/60">{prefix}</span> : null}
      <input
        aria-label={label}
        value={text ?? fmt(value)}
        inputMode="decimal"
        onFocus={() => setText(Number.isFinite(value) ? String(value) : "")}
        onBlur={() => setText(null)}
        onChange={(e) => {
          const raw = e.target.value.replace(/[^\d.]/g, "")
          setText(raw)
          onChange(raw === "" ? NaN : Number(raw))
        }}
        className="tabular w-full min-w-0 bg-transparent text-right text-[15px] font-semibold text-forest outline-none"
      />
      {suffix ? <span className="whitespace-nowrap text-[13px] text-forest/60">{suffix}</span> : null}
    </label>
  )
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2">
      <div className="min-w-0">
        <div className="text-[13.5px] font-medium leading-tight">{label}</div>
        {hint ? <div className="text-[12.5px] leading-tight text-forest/60">{hint}</div> : null}
      </div>
      {children}
    </div>
  )
}

function Toggle({ label, sub, checked, onChange }: { label: string; sub: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3">
      <div>
        <div className="text-[14px] font-semibold">{label}</div>
        <div className="text-[13px] leading-snug text-forest/65">{sub}</div>
      </div>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
      <span className="relative h-6 w-10 shrink-0 rounded-full bg-forest/15 transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-cream after:shadow after:transition-transform peer-checked:bg-teal peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-forest/40" />
    </label>
  )
}

function DictateButton() {
  const v = useVoice()
  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    void flow.micDown()
  }
  return (
    <div className="relative grid size-14 shrink-0 place-items-center">
      <AnimatePresence>
        {v.listening ? (
          <motion.span
            key="ring"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1.12 + v.level * 0.35 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="absolute inset-0 rounded-full border-2 border-rose"
          />
        ) : null}
      </AnimatePresence>
      <button
        type="button"
        aria-label="Hold and read the Key Facts Statement aloud"
        onPointerDown={down}
        onPointerUp={() => flow.micUp()}
        onPointerCancel={() => flow.micUp()}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if ((e.key === " " || e.key === "Enter") && !e.repeat) {
            e.preventDefault()
            void flow.micDown()
          }
        }}
        onKeyUp={(e) => {
          if (e.key === " " || e.key === "Enter") flow.micUp()
        }}
        className={cn(
          "clay-tone clay-press grid size-12 touch-none select-none place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-forest/40",
          v.listening ? "bg-rose text-forest" : "bg-teal text-cream",
        )}
        style={{ "--clay": v.listening ? "#d3968c" : "#105666" } as React.CSSProperties}
      >
        <Mic className="size-5" strokeWidth={2.3} />
      </button>
    </div>
  )
}

export function OfficerSetup() {
  const s = useFlow()
  const v = useVoice()
  const listening = v.listening && s.phase === "officer"

  // live: fill the form from what the officer is saying right now
  const preview = React.useMemo(() => (listening && v.interim ? parseDictation(v.interim, s.officerLang) : null), [listening, v.interim, s.officerLang])
  const loan: Loan = preview ? applyDictated(s.loan, preview) : s.loan
  const t = terms(loan)
  const problems = loanProblems(s.loan)

  // after a dictation, the fields it filled glow for a moment
  const [glow, setGlow] = React.useState<Set<Field>>(new Set())
  React.useEffect(() => {
    if (!s.dictation?.fields.length) return
    setGlow(new Set(s.dictation.fields))
    const id = window.setTimeout(() => setGlow(new Set()), 2600)
    return () => clearTimeout(id)
  }, [s.dictation])
  const lit = (f: Field) => (preview ? f in preview : glow.has(f))

  const set = (p: Partial<Loan>) => flow.setLoan({ ...s.loan, ...p })
  const setFc = (p: Partial<Loan["foreclosure"]>) => flow.setLoan({ ...s.loan, foreclosure: { ...s.loan.foreclosure, ...p } })
  const first = firstNameOf(s.loan.borrower.name) || "her"
  const free = loan.foreclosure.pct === 0
  const offeredLangs = DICTATE_LANGS.some(([l]) => l === s.officerLang) ? s.officerLang : "hi"

  const status = listening
    ? v.interim
      ? `“${v.interim}”`
      : "Listening. Read the numbers as they appear on the KFS."
    : s.dictation
      ? s.dictation.fields.length
        ? `Filled ${s.dictation.fields.length} ${s.dictation.fields.length === 1 ? "field" : "fields"} from “${s.dictation.text}”`
        : "Didn't catch any numbers. Hold the button and try again."
      : "Hold the button and read her KFS aloud."

  return (
    <div className="noscroll h-full overflow-y-auto px-5 pb-8 pt-3">
      <div className="flex items-center justify-between">
        <Logo />
        <span className="rounded-full bg-forest/[0.06] px-3 py-1 text-[13px] font-medium text-forest/80">Officer {s.loan.officer}</span>
      </div>

      <h1 className="mt-5 text-[28px] font-semibold leading-[1.08] tracking-[-0.025em]">Before she signs</h1>
      <p className="mt-2 text-[14px] leading-snug text-forest/72">Enter her Key Facts Statement, or read it aloud. Samjha teaches exactly these numbers, in her language.</p>

      {/* ---------- the KFS ---------- */}
      <section className="card mt-4 overflow-hidden rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
          <div className="min-w-0">
            <div className="text-[15px] font-semibold">Key Facts Statement</div>
            <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[13px] text-forest/70">
              <span className="mono shrink-0 rounded-full bg-forest/[0.06] px-2 py-0.5 text-[12px]">{s.loan.id}</span>
              <span className="truncate">{s.loan.product}</span>
            </div>
          </div>
          <button type="button" onClick={() => flow.resetLoan()} className="flex shrink-0 items-center gap-1 text-[13px] font-medium text-teal">
            <RotateCcw className="size-3.5" /> Demo loan
          </button>
        </div>
        <div className="py-1.5">
          <Row label="Borrower">
            <input
              aria-label="Borrower's name"
              value={s.loan.borrower.name}
              onChange={(e) => set({ borrower: { ...s.loan.borrower, name: e.target.value } })}
              className="w-[10.5rem] rounded-lg bg-forest/[0.05] px-2.5 py-1.5 text-right text-[14.5px] font-semibold outline-none"
            />
          </Row>
          <Row label="Loan amount">
            <NumberField label="Loan amount" value={loan.amount} onChange={(n) => set({ amount: n })} lit={lit("amount")} prefix="₹" className="w-[8.5rem]" />
          </Row>
          <Row label="Processing fee" hint="taken out at the start">
            <NumberField label="Processing fee" value={loan.processingFee} onChange={(n) => set({ processingFee: n })} lit={lit("fee")} prefix="₹" className="w-[8.5rem]" />
          </Row>
          <Row label="Monthly instalment">
            <NumberField label="Monthly instalment" value={loan.emi} onChange={(n) => set({ emi: n })} lit={lit("emi")} prefix="₹" className="w-[8.5rem]" />
          </Row>
          <Row label="Instalments" hint="one a month">
            <NumberField label="Number of monthly instalments" value={loan.months} onChange={(n) => set({ months: n })} lit={lit("months")} suffix="months" className="w-[8.5rem]" />
          </Row>
          <Row label="Late fee" hint="per late instalment">
            <NumberField label="Late fee per late instalment" value={loan.lateFee} onChange={(n) => set({ lateFee: n })} lit={lit("lateFee")} prefix="₹" className="w-[8.5rem]" />
          </Row>
          <Row label="Early payoff charge" hint={free ? "none, at any time" : `in the first ${loan.foreclosure.withinMonths} months`}>
            <div className="flex w-[8.5rem] gap-1.5">
              <NumberField label="Early payoff charge, percent" value={loan.foreclosure.pct} onChange={(n) => setFc({ pct: n })} lit={lit("pct")} suffix="%" />
              <NumberField label="Early payoff window, months" value={loan.foreclosure.withinMonths} onChange={(n) => setFc({ withinMonths: n })} lit={lit("within")} suffix="mo" className={free ? "opacity-40" : ""} />
            </div>
          </Row>
        </div>
        <div className="tabular grid grid-cols-2 gap-x-3 gap-y-1 border-t border-line bg-forest/[0.035] px-4 py-3 text-[12.5px]">
          <span className="text-forest/70">In her hand</span>
          <span className="text-right font-semibold">{Number.isFinite(t.inHand) ? rupees(t.inHand) : "—"}</span>
          <span className="text-forest/70">She pays back</span>
          <span className="text-right font-semibold">{Number.isFinite(t.total) ? rupees(t.total) : "—"}</span>
          <span className="text-forest/70">Cost of the loan</span>
          <span className="text-right font-semibold">{Number.isFinite(t.cost) ? rupees(t.cost) : "—"}</span>
          <span className="text-forest/70">APR (incl. fee)</span>
          <span className="text-right font-semibold">{t.apr ? `${t.apr}%` : "—"}</span>
        </div>
      </section>

      {problems.length && !listening ? (
        <ul className="mt-2 space-y-0.5 px-1 text-[13px] leading-snug text-[#8a3b30]" role="alert">
          {problems.map((p) => (
            <li key={p}>· {p}</li>
          ))}
        </ul>
      ) : null}

      {/* ---------- dictation ---------- */}
      <section className="card mt-3 rounded-2xl p-3">
        <div className="flex items-center gap-3">
          <DictateButton />
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-semibold">{listening ? "Listening…" : "Read it aloud"}</div>
            <div className={cn("text-[13px] leading-snug", listening ? "text-forest" : "text-forest/68")}>{status}</div>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex gap-1" role="group" aria-label="Language the officer speaks">
            {DICTATE_LANGS.map(([l, name]) => (
              <button
                key={l}
                type="button"
                onClick={() => flow.setOfficerLang(l)}
                className={cn("rounded-full px-2.5 py-1 text-[13px] font-medium", offeredLangs === l ? "bg-forest text-cream" : "text-forest/70 ring-1 ring-line")}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
        {!listening ? <div className="mt-2 rounded-lg bg-forest/[0.04] px-3 py-2 text-[13px] leading-snug text-forest/72">Try: {EXAMPLE[offeredLangs]}</div> : null}
      </section>

      {/* ---------- her language ---------- */}
      <div className="mt-6 text-[15px] font-semibold">Her language</div>
      <div className="mt-2 grid grid-cols-4 gap-1.5">
        {LANGS.map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => flow.setLang(l)}
            className={cn("clay-press rounded-xl px-2 py-2.5 text-center text-[15px] font-semibold", s.lang === l ? "clay-tone bg-forest text-cream" : "clay")}
          >
            {PACKS[l].native}
          </button>
        ))}
      </div>

      {/* ---------- session settings ---------- */}
      <div className="card mt-4 divide-y divide-line rounded-2xl">
        <Toggle label="Hands-free" sub="Listens after each question. Pressing the mic still works." checked={s.handsFree} onChange={(b) => flow.setHandsFree(b)} />
        <Toggle label="Keep her voice answers" sub="Only if she agrees. Playable in the record (desktop)." checked={s.recordAudio} onChange={(b) => flow.setRecordAudio(b)} />
        <Toggle label="Faster voice" sub="For demos and confident listeners." checked={s.fastVoice} onChange={(b) => flow.setFastVoice(b)} />
      </div>

      <VoicePanel />

      {s.voiceIssue && s.voiceIssue !== "busy" ? (
        <div className="card mt-4 flex gap-3 rounded-2xl p-4 text-[13px] leading-snug" role="status">
          <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-haldi/30 text-[13px] font-semibold">!</span>
          <span>{ISSUE_TEXT[s.voiceIssue]}</span>
        </div>
      ) : null}

      <button
        type="button"
        disabled={problems.length > 0}
        onClick={() => void flow.beginSession()}
        className="clay-tone clay-press mt-6 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-forest text-[16px] font-semibold text-cream disabled:opacity-40"
      >
        Hand the phone to {first} <ArrowRight className="size-5" />
      </button>
      <Link to="/lender" target="_top" className="mt-4 flex items-center justify-center gap-1.5 text-[13px] font-semibold text-teal">
        <BarChart3 className="size-4" /> Lender dashboard
      </Link>
      <p className="mt-3 text-center text-[13px] leading-relaxed text-forest/68">
        She is asked before Samjha listens. Fixed rules check every answer, and nothing is recorded as understood until she has said all five back.
      </p>
    </div>
  )
}

const VOICE_NAMES: Record<string, string> = { neha: "Neha", priya: "Priya", kavya: "Kavya", ritu: "Ritu", simran: "Simran", shreya: "Shreya" }

/** Samjha's voice: Sarvam's natural Indian voice (key on the server), or the phone's own. */
function VoicePanel() {
  const s = useFlow()
  const c = useCloud()
  const natural = s.voiceEngine === "natural"
  const status = !natural
    ? "Using the phone's own voice."
    : !c.checked
      ? "Checking for the natural voice…"
      : !c.server
        ? "No Samjha server here (static demo), so the phone's voice is used."
        : !c.voice
          ? "Natural voice: key not set. Add SARVAM_API_KEY to .env and restart."
          : c.failed
            ? "The natural voice didn't answer, so the phone's voice is used for now."
            : "Natural voice on: Sarvam AI, made for Indian languages."
  const ready = natural && c.server && c.voice && !c.failed
  return (
    <section className="card mt-4 rounded-2xl p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="text-[14px] font-semibold">Samjha's voice</div>
        <div className="flex gap-1" role="group" aria-label="Voice engine">
          {(["natural", "phone"] as const).map((e) => (
            <button key={e} type="button" onClick={() => flow.setVoiceEngine(e)} className={cn("rounded-full px-2.5 py-1 text-[13px] font-medium", s.voiceEngine === e ? "bg-forest text-cream" : "text-forest/70 ring-1 ring-line")}>
              {e === "natural" ? "Natural" : "Phone"}
            </button>
          ))}
        </div>
      </div>
      <div className={cn("mt-1.5 text-[13px] leading-snug", ready ? "text-teal" : "text-forest/70")}>{status}</div>
      {ready ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {c.voices.map((v) => (
            <button key={v} type="button" onClick={() => flow.setSpeaker(v)} className={cn("rounded-full px-2.5 py-1 text-[13px] font-medium", s.speaker === v ? "bg-teal text-cream" : "text-forest/75 ring-1 ring-line")}>
              {VOICE_NAMES[v] ?? v}
            </button>
          ))}
        </div>
      ) : null}
      <button type="button" onClick={() => flow.previewVoice()} className="mt-2.5 flex items-center gap-1.5 text-[12.5px] font-semibold text-teal">
        <Volume2 className="size-4" /> Hear it
      </button>
    </section>
  )
}
