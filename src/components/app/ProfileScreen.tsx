/*
  Jeevan Chitra on her screen: one question at a time, pictures first. She can say it, tap it,
  skip one, or decline all four. The read-back shows what Samjha heard; nothing is kept until
  she says it's right.
*/
import * as React from "react"
import { motion } from "motion/react"
import { Briefcase, Calendar, CalendarDays, Carrot, Check, CloudRain, Coins, Ellipsis, HardHat, Milk, Scissors, Snowflake, Store, Sun, Wheat, X } from "lucide-react"
import { flow, type FlowState } from "@/app/flow"
import type { Pack } from "@/lib/i18n"
import { ARCHETYPES, PARTS, RHYTHMS, SEASONS, SEASON_MONTHS, type Archetype, type Part, type Profile, type Rhythm, type Season } from "@/lib/profile"
import { hasProfile, PROFILE_LINES, type ProfileLines } from "@/lib/profile-lines"
import { cn, rupees } from "@/lib/utils"
import { Caption, KeyboardAnswer, KeyboardToggle, MIDDLE, MicButton, Transcript } from "./parts"

const WORK_ICON: Record<Archetype, React.ElementType> = { dairy: Milk, vendor: Carrot, tailoring: Scissors, dailyWage: HardHat, farming: Wheat, kirana: Store, salaried: Briefcase, other: Ellipsis }
const RHYTHM_ICON: Record<Rhythm, React.ElementType> = { daily: Sun, weekly: CalendarDays, monthly: Calendar, seasonal: Wheat, lump: Coins }
const SEASON_ICON: Record<Season, React.ElementType> = { summer: Sun, monsoon: CloudRain, winter: Snowflake }

/** a good month's money, as pictures */
const GOOD_CHOICES = [5000, 8000, 10000, 15000, 20000, 30000]
/** a hard month's: up to five amounts below the good month, and "nothing" */
const hardChoices = (good: number | null) => [0, ...[1000, 2000, 3000, 5000, 8000, 10000, 15000, 20000].filter((v) => good === null || v < good).slice(-5)]
const OTHER_CHOICES = [0, 500, 1000, 2000, 3000, 5000]

export function ProfileScreen({ s, pack }: { s: FlowState; pack: Pack }) {
  if (!hasProfile(s.lang)) return null
  const L = PROFILE_LINES[s.lang]
  const d = s.pdraft
  const voice = flow.answerMode !== "tap"
  const title: Record<FlowState["pdraft"]["step"], string> = {
    work: L.ui.work,
    timing: L.ui.timing,
    amounts: L.ui.good,
    bad: L.ui.bad,
    other: L.ui.other,
    readback: L.ui.right,
    fix: L.ui.change,
  }
  return (
    <div className="flex h-full flex-col px-4 pb-3">
      <Caption className="mb-2" />
      <div className={cn(MIDDLE, "-mx-4 px-4")}>
        <div className="mb-3 text-center text-[17px] font-semibold">{title[d.step]}</div>
        {d.step === "work" ? (
          <Tiles cols={2} items={ARCHETYPES.map((a) => ({ key: a, icon: WORK_ICON[a], label: L.ui.archetype[a], on: () => flow.profileWork(a) }))} />
        ) : null}
        {d.step === "timing" ? (
          <>
            <Tiles cols={3} items={RHYTHMS.map((r) => ({ key: r, icon: RHYTHM_ICON[r], label: L.ui.rhythm[r], on: () => flow.profileTiming(r) }))} />
            <Seasons L={L} p={d.p} className="mt-4" />
          </>
        ) : null}
        {d.step === "amounts" ? <Amounts choices={GOOD_CHOICES} L={L} pick={(v) => flow.profileAmount(v)} /> : null}
        {d.step === "bad" ? (
          <>
            {/* a tap on "when" above moves nothing on; a tap on an amount does, so "when" comes first */}
            <Seasons L={L} p={d.p} className="mb-3" />
            <Amounts choices={hardChoices(d.p.good)} L={L} pick={(v) => flow.profileAmount(v)} />
            {d.p.good !== null ? (
              <button type="button" onClick={() => flow.profileAmount(d.p.good)} className="clay clay-press mx-auto mt-2 rounded-full px-4 py-2 text-[14px] font-medium">
                {L.ui.same}
              </button>
            ) : null}
          </>
        ) : null}
        {d.step === "other" ? <Amounts choices={OTHER_CHOICES} L={L} zero={L.ui.none} pick={(v) => flow.profileOther(v)} /> : null}
        {d.step === "readback" || d.step === "fix" ? <ReadBack L={L} p={d.p} fix={d.step === "fix"} /> : null}
        {d.step !== "readback" && d.step !== "fix" ? (
          <div className="mt-3 flex items-center justify-center gap-3">
            <button type="button" onClick={() => skipStep(d.step)} className="clay clay-press rounded-full px-5 py-2 text-[15px] font-medium text-forest/80">
              {L.ui.skip}
            </button>
            {d.step === "work" ? (
              <button type="button" onClick={() => flow.profileSkip()} className="rounded-full px-3 py-2 text-[14px] text-forest/65 underline decoration-forest/25 underline-offset-2">
                {L.ui.decline}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      {/* outside the scrolling list, so yes and no are on screen even on a small phone with large text */}
      {d.step === "readback" ? (
        <div className="grid shrink-0 grid-cols-2 gap-3 pt-2">
          <button type="button" onClick={() => flow.profileConfirm(true)} className="clay-tone clay-press flex h-14 items-center justify-center gap-2 rounded-2xl bg-moss text-[20px] font-semibold text-forest" style={{ "--clay": "#839958" } as React.CSSProperties}>
            <Check className="size-6" strokeWidth={2.6} /> {pack.ui.yes}
          </button>
          <button type="button" onClick={() => flow.profileConfirm(false)} className="clay clay-press flex h-14 items-center justify-center gap-2 rounded-2xl text-[20px] font-semibold">
            <X className="size-6" strokeWidth={2.6} /> {pack.ui.no}
          </button>
        </div>
      ) : null}
      <Transcript />
      {voice ? (
        <div className="flex items-end justify-center gap-4">
          <div className="w-11" />
          <MicButton size={72} />
          <div className="mb-6">
            <KeyboardToggle />
          </div>
        </div>
      ) : null}
      <KeyboardAnswer />
    </div>
  )
}

function skipStep(step: FlowState["pdraft"]["step"]) {
  if (step === "work") flow.profileWork(null)
  else if (step === "timing") flow.profileTiming(null)
  else if (step === "amounts" || step === "bad") flow.profileAmount(null)
  else if (step === "other") flow.profileOther(null)
}

type Tile = { key: string; icon: React.ElementType; label: string; on: () => void }

function Tiles({ items, cols }: { items: Tile[]; cols: 2 | 3 }) {
  return (
    <div className={cn("grid gap-2", cols === 2 ? "grid-cols-2" : "grid-cols-3")}>
      {items.map((t, i) => (
        <motion.button
          key={t.key}
          type="button"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.04 }}
          whileTap={{ scale: 0.96 }}
          onClick={t.on}
          className={cn("clay clay-press flex items-center rounded-2xl", cols === 2 ? "h-[60px] gap-2.5 px-3 text-left" : "h-[76px] flex-col justify-center gap-1 px-1 text-center")}
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-haldi/35">
            <t.icon className="size-5" strokeWidth={2.2} />
          </span>
          <span className="text-[14.5px] font-semibold leading-tight">{t.label}</span>
        </motion.button>
      ))}
    </div>
  )
}

/** Optional: which seasons are hard. Each chip turns on or off; nothing is said. Shown with the timing and again with the hard month. */
function Seasons({ L, p, className }: { L: ProfileLines; p: Profile; className?: string }) {
  return (
    <div className={className}>
      <div className="mb-2 text-center text-[14px] font-medium text-forest/75">{L.ui.hardWhen}</div>
      <div className="flex justify-center gap-2">
        {SEASONS.map((season) => {
          const on = SEASON_MONTHS[season].every((m) => p.lowMonths.includes(m))
          const Icon = SEASON_ICON[season]
          return (
            <button
              key={season}
              type="button"
              aria-pressed={on}
              onClick={() => flow.profileSeason(season)}
              className={cn("clay-press flex items-center gap-1.5 rounded-full px-3 py-2 text-[14px] font-medium", on ? "clay-tone bg-forest text-cream" : "clay")}
            >
              <Icon className="size-4" /> {L.ui.season[season]}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Amounts({ choices, L, pick, zero }: { choices: number[]; L: ProfileLines; pick: (v: number) => void; zero?: string }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {choices.map((c, i) => (
        <motion.button
          key={c}
          type="button"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.04 }}
          whileTap={{ scale: 0.96 }}
          onClick={() => pick(c)}
          className="clay clay-press flex h-[68px] flex-col items-center justify-center rounded-2xl"
        >
          <span className="display tabular text-[19px] font-semibold">{c === 0 ? (zero ?? L.ui.nothing) : rupees(c)}</span>
          {c > 0 ? <span className="text-[12px] text-forest/65">{L.ui.perMonth}</span> : null}
        </motion.button>
      ))}
    </div>
  )
}

/** What Samjha heard, part by part. After a "no", each part is a button: tap the one to change. */
function ReadBack({ L, p, fix }: { L: ProfileLines; p: Profile; fix: boolean }) {
  const seasons = SEASONS.filter((x) => SEASON_MONTHS[x].every((m) => p.lowMonths.includes(m))).map((x) => L.ui.season[x])
  const value: Record<Part, string> = {
    work: L.ui.archetype[p.archetype],
    timing: [p.rhythm ? L.ui.rhythm[p.rhythm] : "", seasons.length ? `${L.ui.hardWhen.replace(/\?$/, "")}: ${seasons.join(", ")}` : ""].filter(Boolean).join(" · ") || "—",
    amounts: [p.good !== null ? `${L.ui.good}: ${rupees(p.good)}` : "", p.bad !== null ? `${L.ui.bad}: ${p.bad === 0 ? L.ui.nothing : rupees(p.bad)}` : ""].filter(Boolean).join(" · ") || "—",
    other: p.other.monthly === 0 ? L.ui.none : [p.other.monthly !== null ? rupees(p.other.monthly) : "", p.other.kinds.map((k) => L.names[k]).join(", ")].filter(Boolean).join(" · ") || "—",
  }
  const icon: Record<Part, React.ElementType> = { work: WORK_ICON[p.archetype], timing: p.rhythm ? RHYTHM_ICON[p.rhythm] : Calendar, amounts: Coins, other: Coins }
  return (
    <div className="flex w-full flex-col gap-1.5">
      {PARTS.map((part) => {
        const Icon = icon[part]
        const row = (
          <>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-haldi/35">
              <Icon className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] leading-tight text-forest/65">{L.ui.part[part]}</span>
              <span className="block text-[15px] font-semibold leading-snug">{value[part]}</span>
            </span>
          </>
        )
        return fix ? (
          <button key={part} type="button" onClick={() => flow.profileFix(part)} className="clay clay-press flex items-center gap-2.5 rounded-2xl px-3 py-2 text-left">
            {row}
          </button>
        ) : (
          <div key={part} className="card flex items-center gap-2.5 rounded-2xl px-3 py-1.5">
            {row}
          </div>
        )
      })}
    </div>
  )
}
