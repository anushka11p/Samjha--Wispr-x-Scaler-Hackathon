/*
  Five facts, five colours, flat pictures drawn in the card's own ink:
  the fee taken out of the loan, a dot per instalment, two bars for what she gets versus
  what she pays back, a coin per late instalment, and a month strip with the payoff line.
  Every number comes from the loan being explained.
*/
import { motion } from "motion/react"
import { KIND, type FactId, type Terms } from "@/lib/kfs"
import type { Pack } from "@/lib/i18n"
import { cn, rupees } from "@/lib/utils"

/** One palette colour per fact: background, ink, and a softer ink for labels. */
export const FACT_TONE: Record<FactId, { bg: string; fg: string; sub: string; border?: string }> = {
  inHand: { bg: "#0a3323", fg: "#f7f4d5", sub: "#b9cb95" },
  monthly: { bg: "#839958", fg: "#0a3323", sub: "#0f3a29" },
  total: { bg: "#fbf9e8", fg: "#0a3323", sub: "#4f6236", border: "rgba(10,51,35,.18)" },
  lateFee: { bg: "#d3968c", fg: "#0a3323", sub: "#3a211d" },
  earlyPayoff: { bg: "#105666", fg: "#f7f4d5", sub: "#f0c3b9" },
}

/** A fact's flat colour surface (no clay: only things you can press are puffy). */
export const swatchStyle = (fact: FactId): React.CSSProperties => {
  const t = FACT_TONE[fact]
  return { background: t.bg, color: t.fg, boxShadow: t.border ? `inset 0 0 0 1px ${t.border}` : undefined }
}

/** The big number on each card. */
export function headline(fact: FactId, t: Terms): string {
  switch (fact) {
    case "inHand":
      return rupees(t.inHand)
    case "monthly":
      return rupees(t.emi)
    case "total":
      return rupees(t.total)
    case "lateFee":
      return rupees(t.lateFee)
    case "earlyPayoff":
      // money she can picture: ₹2 on every ₹100 still owed, never "2%"
      return t.foreclosure.pct > 0 ? `${rupees(t.charge.amount)} / ${rupees(t.charge.per)}` : rupees(0)
  }
}

type VProps = { pack: Pack; t: Terms; n?: number; month?: number; reveal?: boolean }

const pop = (i: number) => ({ initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.08 * i, duration: 0.3 } })

function Token({ children, strong, i }: { children: React.ReactNode; strong?: boolean; i: number }) {
  return (
    <motion.span {...pop(i)} className={cn("tabular rounded-full px-2.5 py-1 text-[14px] font-semibold", strong ? "bg-current/15" : "ring-1 ring-current/30")}>
      {children}
    </motion.span>
  )
}

export function InHandVisual({ pack, t }: VProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
      <Token i={0}>
        {pack.v.loan} {rupees(t.amount)}
      </Token>
      <span className="opacity-70">−</span>
      <Token i={1}>
        {pack.v.fee} {rupees(t.processingFee)}
      </Token>
      <span className="opacity-70">=</span>
      <Token i={2} strong>
        {pack.v.inHand} {rupees(t.inHand)}
      </Token>
    </div>
  )
}

export function MonthlyVisual({ pack, t }: VProps) {
  const dots = t.months <= 36
  // up to twelve a row, rows of equal length: 18 → 9 + 9, 24 → 12 + 12
  const perRow = Math.ceil(t.months / Math.ceil(t.months / 12))
  return (
    <div className="flex items-center gap-3">
      {dots ? (
        <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${perRow}, auto)` }}>
          {Array.from({ length: t.months }, (_, i) => (
            <motion.span
              key={i}
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: Math.min(0.6, 0.04 * i), type: "spring", stiffness: 400, damping: 18 }}
              className={cn("rounded-full bg-current", t.months <= 12 ? "size-3.5" : t.months <= 24 ? "size-2.5" : "size-2")}
            />
          ))}
        </div>
      ) : (
        <div className="h-3 w-40 rounded-full bg-current/80" />
      )}
      <span className="whitespace-nowrap text-[14px] font-semibold">
        × {t.months} {pack.v.months}
      </span>
    </div>
  )
}

export function TotalVisual({ pack, t }: VProps) {
  const got = t.total > 0 ? t.inHand / t.total : 1
  return (
    <div className="space-y-2 text-[13px]">
      <div className="flex items-center gap-2">
        <span className="w-[5.5rem] shrink-0 opacity-80">{pack.v.got}</span>
        <div className="h-2.5 flex-1 rounded-full bg-current/10">
          <motion.div initial={{ width: 0 }} animate={{ width: `${got * 100}%` }} transition={{ duration: 0.8 }} className="h-full rounded-full bg-current/45" />
        </div>
      </div>
      <div className="flex items-center gap-2">
        <span className="w-[5.5rem] shrink-0 opacity-80">{pack.v.payBack}</span>
        <div className="h-2.5 flex-1 rounded-full bg-current/10">
          <motion.div initial={{ width: 0 }} animate={{ width: "100%" }} transition={{ duration: 0.9, delay: 0.2 }} className="h-full rounded-full bg-current" />
        </div>
      </div>
      <div className="text-right text-[14px] font-semibold">
        +{rupees(t.cost)} {pack.v.extra}
      </div>
    </div>
  )
}

export function LateFeeVisual({ pack, t, n, reveal = true }: VProps) {
  const count = n ?? 1
  const small = String(Math.round(t.lateFee)).length > 3
  return (
    <div className="flex flex-wrap items-center gap-2 text-[14px] font-semibold">
      {Array.from({ length: count }, (_, i) => (
        <motion.span
          key={i}
          initial={{ y: -10, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.15 * i, type: "spring", stiffness: 380, damping: 16 }}
          className={cn(
            "tabular grid size-11 place-items-center rounded-full",
            small ? "text-[12px]" : "text-[13px]",
            reveal ? "bg-current/15 ring-1 ring-current/40" : "border border-dashed border-current/60",
          )}
        >
          {reveal ? `+${Math.round(t.lateFee)}` : "₹?"}
        </motion.span>
      ))}
      {reveal ? <span className="ml-1">{n ? `= ${rupees(t.lateFee * count)}` : pack.v.perLate}</span> : null}
    </div>
  )
}

export function EarlyPayoffVisual({ pack, t, month, reveal = true }: VProps) {
  const W = t.foreclosure.withinMonths
  const free = t.foreclosure.pct === 0
  const cells = t.months <= 24 ? t.months : 0
  const at = month ? Math.min(92, Math.max(8, ((month - 0.5) / t.months) * 100)) : 0
  return (
    <div className="text-[13px]">
      <div className="relative pt-6">
        {month ? (
          <motion.span
            initial={{ left: "0%" }}
            animate={{ left: `${at}%` }}
            transition={{ duration: 0.7 }}
            className="absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-full bg-current/15 px-2 py-0.5 font-semibold"
          >
            {month} {pack.v.months}
          </motion.span>
        ) : null}
        {cells ? (
          <div className="flex gap-1">
            {Array.from({ length: cells }, (_, i) => (
              <span key={i} className={cn("h-6 min-w-0 flex-1 rounded-[5px]", !reveal ? "bg-current/15" : !free && i < W ? "bg-current" : "ring-1 ring-current/45")} />
            ))}
          </div>
        ) : (
          <div className="flex h-6 overflow-hidden rounded-[6px] ring-1 ring-current/45">
            {!free ? <span className={cn("h-full", reveal ? "bg-current" : "bg-current/15")} style={{ width: `${(W / t.months) * 100}%` }} /> : null}
          </div>
        )}
      </div>
      {reveal ? (
        free ? (
          <div className="mt-2 font-semibold">
            {pack.v.anyTime}: {pack.v.noCharge}
          </div>
        ) : (
          <div className="mt-2 flex justify-between gap-2 font-semibold">
            <span>
              {pack.v.before(W)}: {pack.v.charge(t.charge.amount, t.charge.per)}
            </span>
            <span className="text-right opacity-85">
              {pack.v.after(W)}: {pack.v.noCharge}
            </span>
          </div>
        )
      ) : null}
    </div>
  )
}

export function FactVisual({ fact, ...p }: VProps & { fact: FactId }) {
  switch (fact) {
    case "inHand":
      return <InHandVisual {...p} />
    case "monthly":
      return <MonthlyVisual {...p} />
    case "total":
      return <TotalVisual {...p} />
    case "lateFee":
      return <LateFeeVisual {...p} />
    case "earlyPayoff":
      return <EarlyPayoffVisual {...p} />
  }
}

/** A fact as a palette swatch: its name, one big rounded number, one flat picture. */
export function FactSwatch({
  fact,
  pack,
  t,
  n,
  month,
  reveal = true,
  question = false,
  askKind,
  className,
}: {
  fact: FactId
  pack: Pack
  t: Terms
  n?: number
  month?: number
  reveal?: boolean
  question?: boolean
  /** how the question is answered, when it differs from the fact's own kind (a wrong statement is yes/no) */
  askKind?: "number" | "yesno" | "words"
  className?: string
}) {
  const kind = askKind ?? KIND[fact]
  const tone = FACT_TONE[fact]
  const text = pack.facts(t)[fact]
  return (
    <div className={cn("rounded-[26px] p-5", className)} style={swatchStyle(fact)}>
      <div className="text-[15px] font-semibold" style={{ color: tone.sub }}>
        {text.title}
      </div>
      <div className="display tabular mt-1 text-[46px] font-semibold leading-[1.05]">
        {question ? (kind === "yesno" ? `${pack.ui.yes} / ${pack.ui.no}?` : kind === "words" ? "…?" : "₹ ?") : headline(fact, t)}
      </div>
      {(!question || ((fact === "lateFee" || fact === "earlyPayoff") && kind !== "words")) && (
        <div className="mt-4">
          <FactVisual fact={fact} pack={pack} t={t} n={n} month={month} reveal={reveal} />
        </div>
      )}
    </div>
  )
}
