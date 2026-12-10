/*
  A situation from her life, on her screen: the trouble, her money that day as pictures and
  amounts, then three numbered tiles. She can say "दूसरा", say what she'd do, or tap. The
  instalment itself is never shown: knowing it can be what the number after this asks.

  After a wrong choice, the right tile lights up while Samjha says why.
*/
import * as React from "react"
import { motion } from "motion/react"
import { Banknote, CalendarClock, CalendarMinus, CalendarX, Check, Clock, CloudRain, CloudSun, Coins, GraduationCap, HandCoins, Hourglass, Milk, PartyPopper, Phone, Pill, Scissors, Sparkles, Stethoscope, Thermometer, TrendingDown, Wallet, Wheat } from "lucide-react"
import { flow, type FlowState } from "@/app/flow"
import type { Pack } from "@/lib/i18n"
import { hasScenarios, type Action, type Shock } from "@/lib/scenarios"
import { SCENARIO_LINES } from "@/lib/scenario-lines"
import { SAKHI } from "@/lib/sakhi"
import { CHECK_LINES } from "@/lib/checks-lines"
import { cn, rupees } from "@/lib/utils"
import { Caption, KeyboardAnswer, KeyboardToggle, MIDDLE, MicButton, Transcript } from "./parts"

const SHOCK_ICON: Record<Shock, React.ElementType> = {
  animalSick: Stethoscope,
  milkDrop: Milk,
  illness: Thermometer,
  schoolFees: GraduationCap,
  rain: CloudRain,
  monsoon: CloudSun,
  latePay: Clock,
  festival: Sparkles,
  harvest: Wheat,
  marketDown: TrendingDown,
  ordersLate: Scissors,
  fewerDays: CalendarX,
  wedding: PartyPopper,
  lowSeason: CalendarMinus,
  otherKisht: HandCoins,
}
const MUST_ICON: Partial<Record<Shock, React.ElementType>> = { animalSick: Pill, illness: Pill, schoolFees: GraduationCap }
const ACTION_ICON: Record<Action, React.ElementType> = { pay: Banknote, wait: Hourglass, call: Phone }

/** The situation's screen; also shown, with the right tile lit, while a wrong choice is explained. */
export function ScenarioScreen({ s, pack }: { s: FlowState; pack: Pack }) {
  const sc = s.scen.list[s.scen.list.length - 1]
  if (!sc || !hasScenarios(s.lang)) return null
  const L = SCENARIO_LINES[s.lang]
  const choosing = s.phase === "choose"
  const voice = flow.answerMode !== "tap"
  const snap = sc.snap
  const Shock = SHOCK_ICON[sc.shock]
  const Must = MUST_ICON[sc.shock] ?? Pill
  return (
    <div className="flex h-full flex-col px-4 pb-3">
      <Caption className="mb-2" />
      <div className={cn(MIDDLE, "-mx-4 px-4")}>
        <div className="card rounded-[26px] p-4">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-haldi/40">
              <Shock className="size-5" />
            </span>
            <p className="pt-1 text-[15.5px] font-semibold leading-snug">{L.shock[sc.shock](rupees(snap.mustSpend))}</p>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Fact icon={Wallet} label={L.ui.cash} value={rupees(snap.cash)} />
            {snap.mustSpend > 0 ? <Fact icon={Must} label={L.ui.must} value={rupees(snap.mustSpend)} /> : null}
            <Fact icon={CalendarClock} label={L.ui.due} value={L.ui.inDays(snap.daysToDue)} />
            <Fact icon={Coins} label={L.ui.coming} value={snap.incoming > 0 ? `${rupees(snap.incoming)} · ${L.ui.inDays(snap.incomingDaysAway)}` : L.ui.nothing} />
          </div>
        </div>
        <div className="mt-3 text-center text-[17px] font-semibold">{L.ui.title}</div>
        <div className="mt-2 grid grid-cols-3 gap-2.5">
          {sc.options.map((o, i) => {
            const Icon = ACTION_ICON[o]
            const right = !choosing && i === sc.answer
            return (
              <motion.button
                key={o}
                type="button"
                disabled={!choosing}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: choosing || right ? 1 : 0.4, y: 0 }}
                transition={{ delay: choosing ? i * 0.06 : 0 }}
                whileTap={choosing ? { scale: 0.96 } : undefined}
                onClick={() => flow.choose(i)}
                aria-label={`${L.ordinal[i]}: ${L.action[o]}`}
                className={cn("clay clay-press relative flex min-h-[8.5rem] flex-col items-center justify-center gap-2 rounded-3xl px-1.5 py-3", right && "bg-moss/60")}
              >
                <span className="absolute left-2 top-2 grid size-7 place-items-center rounded-full bg-forest text-[14px] font-semibold text-cream">{i + 1}</span>
                <span className={cn("grid size-11 place-items-center rounded-full", right ? "bg-forest/15" : "bg-rose/35")}>{right ? <Check className="size-6" strokeWidth={2.6} /> : <Icon className="size-6" />}</span>
                <span className="text-center text-[13.5px] font-semibold leading-tight">{L.ui.tile[o]}</span>
              </motion.button>
            )
          })}
        </div>
      </div>
      <Transcript />
      {choosing ? (
        <div className="mb-1 flex justify-center gap-2">
          <button type="button" onClick={() => flow.example()} className="clay clay-press rounded-full px-3 py-1.5 text-[13px] font-medium">
            {SAKHI[s.lang].exampleLabel}
          </button>
          <button type="button" onClick={() => void flow.needHelp()} className="clay clay-press rounded-full px-3 py-1.5 text-[13px] font-medium">
            {SAKHI[s.lang].helpLabel}
          </button>
          <button type="button" onClick={() => flow.pickNotSure()} className="clay clay-press rounded-full px-3 py-1.5 text-[13px] font-medium">
            {CHECK_LINES[s.lang].ui.notSure}
          </button>
        </div>
      ) : null}
      {choosing && voice ? (
        <div className="flex items-end justify-center gap-4">
          <div className="w-11" />
          <MicButton size={80} />
          <div className="mb-7">
            <KeyboardToggle />
          </div>
        </div>
      ) : (
        <div className={voice ? "h-[118px]" : "h-4"} aria-hidden />
      )}
      {choosing ? <KeyboardAnswer /> : null}
      <span className="sr-only">{pack.ui.pictures}</span>
    </div>
  )
}

function Fact({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-cream px-2.5 py-2">
      <Icon className="size-[18px] shrink-0 text-forest/70" />
      <div className="min-w-0">
        <div className="text-[12px] leading-tight text-forest/65">{label}</div>
        <div className="tabular text-[15px] font-semibold leading-tight">{value}</div>
      </div>
    </div>
  )
}
