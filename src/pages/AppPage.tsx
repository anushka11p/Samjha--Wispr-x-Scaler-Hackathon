import * as React from "react"
import { Link, useSearchParams } from "react-router-dom"
import { BatteryFull, Signal, Wifi } from "lucide-react"
import { SamjhaApp } from "@/components/app/SamjhaApp"
import { OfficerSummary } from "@/components/app/OfficerSummary"
import { Logo } from "@/components/app/parts"
import { prefersLite } from "@/lib/device"
import { flow, useFlow } from "@/app/flow"

function useIsPhone() {
  const q = "(max-width: 640px)"
  const [m, setM] = React.useState(() => matchMedia(q).matches)
  React.useEffect(() => {
    const mq = matchMedia(q)
    const on = () => setM(mq.matches)
    mq.addEventListener("change", on)
    return () => mq.removeEventListener("change", on)
  }, [])
  return m
}

const FRAME_W = 410
const FRAME_H = 868

export function PhoneFrame({ children, maxScale = 1, reserve = 40 }: { children: React.ReactNode; maxScale?: number; reserve?: number }) {
  const [scale, setScale] = React.useState(1)
  React.useEffect(() => {
    const fit = () => setScale(Math.min(maxScale, (window.innerHeight - reserve) / FRAME_H, (window.innerWidth - 24) / FRAME_W))
    fit()
    window.addEventListener("resize", fit)
    return () => window.removeEventListener("resize", fit)
  }, [maxScale, reserve])
  const [time, setTime] = React.useState(() => new Date())
  React.useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 30000)
    return () => clearInterval(t)
  }, [])
  return (
    <div style={{ width: FRAME_W * scale, height: FRAME_H * scale }} className="relative shrink-0">
      <div
        style={{ width: FRAME_W, height: FRAME_H, transform: `scale(${scale})`, transformOrigin: "top left" }}
        className="clay-tone absolute left-0 top-0 rounded-[62px] bg-forest p-[11px]"
      >
        <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[52px] bg-paper">
          <div className="relative z-30 flex h-[46px] shrink-0 items-center justify-between px-8 pt-1 text-[14px] font-semibold text-forest">
            <span className="tabular">{time.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: false })}</span>
            <span className="flex items-center gap-1.5">
              <Signal className="size-4" />
              <Wifi className="size-4" />
              <BatteryFull className="size-5" />
            </span>
          </div>
          <div className="absolute left-1/2 top-[11px] z-40 h-[30px] w-[118px] -translate-x-1/2 rounded-full bg-black" />
          <div className="relative min-h-0 flex-1">{children}</div>
          <div className="pointer-events-none absolute bottom-2 left-1/2 z-40 h-[5px] w-[130px] -translate-x-1/2 rounded-full bg-forest/60" />
        </div>
      </div>
    </div>
  )
}

export default function AppPage() {
  const [params] = useSearchParams()
  const embed = params.get("embed") === "1"
  const lite = React.useMemo(prefersLite, [])
  const phone = useIsPhone()

  if (embed || phone) {
    return (
      <div className="fixed inset-0 bg-paper" style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}>
        <SamjhaApp lite={lite} />
      </div>
    )
  }

  return (
    <div className="min-h-svh bg-paper text-forest">
      <header className="mx-auto flex max-w-[1320px] items-center justify-between px-6 pt-5">
        <Link to="/">
          <Logo />
        </Link>
        <nav className="flex items-center gap-1 text-[14px]">
          <Link to="/" className="rounded-full px-3 py-2 text-forest/75 hover:text-forest">
            Website
          </Link>
          <Link to="/demo" className="rounded-full px-3 py-2 font-medium text-teal hover:text-forest">
            Two-screen demo
          </Link>
          <a href="https://github.com/anushka11p/Samjha--Wispr-x-Scaler-Hackathon" target="_blank" rel="noreferrer" className="clay clay-press rounded-full px-4 py-2 font-medium">
            GitHub
          </a>
        </nav>
      </header>
      <main className="mx-auto flex max-w-[1320px] items-center justify-center gap-12 px-6 pb-6 pt-2">
        <aside className="hidden w-[360px] shrink-0 xl:block">
          <span className="inline-flex items-center gap-2 rounded-full bg-teal/10 px-3 py-1.5 text-[14px] font-semibold text-teal">
            <span className="size-2 rounded-full bg-teal" />
            Live prototype
          </span>
          <h1 className="mt-4 text-[42px] font-semibold leading-[1.06] tracking-[-0.03em]">The borrower's phone, running for real.</h1>
          <ol className="mt-8 space-y-5 text-[16px] leading-[1.55] text-forest/80">
            {[
              "Officer: type her Key Facts Statement, or hold the mic and read it out.",
              "Pick her language and hand the phone over. She's asked before it listens.",
              "Samjha explains the five facts out loud, then listens on its own after each question.",
              "Answer in your own words: “ढाई सौ”, “two fifty”, “दोनशे पन्नास”. Get one wrong to see it re-explain.",
              "All five right: the lender signs the record and her copy is a QR.",
            ].map((t, i) => (
              <li key={i} className="flex gap-3.5">
                <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-forest text-[13px] font-semibold text-cream">{i + 1}</span>
                <span>{t}</span>
              </li>
            ))}
          </ol>
          <p className="mt-8 border-t border-line pt-5 text-[14px] leading-relaxed text-forest/70">
            Best in Chrome; allow the microphone when asked. Samjha's voice and her answers go through Sarvam AI, an Indian speech service, via Samjha's own server, which keeps the key off the phone.
          </p>
        </aside>

        <div className="flex flex-col items-center gap-3">
          <PhoneFrame reserve={96}>
            <SamjhaApp lite={lite} />
          </PhoneFrame>
          <DemoSkip />
        </div>

        <aside className="hidden w-[380px] shrink-0 lg:block">
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-semibold tracking-[-0.01em]">What the lender sees</h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-moss/15 px-2.5 py-1 text-[13px] font-semibold text-forest">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-moss opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-moss" />
              </span>
              Live
            </span>
          </div>
          <div className="card mt-4 rounded-[28px] p-6">
            <OfficerSummary />
          </div>
          <p className="mt-5 text-[14px] leading-relaxed text-forest/70">
            Right or wrong is decided by fixed rules against her Key Facts Statement, never by an AI. A mic that didn't hear her is never counted as her not understanding. Every finished record carries a SHA-256 integrity code and is signed by the lender's server; her copy travels inside the QR.
          </p>
        </aside>
      </main>
    </div>
  )
}

/** For a short live demo: one press moves her story one step on, with the right answer. Graded like any answer. */
function DemoSkip() {
  const s = useFlow()
  const skippable = ["consent", "alone", "keep", "profile", "intro", "explain", "teachIntro", "choose", "confirm", "ask", "pictures", "reexplain"].includes(s.phase)
  if (!skippable) return null
  return (
    <button
      type="button"
      onClick={() => flow.press({ type: "demoSkip" })}
      className="rounded-full border border-forest/20 bg-cream px-5 py-2 text-[15px] font-semibold text-forest shadow-sm hover:bg-forest hover:text-cream"
    >
      Skip ahead ▸ <span className="font-normal opacity-70">demo only</span>
    </button>
  )
}
