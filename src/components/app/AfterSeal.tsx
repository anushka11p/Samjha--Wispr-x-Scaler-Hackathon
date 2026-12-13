/*
  What she gets once all five are understood: her "Samjhdaar" badge, a small recharge reward from
  the lender's customer-education budget (never tied to borrowing), the lender's signature, and
  "Ask Sakhi" to ask anything about her loan, answered only from its own numbers.
*/
import { motion } from "motion/react"
import { Award, BadgeCheck, Gift, MessageCircleQuestion } from "lucide-react"
import { flow, type FlowState } from "@/app/flow"
import { EXTRA, INTENTS } from "@/lib/ask"
import { hasScenarios } from "@/lib/scenarios"
import { SCENARIO_LINES } from "@/lib/scenario-lines"
import { MicButton } from "./parts"

export function RewardCard({ s }: { s: FlowState }) {
  const x = EXTRA[s.lang]
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.05 }} className="mt-5 space-y-2">
      <div className="card flex items-center gap-3 rounded-3xl p-4">
        <div className="grid size-14 shrink-0 place-items-center rounded-full bg-haldi/30">
          <Award className="size-7 text-[#7a5410]" strokeWidth={2.2} />
        </div>
        <div className="min-w-0">
          <div className="display text-[22px] font-semibold leading-tight">{x.badge}</div>
          <div className="text-[14px] text-forest/75">{x.badgeSub}</div>
        </div>
      </div>
      {/* the reward comes with the lender's signature: a record its server refused gets neither, so none is promised */}
      {s.sync === "refused" ? null : (
        <div className="card rounded-3xl p-4">
          <div className="flex items-center gap-2 text-[15px] font-semibold">
            <Gift className="size-5 text-teal" /> {x.voucher}
          </div>
          {s.signed?.voucher ? (
            <div className="mono mt-2 inline-block rounded-lg border border-dashed border-forest/35 bg-paper px-3 py-1.5 text-[15px] font-medium tracking-wide text-forest">{s.signed.voucher}</div>
          ) : (
            <div className="mt-1.5 text-[13px] text-forest/70">{s.sync === "sending" ? "…" : x.voucherPending}</div>
          )}
          <div className="mt-1 text-[13px] leading-snug text-forest/65">{x.voucherNote}</div>
          {s.signed ? (
            <div className="mt-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-teal">
              <BadgeCheck className="size-4" /> {x.verifiedLender(s.loan.lender.replace(/\s*\(demo\)$/, ""))}
            </div>
          ) : null}
        </div>
      )}
    </motion.div>
  )
}

export function AskCard({ s }: { s: FlowState }) {
  const x = EXTRA[s.lang]
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.3 }} className="card mt-4 rounded-3xl p-4">
      <div className="flex items-center gap-2 text-[18px] font-semibold">
        <MessageCircleQuestion className="size-5 text-teal" /> {x.askTitle}
      </div>
      <div className="mt-1 flex justify-center">
        <MicButton size={60} label={x.askHint} />
      </div>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {hasScenarios(s.lang) ? (
          // Sarathi: should I pay my instalment now? A traffic light from her own numbers
          <button type="button" onClick={() => flow.sarathi()} className="clay-tone clay-press flex items-center gap-1.5 rounded-full bg-haldi px-3 py-1.5 text-[13px] font-semibold text-forest" style={{ "--clay": "#e9b949" } as React.CSSProperties}>
            <span className="flex gap-0.5" aria-hidden>
              <span className="size-2 rounded-full bg-[#c4553f]" />
              <span className="size-2 rounded-full bg-[#e0a526] ring-1 ring-forest/30" />
              <span className="size-2 rounded-full bg-[#4f8a3c]" />
            </span>
            {SCENARIO_LINES[s.lang].sarathi.chip}
          </button>
        ) : null}
        {INTENTS.map((i) => (
          <button key={i} type="button" onClick={() => flow.askSamjha(i)} className={"clay-press rounded-full px-3 py-1.5 text-[13px] font-medium " + (s.answer?.intent === i ? "clay-tone bg-forest text-cream" : "clay")}>
            {x.chips[i]}
          </button>
        ))}
      </div>
      {s.answer ? (
        <motion.div key={s.answer.text} initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 rounded-2xl bg-forest/[0.06] p-3 text-[15px] leading-snug">
          {s.answer.pending ? <span className="animate-pulse">…</span> : s.answer.text}
          {s.answer.model ? <div className="mt-1.5 text-[12px] text-forest/55">Sakhi's agent, from your loan's numbers only</div> : null}
        </motion.div>
      ) : null}
    </motion.div>
  )
}
