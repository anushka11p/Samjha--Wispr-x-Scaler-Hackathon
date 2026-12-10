/*
  Her kiosk (/#/b/CODE). The officer's console sent the loan; it opens straight on her start button
  (one tap, because a browser plays no sound before one). One big mic, pictures first, no typing,
  none of the officer's controls, no login. Leaving it takes a long press on the lock.

  It tells the server where she is (liveStatusOf), never what she answered; the finished session
  goes to the lender as it always did, and is signed there. It checks every few seconds for the
  officer's two actions: "I've explained" (she's asked just those facts again) or "stopped".
*/
import * as React from "react"
import { useNavigate, useParams } from "react-router-dom"
import { motion } from "motion/react"
import { CircleSlash, Hourglass, Lock, LogOut } from "lucide-react"
import { SamjhaApp } from "@/components/app/SamjhaApp"
import { flow, useFlow } from "@/app/flow"
import { liveStatusOf } from "@/app/machine"
import { kioskLive, sendStatus } from "@/lib/live"
import { prefersLite } from "@/lib/device"

const HOLD_MS = 1500
const POLL_MS = 3000

type KioskState = "loading" | "ready" | "missing" | "stopped"

export default function KioskPage() {
  const { code = "" } = useParams()
  const [state, setState] = React.useState<KioskState>("loading")
  const seen = React.useRef(0)
  const lite = React.useMemo(prefersLite, [])
  const s = useFlow()
  const st = liveStatusOf(s)
  const key = `${st.status}:${st.facts.join(",")}:${st.recap.join(",")}`

  // the officer's loan, once: then straight to her start button
  React.useEffect(() => {
    let off = false
    void kioskLive(code.toUpperCase()).then(async (l) => {
      if (off) return
      if (!l) return setState("missing")
      if (l.status === "stopped") return setState("stopped")
      seen.current = l.explained
      await flow.startKiosk(l)
      if (!off) setState("ready")
    })
    return () => {
      off = true
    }
  }, [code])

  // where she is, each time it changes: never what she said
  React.useEffect(() => {
    if (state === "ready") void sendStatus(code.toUpperCase(), liveStatusOf(flow.get()))
  }, [state, code, key])

  // the officer's two actions
  React.useEffect(() => {
    if (state !== "ready") return
    const t = window.setInterval(async () => {
      const l = await kioskLive(code.toUpperCase())
      if (!l) return
      if (l.status === "stopped") {
        // she had started: the lender gets an incomplete session, never a completed one
        flow.restart()
        setState("stopped")
        return
      }
      if (l.explained > seen.current) {
        seen.current = l.explained
        if (flow.get().phase === "handback") flow.officerRetry()
      }
    }, POLL_MS)
    return () => window.clearInterval(t)
  }, [state, code])

  if (state !== "ready") {
    const [icon, title, body] =
      state === "loading"
        ? [<Hourglass key="i" className="size-10 text-forest/50" strokeWidth={1.6} />, "Opening…", ""]
        : state === "missing"
          ? [<CircleSlash key="i" className="size-10 text-forest/50" strokeWidth={1.6} />, "This code isn't open", "Ask the officer to start the session again from their console."]
          : [<CircleSlash key="i" className="size-10 text-forest/50" strokeWidth={1.6} />, "The officer ended this session", "Nothing was marked as understood."]
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center gap-3 bg-paper px-8 text-center text-forest">
        {icon}
        <h1 className="text-[20px] font-semibold">{title}</h1>
        {body ? <p className="max-w-[18rem] text-[15px] leading-relaxed text-forest/70">{body}</p> : null}
        <KioskLock />
      </div>
    )
  }

  return (
    <div className="fixed inset-0 bg-paper" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
      <SamjhaApp lite={lite} kiosk />
      <KioskLock />
    </div>
  )
}

/** A small lock in the corner: a long press, then "leave". The back button doesn't leave the kiosk. */
function KioskLock() {
  const nav = useNavigate()
  const [open, setOpen] = React.useState(false)
  const [holding, setHolding] = React.useState(false)
  const timer = React.useRef<number | null>(null)
  React.useEffect(() => {
    if (open) return
    history.pushState(null, "", location.href)
    const stay = () => history.pushState(null, "", location.href)
    window.addEventListener("popstate", stay)
    return () => window.removeEventListener("popstate", stay)
  }, [open])
  const down = () => {
    setHolding(true)
    timer.current = window.setTimeout(() => {
      setHolding(false)
      setOpen(true)
    }, HOLD_MS)
  }
  const up = () => {
    setHolding(false)
    if (timer.current) window.clearTimeout(timer.current)
  }
  return (
    <div className="fixed bottom-1.5 right-1.5 z-50" style={{ marginBottom: "env(safe-area-inset-bottom)" }}>
      {open ? (
        <div className="flex items-center gap-1 rounded-full bg-cream p-1 text-[13px] font-medium shadow-md ring-1 ring-line">
          <button type="button" onClick={() => nav("/")} className="flex items-center gap-1.5 rounded-full px-3 py-1.5 hover:bg-forest/[0.06]">
            <LogOut className="size-3.5" /> Leave kiosk
          </button>
          <button type="button" onClick={() => setOpen(false)} className="rounded-full px-3 py-1.5 text-forest/70 hover:bg-forest/[0.06]">
            Stay
          </button>
        </div>
      ) : (
        <button
          type="button"
          aria-label="Hold to unlock the kiosk"
          onPointerDown={down}
          onPointerUp={up}
          onPointerLeave={up}
          onContextMenu={(e) => e.preventDefault()}
          className="relative grid size-9 select-none place-items-center rounded-full text-forest/30"
        >
          {holding ? <motion.span className="absolute inset-0 rounded-full border-2 border-forest/40" initial={{ scale: 0.6, opacity: 0.2 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: HOLD_MS / 1000 }} /> : null}
          <Lock className="size-4" />
        </button>
      )}
    </div>
  )
}
