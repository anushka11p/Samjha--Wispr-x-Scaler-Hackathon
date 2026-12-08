import * as React from "react"
import { Link, useSearchParams } from "react-router-dom"
import { BatteryFull, Signal, Wifi } from "lucide-react"
import { SamjhaApp } from "@/components/app/SamjhaApp"
import { OfficerSummary } from "@/components/app/OfficerSummary"
import { Logo } from "@/components/app/parts"
import { prefersLite } from "@/lib/device"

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
          <a href="https://github.com/anushka11p/Samjha--Wispr-x-Scaler-Hackathon" target="_blank" rel="noreferrer" className="clay clay-press rounded-full px-4 py-2 font-medium">
            GitHub
          </a>
        </nav>
      </header>
      <main className="mx-auto flex max-w-[1320px] items-center justify-center gap-12 px-6 pb-6 pt-2">
        <aside className="hidden w-[290px] shrink-0 xl:block">
          <div className="mono text-[11px] text-forest/70">Live prototype</div>
          <h1 className="mt-3 text-[34px] font-semibold leading-[1.05] tracking-[-0.025em]">The borrower's phone, running for real.</h1>
          <ol className="mt-7 space-y-4 text-[14px] leading-relaxed text-forest/75">
            {[
              "Officer: type her Key Facts Statement, or hold the mic and read it out.",
              "Pick her language and hand the phone over. She's asked before it listens.",
              "Samjha explains the five facts out loud, then listens on its own after each question.",
              "Answer in your own words: “ढाई सौ”, “two fifty”, “दोनशे पन्नास”. Get one wrong to see it re-explain.",
              "All five right: the record gets an integrity code and her copy is a QR.",
            ].map((t, i) => (
              <li key={i} className="flex gap-3">
                <span className="mono pt-0.5 text-[11px] text-forest/60">0{i + 1}</span>
                <span>{t}</span>
              </li>
            ))}
          </ol>
          <p className="mt-7 border-t border-line pt-4 text-[12px] leading-relaxed text-forest/70">
            Best in Chrome; allow the microphone when asked. Samjha's voice and her answers go through Sarvam AI, an Indian speech service, via Samjha's own server, which keeps the key off the phone. Right or wrong is decided on the phone, by fixed rules.
          </p>
        </aside>

        <PhoneFrame reserve={96}>
          <SamjhaApp lite={lite} />
        </PhoneFrame>

        <aside className="hidden w-[340px] shrink-0 lg:block">
          <div className="mono text-[11px] text-forest/70">What the lender sees · live</div>
          <div className="card mt-3 rounded-[28px] p-5">
            <OfficerSummary />
          </div>
          <p className="mt-4 text-[12px] leading-relaxed text-forest/70">
            Right or wrong is decided by fixed rules against her Key Facts Statement, never by an AI. A mic that didn't hear her is never counted as her not understanding. The record carries a SHA-256 integrity code (in production the lender signs it on its server); her copy travels inside the QR.
          </p>
        </aside>
      </main>
    </div>
  )
}
