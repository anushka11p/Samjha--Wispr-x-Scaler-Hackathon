/*
  The borrower's phone. Every screen has one job, one big action, and a voice that
  explains it; text is there to read along, never required.
*/
import * as React from "react"
import { AnimatePresence, motion } from "motion/react"
import QRCode from "qrcode"
import { ArrowLeft, ArrowRight, Check, Headphones, Hourglass, Mic, MicOff, Play, RotateCcw, User, Users, X } from "lucide-react"
import { flow, useFlow, type FlowState } from "@/app/flow"
import { useVoice, say } from "@/voice/speech"
import { OrbBuddy, type Mood } from "@/components/buddy/OrbBuddy"
import { FACTS, firstNameOf } from "@/lib/kfs"
import { LANGS, PACKS, type Pack } from "@/lib/i18n"
import { copyUrl, encodeCopy, sealCode } from "@/lib/record"
import type { Question } from "@/lib/questions"
import { cn, rupees } from "@/lib/utils"
import { FACT_TONE, FactSwatch, headline, swatchStyle } from "./visuals"
import { Caption, Kiosk, KeyboardAnswer, KeyboardToggle, Logo, MIDDLE, MicButton, RoundButton, TopBar, Transcript, useKiosk } from "./parts"
import { ALONE_LINES, hasAlone } from "@/lib/alone"
import { buddyScale, textScale } from "./buddy-scale"
import { OfficerSummary } from "./OfficerSummary"
import { OfficerSetup } from "./OfficerSetup"
import { Stamp } from "./indian"
import { AskCard, RewardCard } from "./AfterSeal"
import { SarathiScreen } from "./SarathiScreen"
import { ProfileScreen } from "./ProfileScreen"
import { ScenarioScreen } from "./ScenarioScreen"
import { numberWhy, SCENARIO_LINES } from "@/lib/scenario-lines"
import { hasScenarios, sealUsesHeadline } from "@/lib/scenarios"
import { SAKHI } from "@/lib/sakhi"
import { KEEP_LINES, hasKeep } from "@/lib/keep"
import { groupSum } from "@/lib/numeracy"
import { CHECK_LINES } from "@/lib/checks-lines"
import { INCOME_CHOICES, OTHER_EMI_CHOICES } from "@/lib/checks"

const BUDDY_H: Record<FlowState["phase"], number> = {
  officer: 0,
  handover: 240,
  consent: 170,
  keep: 150,
  alone: 150,
  intro: 250,
  money: 120,
  profile: 104,
  explain: 128,
  teachIntro: 240,
  choose: 72,
  ask: 132,
  confirm: 116,
  pictures: 104,
  correct: 190,
  reexplain: 112,
  handback: 0,
  sealed: 92,
}

function moodFor(s: FlowState, speaking: boolean, listening: boolean): Mood {
  if (s.phase === "sealed" && !s.sarathi) return "celebrate"
  if (s.phase === "correct") return "happy"
  if (listening) return "listen"
  if (s.phase === "reexplain" && !speaking) return "gentle"
  if (speaking) return "talk"
  return "idle"
}

const fade = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.25, ease: [0.2, 0.8, 0.2, 1] as const },
}

/** Sakhi's face gives up height on a small screen or with large text, so the words fit. */
function useBuddyScale() {
  const [k, setK] = React.useState(1)
  React.useEffect(() => {
    const measure = () => setK(buddyScale(window.innerHeight, textScale()))
    measure()
    window.addEventListener("resize", measure)
    return () => window.removeEventListener("resize", measure)
  }, [])
  return k
}

export function SamjhaApp({ lite = false, kiosk = false }: { lite?: boolean; kiosk?: boolean }) {
  const s = useFlow()
  const v = useVoice()
  const pack = PACKS[s.lang]
  const mood = moodFor(s, v.speaking, v.listening && s.phase !== "officer")
  // a situation being chosen, or a wrong choice being explained (no number was asked: no question)
  const choosing = s.phase === "choose" || (s.phase === "reexplain" && s.mode === "scenario" && !s.q)
  const teach = !choosing && ["ask", "confirm", "pictures", "correct", "reexplain"].includes(s.phase)
  const sarathi = s.phase === "sealed" && !!s.sarathi
  const key = sarathi ? "sarathi" : s.phase === "explain" ? `explain-${s.explainIndex}` : choosing ? `choose-${s.scen.list.length}` : teach ? `teach-${s.q?.id}` : s.phase === "profile" ? `profile-${s.pdraft.step}` : s.phase
  const showTop = !["officer", "handback", "handover", "sealed"].includes(s.phase)
  const k = useBuddyScale()

  return (
    <Kiosk.Provider value={kiosk}>
    <div className={cn("relative flex h-full w-full flex-col overflow-hidden bg-paper text-forest", lite && "lite")}>
      {showTop ? <TopBar /> : null}
      {showTop && s.consent ? <RecordingPill s={s} /> : null}
      <motion.div className="relative z-10 shrink-0" initial={false} animate={{ height: Math.round((sarathi ? 60 : BUDDY_H[s.phase]) * k) }} transition={{ type: "spring", stiffness: 140, damping: 22 }}>
        <OrbBuddy mood={mood} level={v.level} className="absolute inset-0" />
      </motion.div>
      <div className="relative z-10 min-h-0 flex-1">
        <AnimatePresence mode="wait">
          <motion.div key={key} {...fade} className="absolute inset-0">
            {s.phase === "officer" ? kiosk ? <KioskIdle /> : <OfficerSetup /> : null}
            {s.phase === "handover" ? <HandoverScreen s={s} pack={pack} /> : null}
            {s.phase === "consent" ? <ConsentScreen s={s} pack={pack} /> : null}
            {s.phase === "keep" ? <KeepScreen s={s} /> : null}
            {s.phase === "alone" ? <AloneScreen s={s} /> : null}
            {s.phase === "money" ? <MoneyScreen s={s} pack={pack} /> : null}
            {s.phase === "profile" ? <ProfileScreen s={s} pack={pack} /> : null}
            {s.phase === "intro" || s.phase === "explain" || s.phase === "teachIntro" ? <ExplainScreen s={s} pack={pack} /> : null}
            {choosing ? <ScenarioScreen s={s} pack={pack} /> : null}
            {teach ? <TeachScreen s={s} pack={pack} /> : null}
            {s.phase === "handback" ? <HandbackScreen /> : null}
            {s.phase === "sealed" ? sarathi ? <SarathiScreen s={s} /> : <SealedScreen s={s} pack={pack} /> : null}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
    </Kiosk.Provider>
  )
}

/** The kiosk before the officer sends a loan, or after a session ended: nothing for her to do yet. */
function KioskIdle() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
      <Hourglass className="size-10 text-forest/50" strokeWidth={1.6} />
      <p className="text-[15px] leading-relaxed text-forest/70">Waiting for the officer to start a session.</p>
    </div>
  )
}

// ---------------- handover ----------------

function HandoverScreen({ s, pack }: { s: FlowState; pack: Pack }) {
  const name = firstNameOf(s.loan.borrower.name)
  const kiosk = useKiosk()
  return (
    <div className="flex h-full flex-col items-center justify-between px-6 pb-8 pt-1 text-center">
      <div className="text-[13px] font-medium text-forest/70">
        {kiosk ? null : <>Officer: {s.retry ? "hand the phone back to" : "hand the phone to"} {name}</>}
      </div>
      {!s.checks.officerAway ? (
        <div className="flex max-w-[19rem] flex-col items-center">
          <h2 className="text-[22px] font-semibold leading-tight tracking-[-0.01em]">Let {name} answer on her own</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-forest/75">Hand her the phone and step out of earshot until she gives it back. Answers whispered to her don't show her understanding.</p>
          <button type="button" onClick={() => flow.officerStepsAway()} className="clay-tone clay-press mt-6 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-forest px-5 text-[16px] font-semibold text-cream">
            I'm stepping away <ArrowRight className="size-5" />
          </button>
        </div>
      ) : (
      <div className="flex flex-col items-center">
        <div className="relative grid place-items-center">
          <motion.span className="absolute size-[150px] rounded-full border-2 border-rose" animate={{ scale: [1, 1.25], opacity: [0.8, 0] }} transition={{ duration: 2, repeat: Infinity, ease: "easeOut" }} />
          <motion.button type="button" whileTap={{ scale: 0.95 }} onClick={() => flow.borrowerStart()} className="clay-tone clay-press relative grid size-[150px] place-items-center rounded-full bg-forest text-cream">
            <span className="flex flex-col items-center">
              <Play className="size-10 fill-cream" />
              <span className="display mt-1 text-[22px] font-semibold leading-none">{pack.ui.start}</span>
            </span>
          </motion.button>
        </div>
        <p className="mt-6 max-w-[16rem] text-[17px] leading-snug text-forest/80">{pack.ui.startHint}</p>
        <div className="mt-4 flex max-w-[20rem] flex-wrap justify-center gap-1.5">
          {LANGS.map((l) => (
            <button key={l} type="button" onClick={() => flow.setLang(l)} className={cn("clay-press rounded-full px-3 py-1.5 text-[13px] font-medium", l === s.lang ? "clay-tone bg-forest text-cream" : "clay text-forest/80")}>
              {PACKS[l].native}
            </button>
          ))}
        </div>
      </div>
      )}
      {kiosk ? <span /> : (
        <button type="button" onClick={() => flow.restart()} className="flex items-center gap-1 text-[13px] text-forest/65">
          <ArrowLeft className="size-3.5" /> Officer setup
        </button>
      )}
    </div>
  )
}

// ---------------- consent ----------------

function ConsentScreen({ s, pack }: { s: FlowState; pack: Pack }) {
  return (
    <div className="flex h-full flex-col px-5 pb-7">
      <Caption className="mb-1" />
      <div className={cn(MIDDLE, "-mx-5 items-center px-5 text-center")}>
        <div className="display text-[30px] font-semibold leading-tight">{pack.ui.consentTitle}</div>
        <p className="mt-3 max-w-[18rem] text-[16px] leading-snug text-forest/80">{/* keeping her voice is asked on its own (KeepScreen), never bundled with listening */}{pack.ui.consentBody(false)}</p>
        <p className="mt-3 max-w-[19rem] text-[14px] leading-snug text-forest/70">{SAKHI[s.lang].consentDetail}</p>
        <div className="mt-3 flex items-center gap-2 text-[13px] font-medium text-forest/70">
          <span className="rounded-full bg-cream px-2.5 py-1">{pack.native}</span>
          <span className="flex items-center gap-1.5 rounded-full bg-cream px-2.5 py-1"><span className="size-2 rounded-full bg-forest/30" />{SAKHI[s.lang].notRecording}</span>
        </div>
      </div>
      {/* she can say हाँ / नहीं (Samjha listens on its own after asking), hold the mic, or tap */}
      <MicButton size={72} className="mb-3" />
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => flow.consentAnswer(true)} className="clay-tone clay-press flex h-16 items-center justify-center gap-2 rounded-2xl bg-moss text-[21px] font-semibold text-forest" style={{ "--clay": "#839958" } as React.CSSProperties}>
          <Check className="size-6" strokeWidth={2.6} /> {pack.ui.yes}
        </button>
        <button type="button" onClick={() => flow.consentAnswer(false)} className="clay clay-press flex h-16 items-center justify-center gap-2 rounded-2xl text-[21px] font-semibold">
          <X className="size-6" strokeWidth={2.6} /> {pack.ui.no}
        </button>
      </div>
    </div>
  )
}

/** "क्या आप अकेली हैं?": one person or more, as two pictures. Someone with her: no amount is said out loud. */
function AloneScreen({ s }: { s: FlowState }) {
  if (!hasAlone(s.lang)) return null
  const A = ALONE_LINES[s.lang]
  return (
    <div className="flex h-full flex-col px-5 pb-7">
      <Caption className="mb-1" />
      <div className={cn(MIDDLE, "-mx-5 items-center px-5 text-center")}>
        <div className="display text-[28px] font-semibold leading-tight">{A.title}</div>
      </div>
      <MicButton size={72} className="mb-3" />
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => flow.alone(true)} className="clay-tone clay-press flex min-h-[86px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-moss px-2 py-2.5 text-[16px] font-semibold leading-tight text-forest" style={{ "--clay": "#839958" } as React.CSSProperties}>
          <User className="size-8" strokeWidth={2.2} /> {A.yesTile}
        </button>
        <button type="button" onClick={() => flow.alone(false)} className="clay clay-press flex min-h-[86px] flex-col items-center justify-center gap-1.5 rounded-2xl px-2 py-2.5 text-[16px] font-semibold leading-tight">
          <Users className="size-8" strokeWidth={2.2} /> {A.noTile}
        </button>
      </div>
    </div>
  )
}

/** DPDP: may the sound of her answers be kept, right here, for the officer? A no changes nothing else. */
function KeepScreen({ s }: { s: FlowState }) {
  if (!hasKeep(s.lang)) return null
  const K = KEEP_LINES[s.lang]
  return (
    <div className="flex h-full flex-col px-5 pb-7">
      <Caption className="mb-1" />
      <div className={cn(MIDDLE, "-mx-5 items-center px-5 text-center")}>
        <div className="display text-[28px] font-semibold leading-tight">{K.title}</div>
      </div>
      <MicButton size={72} className="mb-3" />
      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => flow.keep(true)} className="clay-tone clay-press flex min-h-[86px] flex-col items-center justify-center gap-1.5 rounded-2xl bg-moss px-2 py-2.5 text-[16px] font-semibold leading-tight text-forest" style={{ "--clay": "#839958" } as React.CSSProperties}>
          <Mic className="size-8" strokeWidth={2.2} /> {K.yesTile}
        </button>
        <button type="button" onClick={() => flow.keep(false)} className="clay clay-press flex min-h-[86px] flex-col items-center justify-center gap-1.5 rounded-2xl px-2 py-2.5 text-[16px] font-semibold leading-tight">
          <MicOff className="size-8" strokeWidth={2.2} /> {K.noTile}
        </button>
      </div>
    </div>
  )
}

/** Always visible after consent: whether her voice is being kept, so it is never a secret. */
function RecordingPill({ s }: { s: FlowState }) {
  const lines = SAKHI[s.lang]
  const on = s.consent?.keepAudio === true
  return (
    <div className="pointer-events-none absolute right-3 top-12 z-20 flex items-center gap-1.5 rounded-full bg-cream/90 px-2.5 py-1 text-[12px] font-medium text-forest/80 shadow-sm" role="status">
      {on ? <motion.span className="size-2 rounded-full bg-rose" animate={{ opacity: [1, 0.35, 1] }} transition={{ duration: 1.4, repeat: Infinity }} /> : <span className="size-2 rounded-full bg-forest/30" />}
      {on ? lines.recording : lines.notRecording}
    </div>
  )
}

// ---------------- explanation ----------------

function ExplainScreen({ s, pack }: { s: FlowState; pack: Pack }) {
  const fx = pack.facts(s.t)
  const voice = flow.answerMode !== "tap"
  return (
    <div className="flex h-full flex-col px-4 pb-4">
      <Caption className="mb-2" />
      <div className={cn(MIDDLE, "-mx-4 px-4")}>
        {s.phase === "explain" ? <FactSwatch fact={FACTS[s.explainIndex]} pack={pack} t={s.t} /> : null}
        {s.phase === "explain" ? (
          <button type="button" onClick={() => flow.example()} className="clay clay-press mx-auto mt-3 rounded-full px-3.5 py-1.5 text-[13px] font-medium">
            {SAKHI[s.lang].exampleLabel}
          </button>
        ) : null}
        {s.phase === "intro" ? (
          <div className="flex flex-col items-center gap-4">
            <div className="display text-[24px] font-semibold">{pack.ui.explainTitle}</div>
            <div className="flex w-full max-w-[17rem] flex-col gap-1.5">
              {FACTS.map((f, i) => (
                <motion.div
                  key={f}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.12 * i }}
                  className="flex h-10 items-center rounded-2xl px-3.5 text-[13px] font-semibold"
                  style={swatchStyle(f)}
                >
                  {fx[f].title}
                </motion.div>
              ))}
            </div>
          </div>
        ) : null}
        {s.phase === "teachIntro" ? (
          <div className="flex flex-col items-center text-center">
            <div className="display text-[32px] font-semibold leading-tight">{s.retry ? pack.say.retryIntro : pack.ui.yourTurn}</div>
            {voice ? (
              <>
                <div className="clay-tone mt-5 grid size-20 place-items-center rounded-full bg-teal text-cream" style={{ "--clay": "#105666" } as React.CSSProperties}>
                  <Mic className="size-8" />
                </div>
                <div className="mt-3 text-[16px] text-forest/80">{flow.answerMode === "hands" ? pack.ui.speakAfter : pack.ui.hold}</div>
              </>
            ) : (
              <div className="mt-4 text-[16px] text-forest/80">{pack.ui.pictures}</div>
            )}
          </div>
        ) : null}
      </div>
      {s.phase !== "teachIntro" ? (
        <div className="mt-3 flex items-end justify-between">
          <RoundButton onClick={() => (s.phase === "explain" ? flow.repeatCard() : flow.nextCard())} icon={<RotateCcw className="size-5" />} label={pack.ui.again} />
          {voice ? <MicButton size={62} label=" " /> : <div />}
          <RoundButton primary onClick={() => flow.nextCard()} icon={<ArrowRight className="size-6" />} label={pack.ui.next} />
        </div>
      ) : null}
    </div>
  )
}

// ---------------- her household's money ----------------

function MoneyScreen({ s, pack }: { s: FlowState; pack: Pack }) {
  const L = CHECK_LINES[s.lang]
  const m = s.money
  const voice = flow.answerMode !== "tap"
  const choices = m.step === "income" ? INCOME_CHOICES : OTHER_EMI_CHOICES
  return (
    <div className="flex h-full flex-col px-4 pb-3">
      <Caption className="mb-2" />
      <div className={cn(MIDDLE, "-mx-4 px-4")}>
        <div className="mb-3 text-center text-[17px] font-semibold">{L.ui.money}</div>
        {m.heard !== null ? (
          <div className="card w-full rounded-[24px] p-5 text-center">
            <div className="display tabular text-[46px] font-semibold leading-none">{rupees(m.heard)}</div>
            <div className="mt-1 text-[15px] text-forest/70">{L.ui.perMonth}</div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button type="button" onClick={() => flow.moneyConfirm(true)} className="clay-tone clay-press flex h-16 items-center justify-center gap-2 rounded-2xl bg-moss text-[21px] font-semibold text-forest" style={{ "--clay": "#839958" } as React.CSSProperties}>
                <Check className="size-6" strokeWidth={2.6} /> {pack.ui.yes}
              </button>
              <button type="button" onClick={() => flow.moneyConfirm(false)} className="clay clay-press flex h-16 items-center justify-center gap-2 rounded-2xl text-[21px] font-semibold">
                <X className="size-6" strokeWidth={2.6} /> {pack.ui.no}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2">
              {choices.map((c, i) => (
                <motion.button
                  key={c}
                  type="button"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.04 }}
                  whileTap={{ scale: 0.96 }}
                  onClick={() => flow.moneySet(c)}
                  className="clay clay-press flex h-[68px] flex-col items-center justify-center rounded-2xl"
                >
                  <span className="display tabular text-[19px] font-semibold">{c === 0 ? L.ui.none : rupees(c)}</span>
                  {c > 0 ? <span className="text-[12px] text-forest/65">{L.ui.perMonth}</span> : null}
                </motion.button>
              ))}
            </div>
            <button type="button" onClick={() => flow.moneySet(null)} className="clay clay-press mx-auto mt-3 rounded-full px-5 py-2 text-[15px] font-medium text-forest/80">
              {L.ui.skip}
            </button>
          </>
        )}
      </div>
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

// ---------------- teach-back ----------------

function ConfirmCard({ value, pack }: { value: number; pack: Pack }) {
  return (
    <div className="card w-full rounded-[24px] p-5 text-center">
      <div className="text-[15px] text-forest/75">{pack.ui.youSaid}</div>
      <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 280, damping: 18 }} className="display tabular mt-1 text-[52px] font-semibold leading-none">
        {rupees(value)}
      </motion.div>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <button type="button" onClick={() => flow.confirmTap(true)} className="clay-tone clay-press flex h-16 items-center justify-center gap-2 rounded-2xl bg-moss text-[21px] font-semibold text-forest" style={{ "--clay": "#839958" } as React.CSSProperties}>
          <Check className="size-6" strokeWidth={2.6} /> {pack.ui.yes}
        </button>
        <button type="button" onClick={() => flow.confirmTap(false)} className="clay clay-press flex h-16 items-center justify-center gap-2 rounded-2xl text-[21px] font-semibold">
          <X className="size-6" strokeWidth={2.6} /> {pack.ui.no}
        </button>
      </div>
    </div>
  )
}

function PicturesCard({ q, pack, lang }: { q: Question; pack: Pack; lang: FlowState["lang"] }) {
  const L = CHECK_LINES[lang]
  return (
    <div className="w-full">
      <div className="mb-3 text-center text-[17px] font-semibold">{pack.ui.pictures}</div>
      <div className={cn("grid gap-2.5", q.kind === "yesno" ? "grid-cols-2" : "grid-cols-3")}>
        {q.choices.map((c, i) => (
          <motion.button
            key={String(c)}
            type="button"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.06 }}
            whileTap={{ scale: 0.96 }}
            onClick={() => flow.pickPicture(c)}
            aria-label={typeof c === "number" ? rupees(c) : c ? pack.ui.yes : pack.ui.no}
            className="clay clay-press flex h-32 flex-col items-center justify-center gap-2 rounded-3xl"
          >
            {typeof c === "number" ? (
              <>
                <span className="grid size-10 place-items-center rounded-full bg-rose/45 text-[17px] font-semibold">₹</span>
                <span className="display tabular text-[19px] font-semibold">{rupees(c)}</span>
              </>
            ) : (
              <>
                <span className={cn("grid size-12 place-items-center rounded-full", c ? "bg-moss/70" : "bg-forest/10")}>
                  {c ? <Check className="size-7" strokeWidth={2.6} /> : <X className="size-7" strokeWidth={2.6} />}
                </span>
                <span className="display text-[21px] font-semibold">{c ? pack.ui.yes : pack.ui.no}</span>
              </>
            )}
          </motion.button>
        ))}
      </div>
      <button type="button" onClick={() => flow.pickNotSure()} className="clay clay-press mx-auto mt-3 flex items-center gap-2 rounded-full px-5 py-2.5 text-[16px] font-semibold text-forest/85">
        <span className="grid size-7 place-items-center rounded-full bg-haldi/45 text-[15px]">?</span> {L.ui.notSure}
      </button>
    </div>
  )
}

function CorrectCard({ s, pack }: { s: FlowState; pack: Pack }) {
  const q = s.q
  if (!q) return null
  const last = s.facts[q.fact].attempts[s.facts[q.fact].attempts.length - 1]
  return (
    <div className="flex w-full flex-col items-center text-center">
      <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 15 }} className="clay-tone grid size-20 place-items-center rounded-full bg-moss" style={{ "--clay": "#839958" } as React.CSSProperties}>
        <Check className="size-11 text-forest" strokeWidth={2.8} />
      </motion.div>
      <div className="mt-4 text-[17px] font-semibold text-forest/80">{pack.facts(s.t)[q.fact].title}</div>
      {last && typeof last.value === "number" && last.grade === "approx" ? (
        <>
          <span className="mt-1 rounded-full bg-haldi/35 px-2.5 py-0.5 text-[13px] font-semibold">{SAKHI[s.lang].close}</span>
          <div className="display tabular mt-1 text-[38px] font-semibold">{rupees(q.expected as number)}</div>
          <div className="text-[14px] text-forest/65">
            {pack.ui.youSaid} {rupees(last.value)}
          </div>
        </>
      ) : null}
      {last && typeof last.value === "number" && last.grade !== "approx" ? <div className="display tabular text-[38px] font-semibold">{rupees(last.value)}</div> : null}
      {last && typeof last.value === "boolean" ? <div className="display text-[34px] font-semibold">{last.value ? pack.ui.yes : pack.ui.no}</div> : null}
    </div>
  )
}

/** The total, added up in groups so she never multiplies: three blocks of ₹10,000, not 2,000 × 15. */
function GroupBars({ emi, months, pack }: { emi: number; months: number; pack: Pack }) {
  const groups = groupSum(emi, months)
  if (groups.length > 6) return null
  return (
    <div className="mt-3 flex gap-1.5" aria-label="instalments added up in groups">
      {groups.map((g, i) => (
        <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 * i }} className="flex-1 rounded-xl bg-cream px-1.5 py-2 text-center" style={{ flexGrow: g.months }}>
          <div className="tabular text-[15px] font-semibold">{rupees(g.sum)}</div>
          <div className="text-[11.5px] text-forest/65">
            {g.months} {pack.v.months}
          </div>
        </motion.div>
      ))}
    </div>
  )
}

function TeachScreen({ s, pack }: { s: FlowState; pack: Pack }) {
  const q = s.q
  if (!q) return null
  const voice = flow.answerMode !== "tap"
  const micOn = voice && (s.phase === "ask" || s.phase === "confirm" || s.phase === "pictures")
  return (
    <div className="flex h-full flex-col px-4 pb-3">
      <Caption className="mb-2" />
      <div className={cn(MIDDLE, "-mx-4 px-4")}>
        <AnimatePresence mode="wait">
          <motion.div key={s.phase} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }} transition={{ duration: 0.2 }}>
            {s.phase === "ask" ? <FactSwatch fact={q.fact} pack={pack} t={s.t} n={q.n} month={q.month} reveal={false} question askKind={q.kind} /> : null}
            {s.phase === "confirm" && s.heardValue !== null ? <ConfirmCard value={s.heardValue} pack={pack} /> : null}
            {s.phase === "pictures" ? <PicturesCard q={q} pack={pack} lang={s.lang} /> : null}
            {s.phase === "correct" ? <CorrectCard s={s} pack={pack} /> : null}
            {s.phase === "reexplain" && q.scenario ? <ScenarioAnswer s={s} pack={pack} /> : null}
            {s.phase === "reexplain" && !q.scenario ? <FactSwatch fact={q.fact} pack={pack} t={s.t} n={q.n} month={q.month} reveal /> : null}
            {s.phase === "reexplain" && q.fact === "total" ? <GroupBars emi={s.t.emi} months={s.t.months} pack={pack} /> : null}
          </motion.div>
        </AnimatePresence>
      </div>
      <Transcript />
      {s.phase === "ask" || s.phase === "pictures" ? (
        <div className="mb-1 flex justify-center gap-2">
          <button type="button" onClick={() => flow.example()} className="clay clay-press rounded-full px-3 py-1.5 text-[13px] font-medium">
            {SAKHI[s.lang].exampleLabel}
          </button>
          <button type="button" onClick={() => void flow.needHelp()} className="clay clay-press rounded-full px-3 py-1.5 text-[13px] font-medium">
            {SAKHI[s.lang].helpLabel}
          </button>
          {s.phase === "ask" ? (
            <button type="button" onClick={() => flow.pickNotSure()} className="clay clay-press rounded-full px-3 py-1.5 text-[13px] font-medium">
              {CHECK_LINES[s.lang].ui.notSure}
            </button>
          ) : null}
        </div>
      ) : null}
      {micOn ? (
        <div className="flex items-end justify-center gap-4">
          <div className="w-11" />
          <MicButton size={80} />
          <div className="mb-7">
            <KeyboardToggle />
          </div>
        </div>
      ) : (
        <div className={voice ? "h-[118px]" : "h-4"} />
      )}
      <KeyboardAnswer />
    </div>
  )
}

/** A situation's number, after a wrong one: the right amount, and the rule in a line (the same words Samjha says). */
function ScenarioAnswer({ s, pack }: { s: FlowState; pack: Pack }) {
  const q = s.q
  const sc = s.scen.list[s.scen.list.length - 1]
  if (!q || !sc || !hasScenarios(s.lang)) return null
  return (
    <div className="rounded-[26px] p-5" style={swatchStyle(q.fact)}>
      <div className="text-[15px] font-semibold" style={{ color: FACT_TONE[q.fact].sub }}>
        {pack.facts(s.t)[q.fact].title}
      </div>
      <div className="display tabular mt-1 text-[46px] font-semibold leading-[1.05]">{rupees(q.expected as number)}</div>
      <p className="mt-3 text-[15px] font-medium leading-snug">{numberWhy(sc, q, s.t, s.lang)}</p>
    </div>
  )
}

// ---------------- officer: hand-back ----------------

function HandbackScreen() {
  const s = useFlow()
  const kiosk = useKiosk()
  if (kiosk) return <KioskWait s={s} />
  // after the situations, a fact she was never asked was explained, not missed
  const scenario = s.mode === "scenario"
  const left = FACTS.filter((f) => s.facts[f].status !== "passed" && (!scenario || s.facts[f].tries > 0 || s.facts[f].status === "help")).length
  return (
    <div className="noscroll h-full overflow-y-auto px-5 pb-8 pt-5">
      <div className="flex items-center justify-between">
        <Logo />
        <span className="rounded-full bg-haldi/30 px-2.5 py-1 text-[12.5px] font-semibold">Needs you</span>
      </div>
      <h2 className="mt-6 text-[25px] font-semibold leading-tight tracking-[-0.02em]">
        {left} {left === 1 ? "fact needs" : "facts need"} your explanation
      </h2>
      <p className="mt-2 text-[13px] leading-relaxed text-forest/75">
        Explain in person, in her language. Then hand the phone back: she'll be asked only these again. {scenario ? "Nothing is recorded as understood until she gets them right." : "Nothing is recorded as understood until she says all five back."}
      </p>
      <div className="card mt-4 rounded-3xl p-4">
        <OfficerSummary />
      </div>
      <button type="button" onClick={() => flow.officerRetry()} className="clay-tone clay-press mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-forest text-[16px] font-semibold text-cream">
        I've explained. Hand back to {firstNameOf(s.loan.borrower.name)} <ArrowRight className="size-5" />
      </button>
      <button type="button" onClick={() => flow.restart()} className="mt-3 w-full text-center text-[13px] text-forest/65">
        End without a record
      </button>
    </div>
  )
}

/** Her kiosk while the officer comes to explain: the console says which facts, never what she answered. */
function KioskWait({ s }: { s: FlowState }) {
  const text = hasAlone(s.lang) ? ALONE_LINES[s.lang].wait : PACKS[s.lang].say.handback
  return (
    <div className="flex h-full flex-col items-center justify-center gap-5 px-8 text-center">
      <motion.span animate={{ scale: [1, 1.08, 1] }} transition={{ duration: 2.4, repeat: Infinity }} className="grid size-24 place-items-center rounded-full bg-haldi/30">
        <Users className="size-11 text-forest/80" strokeWidth={1.8} />
      </motion.span>
      <p className="max-w-[18rem] text-[19px] font-medium leading-snug">{text}</p>
    </div>
  )
}

// ---------------- sealed ----------------

/** The five facts stack up like the palette swatches, then the stamp lands. */
function SealStack({ s, pack }: { s: FlowState; pack: Pack }) {
  const fx = pack.facts(s.t)
  return (
    <div className="relative">
      <div className="flex flex-col gap-1.5">
        {FACTS.map((f, i) => {
          const last = [...s.facts[f].attempts].reverse().find((a) => a.ok)
          // a close answer is understood, but the figure shown is always the Key Facts Statement's own
          const approx = last?.grade === "approx"
          // the loan's own figure unless hers is exactly it: never a situation's ₹0, the total's "no", or a close answer
          const said = sealUsesHeadline(f, last, s.mode) || !last ? headline(f, s.t) : typeof last.value === "number" ? rupees(last.value) : last.value ? pack.ui.yes : pack.ui.no
          return (
            <motion.div
              key={f}
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.12 * i, type: "spring", stiffness: 220, damping: 22 }}
              className="flex h-[52px] items-center justify-between rounded-2xl px-4"
              style={swatchStyle(f)}
            >
              <span className="text-[14px] font-semibold" style={{ color: FACT_TONE[f].sub }}>
                {fx[f].title}
              </span>
              <span className="flex items-center gap-2">
                {approx ? <span className="rounded-full bg-cream/80 px-2 py-0.5 text-[11.5px] font-semibold text-forest">{SAKHI[s.lang].close}</span> : null}
                <span className="display tabular text-[19px] font-semibold">{said}</span>
              </span>
            </motion.div>
          )
        })}
      </div>
      <motion.div
        initial={{ scale: 1.9, opacity: 0, rotate: -24 }}
        animate={{ scale: 1, opacity: 1, rotate: -10 }}
        transition={{ delay: 0.85, type: "spring", stiffness: 300, damping: 16 }}
        className="absolute -top-[110px] left-1/2 -ml-[54px]"
      >
        <Stamp size={108} date={s.record ? new Date(s.record.sealed) : new Date()} />
      </motion.div>
    </div>
  )
}

function SealedScreen({ s, pack }: { s: FlowState; pack: Pack }) {
  const kiosk = useKiosk()
  const [qr, setQr] = React.useState<string>("")
  const [url, setUrl] = React.useState("")
  const [showOfficer, setShowOfficer] = React.useState(false)
  React.useEffect(() => {
    if (!s.record || !s.sealHash) return
    const u = copyUrl(encodeCopy(s.record, s.sealHash))
    setUrl(u)
    void QRCode.toDataURL(u, { margin: 1, width: 360, errorCorrectionLevel: "L", color: { dark: "#0a3323", light: "#ffffff" } }).then(setQr)
  }, [s.record, s.sealHash])

  const hearAnswers = async () => {
    const clips = FACTS.map((f) => s.clips[`${f}:${s.facts[f].attempts.length - 1}`]).filter(Boolean) as string[]
    if (clips.length) {
      for (const c of clips) {
        await new Promise<void>((res) => {
          const a = new Audio(c)
          a.onended = () => res()
          a.onerror = () => res()
          void a.play().catch(() => res())
        })
      }
      return
    }
    const fx = pack.facts(s.t)
    const lines = FACTS.map((f) => {
      const last = [...s.facts[f].attempts].reverse().find((a) => a.ok)
      if (!last) return ""
      return `${fx[f].title}: ${typeof last.value === "number" ? rupees(last.value) : last.value ? pack.ui.yes : pack.ui.no}.`
    })
    void say(lines.join(" "), s.lang)
  }

  return (
    <div className="noscroll h-full overflow-y-auto px-5 pb-8 pt-1">
      {s.sealHash ? <div className="text-center"><span className="mono rounded-full bg-forest/[0.06] px-3 py-1 text-[12px] text-forest/70">{sealCode(s.sealHash)}</span></div> : null}
      <motion.h2 initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="display mt-3 text-center text-[28px] font-semibold leading-tight">
        {pack.ui.understood}
      </motion.h2>
      <p className="mt-1 text-center text-[15px] text-forest/75">{s.mode === "scenario" && hasScenarios(s.lang) ? SCENARIO_LINES[s.lang].ui.sealedSub : pack.ui.understoodSub}</p>

      <div className="mt-[122px]">
        <SealStack s={s} pack={pack} />
      </div>

      <RewardCard s={s} />

      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2 }} className="card mt-5 flex items-center gap-4 rounded-3xl p-4">
        <div className="shrink-0 rounded-2xl bg-white p-2 ring-1 ring-line">{qr ? <img src={qr} alt="QR code for her copy" className="size-[96px]" /> : <div className="size-[96px]" />}</div>
        <div className="min-w-0">
          <div className="text-[17px] font-semibold leading-tight">{pack.ui.copy}</div>
          {url ? (
            <a href={url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[13px] text-teal underline decoration-teal/30 underline-offset-2">
              Open copy
            </a>
          ) : null}
        </div>
      </motion.div>

      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <button type="button" onClick={() => void hearAnswers()} className="clay clay-press flex items-center justify-center gap-2 rounded-2xl py-3.5 text-[15px] font-semibold">
          <Headphones className="size-5" /> {pack.ui.hearAnswers}
        </button>
        <button type="button" onClick={() => flow.replayDone()} className="clay clay-press flex items-center justify-center gap-2 rounded-2xl py-3.5 text-[15px] font-semibold">
          <RotateCcw className="size-5" /> {pack.ui.again}
        </button>
      </div>

      <AskCard s={s} />

      {kiosk ? null : (
        <button type="button" onClick={() => setShowOfficer((o) => !o)} className="mt-5 w-full rounded-full py-2.5 text-center text-[14px] font-medium text-forest/75 ring-1 ring-line hover:text-forest">
          {showOfficer ? "Hide officer record" : "Officer record"}
        </button>
      )}
      <AnimatePresence>
        {showOfficer && !kiosk ? (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="card mt-2 rounded-3xl p-4">
              <OfficerSummary />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
      {kiosk ? null : (
        <button type="button" onClick={() => flow.restart()} className="mt-4 w-full text-[13px] text-forest/60">
          New session
        </button>
      )}
    </div>
  )
}
