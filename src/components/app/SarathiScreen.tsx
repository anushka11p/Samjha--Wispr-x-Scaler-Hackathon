/*
  Sarathi, "paisa de doon?", after the seal: her numbers one at a time, as tiles she can tap or
  amounts she can say, then a traffic light and one short answer from decide() (sarathi.ts).
  Money she expects is asked "sure?" before it counts. With a number that can't be right there is
  no light, only a request to change it. Another lender's charge comes only if she brings it up.

  Her numbers live only in this session's state on this phone. Nothing on this screen is sent,
  except, on a red day and only with her yes, a request for a person to call her.
*/
import { useEffect, useRef } from "react"
import { motion } from "motion/react"
import { ArrowLeft, CalendarClock, Check, CircleHelp, Coins, HandCoins, Phone, Pill, RotateCcw, Wallet } from "lucide-react"
import { flow, type FlowState } from "@/app/flow"
import { SCENARIO_LINES, whenText } from "@/lib/scenario-lines"
import type { ScenarioLang } from "@/lib/scenarios"
import type { Light, SarathiStep } from "@/lib/sarathi"
import { cn, rupees } from "@/lib/utils"
import { KeyboardAnswer, KeyboardToggle, MIDDLE, MicButton, Transcript } from "./parts"

const AMOUNTS = [0, 500, 1000, 2000, 3000, 5000]
const DAYS = [0, 1, 2, 3, 5, 7, 10, 15]
const OTHERS = [200, 500, 1000, 2000, 5000]
const LAMP: Record<Light, string> = { red: "#c4553f", amber: "#e0a526", green: "#4f8a3c" }
/** the light's name, dark enough to read on the card */
const INK: Record<Light, string> = { red: "#9a3a28", amber: "#8a5f08", green: "#33652a" }
const NUMBER_STEPS: SarathiStep[] = ["cash", "must", "incoming", "inDays", "due"]

export function SarathiScreen({ s }: { s: FlowState }) {
  const sa = s.sarathi
  if (!sa) return null
  const lang = s.lang as ScenarioLang
  const L = SCENARIO_LINES[lang]
  const S = L.sarathi
  const voice = flow.answerMode !== "tap"
  const d = sa.draft
  const asking = NUMBER_STEPS.includes(sa.step as SarathiStep) ? (sa.step as SarathiStep) : null
  const days = asking === "inDays" || asking === "due"
  const money = (v: number | null) => (v === null ? "?" : v === 0 ? S.ui.none : rupees(v))
  const when = (v: number | null) => (v === null ? "?" : whenText(v, lang))
  const rows: Array<{ step: SarathiStep; icon: React.ElementType; label: string; value: string; on: boolean }> = [
    { step: "cash", icon: Wallet, label: L.ui.cash, value: money(d.cash), on: asking === "cash" },
    { step: "must", icon: Pill, label: L.ui.must, value: money(d.mustSpend), on: asking === "must" },
    {
      step: "incoming",
      icon: Coins,
      label: L.ui.coming,
      value: d.incoming === null || d.incoming === 0 ? money(d.incoming) : `${rupees(d.incoming)} · ${when(d.incomingDaysAway)}${d.sure === false ? ` · ${S.ui.notSure}` : ""}`,
      on: asking === "incoming" || asking === "inDays" || sa.step === "sure",
    },
    { step: "due", icon: CalendarClock, label: `${L.ui.due} ${rupees(s.t.emi)}`, value: when(d.daysToDue), on: asking === "due" },
  ]
  const light = sa.decision?.light ?? null
  // a decision with no light: a number to change, or a question for the officer
  const noLight = !!sa.decision && light === null
  // the newest question is at the bottom: keep it in view when the middle has to scroll
  const middle = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = middle.current
    if (el && el.scrollHeight > el.clientHeight) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" })
  }, [sa.step, sa.other, sa.told])

  return (
    <div className="flex h-full flex-col px-4 pb-3">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => flow.sarathiClose()} className="clay clay-press flex items-center gap-1 rounded-full px-3 py-1.5 text-[13px] font-medium">
          <ArrowLeft className="size-4" /> {S.ui.back}
        </button>
        <h2 className="display min-w-0 flex-1 truncate text-center text-[20px] font-semibold">{S.ui.title}</h2>
        <div className="w-[68px]" aria-hidden />
      </div>
      {/* no caption: each line Sarathi says is on the screen in its place (the question, the light, the red day's two questions) */}
      <div ref={middle} className={cn(MIDDLE, "-mx-4 px-4")}>
        <div className="grid grid-cols-2 gap-2">
          {rows.map((r) => (
            <button
              key={r.step}
              type="button"
              onClick={() => flow.sarathiFix(r.step)}
              className={cn("flex items-center gap-2 rounded-2xl bg-cream px-2.5 py-2 text-left ring-1 ring-line", r.on && "ring-2 ring-forest")}
            >
              <r.icon className="size-[18px] shrink-0 text-forest/70" />
              <span className="min-w-0">
                <span className="block text-[12px] leading-tight text-forest/65">{r.label}</span>
                <span className="tabular block text-[15px] font-semibold leading-tight">{r.value}</span>
              </span>
            </button>
          ))}
        </div>

        {asking ? (
          <>
            <div className="mt-3 text-center text-[16px] font-semibold leading-snug">{S.ask[asking]}</div>
            <div className={cn("mt-2 grid gap-2", days ? "grid-cols-4" : "grid-cols-3")}>
              {(days ? DAYS : AMOUNTS).map((v, i) => {
                const label = days ? whenText(v, lang) : money(v)
                return (
                  <motion.button
                    key={`${asking}-${v}`}
                    type="button"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.03 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => flow.sarathiSet(v)}
                    aria-label={label}
                    className="clay clay-press flex h-[58px] items-center justify-center rounded-2xl px-1"
                  >
                    <span className="display tabular text-center text-[16px] font-semibold leading-tight">{label}</span>
                  </motion.button>
                )
              })}
            </div>
          </>
        ) : null}

        {sa.step === "sure" ? (
          <>
            <div className="mt-3 text-center text-[16px] font-semibold leading-snug">{S.ask.sure}</div>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <button type="button" onClick={() => flow.sarathiSure(true)} className="clay clay-press flex h-14 items-center justify-center rounded-2xl text-[17px] font-semibold">
                {S.ui.sure}
              </button>
              <button type="button" onClick={() => flow.sarathiSure(false)} className="clay clay-press flex h-14 items-center justify-center rounded-2xl text-[17px] font-semibold">
                {S.ui.notSure}
              </button>
            </div>
          </>
        ) : null}
        {noLight ? (
          <motion.div key={`none-${sa.line}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="card mt-3 flex items-center gap-4 rounded-[26px] p-4">
            <CircleHelp className="size-10 shrink-0 text-forest/60" strokeWidth={1.8} aria-hidden />
            <div className="min-w-0">
              <div className="display text-[22px] font-semibold leading-tight">{S.ui.cantTell}</div>
              <p className="mt-1 text-[15px] leading-snug">{sa.line}</p>
            </div>
          </motion.div>
        ) : null}
        {light ? (
          <motion.div key={`${light}-${sa.line}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="card mt-3 flex items-center gap-4 rounded-[26px] p-4">
            <div role="img" aria-label={S.ui.light[light]} className="flex shrink-0 flex-col gap-1.5 rounded-[22px] bg-forest p-2">
              {(["red", "amber", "green"] as Light[]).map((l) => (
                <span key={l} className="block size-9 rounded-full" style={{ background: LAMP[l], opacity: l === light ? 1 : 0.2, boxShadow: l === light ? `0 0 18px ${LAMP[l]}` : "none" }} />
              ))}
            </div>
            <div className="min-w-0">
              <div className="display text-[22px] font-semibold leading-tight" style={{ color: INK[light] }}>
                {S.ui.light[light]}
              </div>
              <p className="mt-1 text-[15px] leading-snug">{sa.line}</p>
            </div>
          </motion.div>
        ) : null}

        {sa.step === "other" ? (
          <>
            <div className="mt-3 text-center text-[15px] font-semibold leading-snug">{S.otherAsk}</div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {OTHERS.map((v) => (
                <button key={v} type="button" onClick={() => flow.sarathiOther(v)} aria-label={rupees(v)} className="clay clay-press flex h-[54px] items-center justify-center rounded-2xl">
                  <span className="display tabular text-[16px] font-semibold">{rupees(v)}</span>
                </button>
              ))}
              <button type="button" onClick={() => flow.sarathiOther(null)} className="clay clay-press flex h-[54px] items-center justify-center rounded-2xl text-[16px] font-semibold">
                {S.ui.dont}
              </button>
            </div>
          </>
        ) : null}

        {light === "red" && sa.other !== null ? (
          <div className="card mt-3 grid grid-cols-2 gap-2 rounded-3xl p-3 text-center">
            <div>
              <div className="text-[12px] text-forest/65">{S.ui.lateFee}</div>
              <div className="display tabular text-[24px] font-semibold" style={{ color: s.t.lateFee > sa.other ? INK.red : undefined }}>
                {rupees(s.t.lateFee)}
              </div>
            </div>
            <div>
              <div className="text-[12px] text-forest/65">{S.ui.other}</div>
              <div className="display tabular text-[24px] font-semibold" style={{ color: sa.other > s.t.lateFee ? INK.red : undefined }}>
                {rupees(sa.other)}
              </div>
            </div>
          </div>
        ) : null}

        {light === "red" && (sa.step === "handoff" || sa.step === "done") ? (
          // only if she brings it up: a loan someone is offering, next to her late fee
          <button type="button" onClick={() => flow.sarathiCompare()} className="mx-auto mt-2 flex items-center gap-1.5 text-[13px] font-medium text-forest/70 underline decoration-line underline-offset-4">
            <HandCoins className="size-4" /> {S.ui.compare}
          </button>
        ) : null}
        {sa.step === "handoff" ? (
          <>
            <div className="mt-3 text-center text-[15px] font-semibold leading-snug">{S.handoffAsk}</div>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <button type="button" onClick={() => flow.sarathiHandoff(true)} className="clay-tone clay-press flex h-14 items-center justify-center gap-2 rounded-2xl bg-moss text-[17px] font-semibold text-forest" style={{ "--clay": "#839958" } as React.CSSProperties}>
                <Phone className="size-5" /> {S.ui.tell}
              </button>
              <button type="button" onClick={() => flow.sarathiHandoff(false)} className="clay clay-press flex h-14 items-center justify-center rounded-2xl text-[17px] font-semibold">
                {S.ui.dont}
              </button>
            </div>
          </>
        ) : null}

        {sa.told ? (
          <div className="mx-auto mt-3 flex items-center gap-1.5 rounded-full bg-moss/40 px-3 py-1.5 text-[14px] font-semibold">
            <Check className="size-4" strokeWidth={2.6} /> {S.ui.sent}
          </div>
        ) : sa.told === false ? (
          <p className="mt-3 px-2 text-center text-[14px] leading-snug text-forest/75">{S.handoffNo}</p>
        ) : null}
      </div>
      <Transcript />
      <div className="flex items-end justify-center gap-4">
        {light ? (
          <button type="button" onClick={() => flow.sarathi()} className="clay clay-press mb-5 flex items-center gap-1.5 rounded-full px-3 py-2 text-[13px] font-medium">
            <RotateCcw className="size-4" /> {S.ui.again}
          </button>
        ) : (
          <div className="w-11" />
        )}
        {voice ? <MicButton size={68} /> : null}
        <div className="mb-6">
          <KeyboardToggle />
        </div>
      </div>
      <KeyboardAnswer />
    </div>
  )
}
