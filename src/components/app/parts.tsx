import * as React from "react"
import { AnimatePresence, motion } from "motion/react"
import { Check, ChevronDown, Keyboard, Mic, MicOff, SendHorizontal } from "lucide-react"
import { flow, useFlow, type FlowState } from "@/app/flow"
import { useVoice } from "@/voice/speech"
import { LANGS, PACKS } from "@/lib/i18n"
import { FACTS } from "@/lib/kfs"
import { ISSUE_TEXT } from "@/voice/support"
import { EXTRA } from "@/lib/ask"
import { FACT_TONE } from "./visuals"
import Avatar from "@/components/ui/components-primitives-avatar"
import { cn } from "@/lib/utils"

export function Logo({ className, size = "md" }: { className?: string; size?: "md" | "lg" }) {
  const big = size === "lg"
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Avatar color="rose" px={big ? 36 : 28} />
      <span className={cn("display font-semibold leading-none tracking-tight", big ? "text-[26px]" : "text-[21px]")}>samjha</span>
    </div>
  )
}

/** Push-to-talk, the way WhatsApp voice notes work: hold, speak, let go. A quick tap listens until she pauses. */
export function MicButton({ label, size = 84, className }: { label?: string; size?: number; className?: string }) {
  const v = useVoice()
  const s = useFlow()
  const pack = PACKS[s.lang]
  const down = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    void flow.micDown()
  }
  const up = () => flow.micUp()
  // Brave, no speech support, plain http, or a dead speech service: the mic can't listen here
  const off = s.voiceIssue !== null && s.voiceIssue !== "denied" && s.voiceIssue !== "busy"
  // hands-free: while Samjha talks, she just waits; it listens by itself afterwards
  const idle = flow.answerMode === "hands" && v.speaking ? pack.ui.speakAfter : pack.ui.hold
  return (
    <div className={cn("flex flex-col items-center", className)}>
      <div className="relative grid place-items-center" style={{ width: size * 1.5, height: size * 1.3 }}>
        <AnimatePresence>
          {v.listening ? (
            <motion.span
              key="ring"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1.08 + v.level * 0.4 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 320, damping: 20 }}
              className="absolute rounded-full border-2 border-rose"
              style={{ width: size, height: size }}
            />
          ) : null}
        </AnimatePresence>
        <motion.button
          type="button"
          aria-label={pack.ui.hold}
          onPointerDown={down}
          onPointerUp={up}
          onPointerCancel={up}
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
          whileTap={{ scale: 0.95 }}
          className={cn(
            "clay-tone clay-press relative grid touch-none select-none place-items-center rounded-full outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-forest/40",
            off ? "bg-cream text-forest/35" : v.listening ? "bg-rose text-forest" : "bg-teal text-cream",
          )}
          style={{ width: size, height: size, "--clay": off ? "#c9c7a6" : v.listening ? "#d3968c" : "#105666" } as React.CSSProperties}
        >
          {off ? <MicOff className="size-[34%]" strokeWidth={2.2} /> : <Mic className="size-[36%]" strokeWidth={2.2} />}
        </motion.button>
      </div>
      <div className="-mt-2 min-h-5 text-center text-[14px] font-medium text-forest/80">{off ? pack.ui.voiceOff : v.listening ? pack.ui.listening : label ?? idle}</div>
    </div>
  )
}

/** What Samjha is saying right now: plain text to read along (and for the demo video). */
/** A screen's middle: centred when it fits, scrolling when it doesn't (a small phone, large text), so it is never drawn over the caption above or the buttons below. */
export const MIDDLE = "flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain py-1 [&>*:first-child]:mt-auto [&>*:last-child]:mb-auto"

export function Caption({ className }: { className?: string }) {
  const v = useVoice()
  return (
    <div className={cn("flex min-h-[54px] items-start justify-center gap-2 px-2", className)}>
      {v.caption ? (
        <>
          <motion.span className="mt-2 size-2 shrink-0 rounded-full bg-rose" animate={v.speaking ? { opacity: [1, 0.3, 1] } : { opacity: 0.3 }} transition={v.speaking ? { duration: 1, repeat: Infinity } : {}} />
          <AnimatePresence mode="wait">
            <motion.p
              key={v.caption}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="max-w-[20rem] text-[17px] leading-snug text-forest/90"
            >
              {v.caption}
            </motion.p>
          </AnimatePresence>
        </>
      ) : null}
    </div>
  )
}

export function Transcript() {
  const v = useVoice()
  const s = useFlow()
  return (
    <div className="flex min-h-[30px] items-center justify-center px-2">
      {v.listening && v.interim ? (
        <div className="rounded-full bg-rose/25 px-3 py-1 text-center text-[15px] text-forest">“{v.interim}”</div>
      ) : v.thinking ? (
        <div className="animate-pulse rounded-full bg-teal/15 px-3 py-1 text-center text-[15px] text-forest">{EXTRA[s.lang].thinking}</div>
      ) : s.voiceIssue ? (
        <div className="max-w-[20rem] text-center text-[13px] leading-snug text-forest/72">{ISSUE_TEXT[s.voiceIssue]}</div>
      ) : null}
    </div>
  )
}

/** Her kiosk (/#/b/CODE): no typing, and none of the officer's controls. */
export const Kiosk = React.createContext(false)
export const useKiosk = () => React.useContext(Kiosk)

export function KeyboardAnswer() {
  const s = useFlow()
  const kiosk = useKiosk()
  const [text, setText] = React.useState("")
  const pack = PACKS[s.lang]
  if (kiosk || !s.showKeyboard) return null
  return (
    <form
      className="clay-well mt-2 flex w-full items-center gap-2 rounded-full py-1 pl-4 pr-1"
      onSubmit={(e) => {
        e.preventDefault()
        flow.typed(text)
        setText("")
      }}
    >
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder={pack.ui.typeHere} className="min-w-0 flex-1 bg-transparent text-[15px] text-forest outline-none placeholder:text-forest/55" />
      <button type="submit" className="clay-tone clay-press grid size-9 place-items-center rounded-full bg-forest text-cream" aria-label="Send">
        <SendHorizontal className="size-4" />
      </button>
    </form>
  )
}

export function KeyboardToggle() {
  if (useKiosk()) return null
  return (
    <button type="button" onClick={() => flow.toggleKeyboard()} className="clay clay-press grid size-11 place-items-center rounded-full text-forest/70" aria-label="Type instead">
      <Keyboard className="size-[18px]" />
    </button>
  )
}

export function LangSwitch() {
  const s = useFlow()
  const [open, setOpen] = React.useState(false)
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} className="clay clay-press flex h-9 items-center gap-1 rounded-full px-3 text-[14px] font-medium text-forest/80">
        {PACKS[s.lang].native}
        <ChevronDown className="size-4 opacity-60" />
      </button>
      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="clay absolute right-0 top-11 z-50 grid w-64 grid-cols-2 gap-0.5 overflow-hidden rounded-2xl p-1"
          >
            {LANGS.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => {
                  flow.setLang(l)
                  setOpen(false)
                }}
                className={cn("flex w-full items-center justify-between gap-1 rounded-xl px-3 py-2 text-left text-[15px]", l === s.lang ? "bg-forest/8" : "hover:bg-forest/5")}
              >
                {PACKS[l].native}
                {l === s.lang ? <Check className="size-4 text-moss" /> : null}
              </button>
            ))}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

/** Five short strips, one per fact, in the fact's colour once it's done: the palette is the progress bar. */
export function Progress({ s }: { s: FlowState }) {
  const teach = ["ask", "confirm", "pictures", "correct", "reexplain"].includes(s.phase) || (s.phase === "teachIntro" && s.retry)
  const current = teach ? (s.q?.fact ?? null) : s.phase === "explain" ? FACTS[s.explainIndex] : null
  return (
    <div className="flex items-center gap-1" aria-label="progress">
      {FACTS.map((f) => {
        const st = s.facts[f].status
        // told so far: with situations the cards come just before each one, so not in order
        const done = teach ? st === "passed" : s.disclosed.includes(f) && f !== current
        const here = f === current
        const tone = FACT_TONE[f]
        const fill = done || here ? (tone.bg === "#fbf9e8" ? "#c9c7a6" : tone.bg) : "rgba(10,51,35,.12)"
        return <motion.span key={f} animate={{ width: here ? 26 : 16 }} className="h-1.5 rounded-full" style={{ background: st === "help" && teach && !here ? "#d39b2c" : fill }} />
      })}
    </div>
  )
}

export function TopBar() {
  const s = useFlow()
  return (
    <div className="relative z-20 flex h-14 shrink-0 items-center justify-between px-4">
      <Logo />
      <Progress s={s} />
      <LangSwitch />
    </div>
  )
}

export function RoundButton({ onClick, icon, label, primary, disabled }: { onClick: () => void; icon: React.ReactNode; label: string; primary?: boolean; disabled?: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="group flex w-[76px] flex-col items-center gap-1.5 disabled:opacity-40">
      <span className={cn("clay-press grid size-[58px] place-items-center rounded-full transition group-active:translate-y-px", primary ? "clay-tone bg-forest text-cream" : "clay text-forest")}>{icon}</span>
      <span className="text-[13px] font-medium text-forest/80">{label}</span>
    </button>
  )
}
