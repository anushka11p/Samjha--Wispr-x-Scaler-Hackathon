/*
  The officer's console (/#/officer). The KFS is entered as on /app (typed, or read aloud), then
  "Start on her screen" makes a six-character code for her kiosk (/#/b/CODE).

  From then on the console shows where she is, never her answers: waiting, in progress, which
  facts need the officer, or understood. It can say "I've explained these in person" (her kiosk
  asks just those again), or stop the check with a reason typed in, which the lender's dashboard
  shows as a flag. It can't skip a question or mark anything understood: only her answers can.
*/
import * as React from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import QRCode from "qrcode"
import { ArrowRight, Check, CircleSlash, Copy, Hourglass, MessageCircleQuestion, Phone, Users } from "lucide-react"
import { flow, useFlow } from "@/app/flow"
import { ConsoleStart, OfficerSetup } from "@/components/app/OfficerSetup"
import { Logo } from "@/components/app/parts"
import { PACKS } from "@/lib/i18n"
import { firstNameOf, type FactId } from "@/lib/kfs"
import type { CoverFact } from "@/lib/coverage"
import { createLive, kioskUrl, officerLive, overrideLive, phoneDigits, poll, sayExplained, type LiveStatus, type OfficerLive, type OfficerSession } from "@/lib/live"
import { cn } from "@/lib/utils"

const POLL_MS = 2000
const FACT_NAME: Record<FactId, string> = { inHand: "Money in hand", monthly: "Monthly instalment", total: "Total to pay back", lateFee: "Late fee", earlyPayoff: "Early payoff charge" }
/** The facts her situations can ask (coverage.ts), as the officer goes over them. */
const COVER_NAME: Record<CoverFact, string> = {
  instalment: "The instalment and its due date",
  lateFee: "The late fee",
  grace: "The grace days",
  contact: "Telling you before the due date if paying is hard",
  total: "The total to pay back",
  earlyPayoff: "The charge for paying it all off early",
}
const STEPS: Array<[Exclude<LiveStatus, "stopped">, string]> = [
  ["waiting", "Waiting for her"],
  ["inProgress", "In progress"],
  ["needsYou", "Needs you"],
  ["passed", "Understood"],
]

export default function OfficerPage() {
  const s = useFlow()
  // the code to give her, and this console's own key for its actions (server/live.mjs)
  const [session, setSession] = React.useState<OfficerSession | null>(null)
  const code = session?.code ?? null
  // the code closed before her check was done: no screen opened it in time, or the server forgot it
  const [gone, setGone] = React.useState(false)
  const [live, setLive] = React.useState<OfficerLive | null>(null)
  const [error, setError] = React.useState("")
  // from the app's last screen, "she'll do it by phone": start this loan at once and make her six digits
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [byPhone, setByPhone] = React.useState(false)
  const asked = React.useRef(false)

  // this device is the officer's: never a borrower's session in the middle
  React.useEffect(() => {
    if (flow.get().phase !== "officer") flow.restart()
  }, [])

  const start = React.useCallback(async () => {
    const st = flow.get()
    setError("")
    const c = await createLive({ loan: st.loan, lang: st.lang, settings: { handsFree: st.handsFree, fastVoice: st.fastVoice, voiceEngine: st.voiceEngine, speaker: st.speaker, recordAudio: st.recordAudio } })
    if (!c) return setError("Couldn't reach Samjha's server, so there's no code for her screen. The public website has no server; on it, hand her this phone instead.")
    setLive(null)
    setGone(false)
    setSession(c)
  }, [])

  React.useEffect(() => {
    if (asked.current || params.get("by") !== "phone") return
    asked.current = true
    // once: a reload, or the next borrower, starts from the form as usual
    navigate("/officer", { replace: true })
    if (flow.get().phase !== "officer") return
    setByPhone(true)
    void start()
  }, [params, navigate, start])

  React.useEffect(() => {
    if (!session) return
    let off = false
    // until her check is done or the code has closed: then there's nothing more to hear
    const stop = poll(POLL_MS, async () => {
      const r = await officerLive(session.code, session.officerKey)
      if (off) return false
      if (r.kind === "gone") {
        setGone(true)
        return false
      }
      if (r.kind === "offline") return true
      setLive(r.live)
      return r.live.status !== "passed" && r.live.status !== "stopped"
    })
    return () => {
      off = true
      stop()
    }
  }, [session])

  return (
    <div className="min-h-svh bg-paper text-forest">
      <header className="mx-auto flex max-w-[460px] items-center justify-between px-4 pt-4">
        <Link to="/">
          <Logo />
        </Link>
        <span className="flex items-center gap-3 text-[13px] font-medium text-forest/70">
          Officer console
          <Link to="/lender" className="underline decoration-line underline-offset-4 hover:text-forest">
            Dashboard
          </Link>
        </span>
      </header>
      <main className="mx-auto mt-3 h-[calc(100svh-72px)] max-w-[460px] overflow-hidden sm:rounded-[28px] sm:ring-1 sm:ring-line">
        {code ? (
          <LiveConsole code={code} officerKey={session!.officerKey} gone={gone} live={live} name={firstNameOf(s.loan.borrower.name)} lang={PACKS[s.lang].native} loanId={s.loan.id} onLive={setLive} byPhone={byPhone} onNext={() => {
              setByPhone(false)
              setSession(null)
            }} />
        ) : (
          <div className="relative flex h-full w-full flex-col bg-paper">
            {error ? (
              <div className="mx-4 mt-3 rounded-2xl bg-haldi/30 px-4 py-2.5 text-[14px]">
                {error}
                {/* no server, no second screen: the same check still runs on this phone (/app) */}
                <button
                  type="button"
                  onClick={() => {
                    void flow.beginSession()
                    navigate("/app")
                  }}
                  className="mt-2 flex items-center gap-1.5 font-semibold underline decoration-forest/40 underline-offset-4"
                >
                  Hand her this phone instead <ArrowRight className="size-4" />
                </button>
              </div>
            ) : null}
            <div className="min-h-0 flex-1">
              <ConsoleStart.Provider value={() => void start()}>
                <OfficerSetup />
              </ConsoleStart.Provider>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

function LiveConsole(p: { code: string; officerKey: string; gone: boolean; live: OfficerLive | null; name: string; lang: string; loanId: string; byPhone?: boolean; onLive: (l: OfficerLive) => void; onNext: () => void }) {
  const { code, live } = p
  const status = live?.status ?? "waiting"
  const [qr, setQr] = React.useState("")
  const [copied, setCopied] = React.useState(false)
  const [stopping, setStopping] = React.useState(false)
  const [reason, setReason] = React.useState("")
  const [explainedAt, setExplainedAt] = React.useState<number | null>(null)
  // six digits for her call back after a missed call, instead of her screen here (phone-line.mjs)
  const [digits, setDigits] = React.useState<{ digits: string; expires: number } | "failed" | null>(null)
  const url = kioskUrl(code)
  React.useEffect(() => {
    void QRCode.toDataURL(url, { margin: 1, width: 240, color: { dark: "#1f3a2e", light: "#fbf7ee" } }).then(setQr)
  }, [url])
  const done = status === "passed" || status === "stopped" || p.gone
  const at = STEPS.findIndex(([k]) => k === status)

  const explained = async () => {
    const l = await sayExplained(code, p.officerKey)
    if (l) {
      p.onLive(l)
      setExplainedAt(Date.now())
    }
  }
  const makeDigits = async () => setDigits((await phoneDigits(code, p.officerKey)) ?? "failed")
  // she's doing it by phone: the digits are made straight away, before any screen can open the code
  const made = React.useRef(false)
  React.useEffect(() => {
    if (!p.byPhone || made.current) return
    made.current = true
    void makeDigits()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.byPhone])
  const stop = async () => {
    const l = await overrideLive(code, reason, p.officerKey)
    if (l) {
      p.onLive(l)
      setStopping(false)
    }
  }

  return (
    <div className="noscroll h-full overflow-y-auto px-5 pb-8 pt-5">
      <div className="text-[13px] font-medium text-forest/65">
        {p.name} · {p.loanId} · {p.lang}
      </div>

      {/* the code, for her screen; gone once her call holds it (a screen would be refused) */}
      {!done && !live?.byPhone ? (
        <section className="card mt-3 flex items-center gap-4 rounded-3xl p-4">
          {qr ? <img src={qr} alt="QR code that opens her screen" className="size-[112px] shrink-0 rounded-xl" /> : <div className="size-[112px] shrink-0" />}
          <div className="min-w-0">
            <div className="text-[13px] text-forest/65">Open on her screen</div>
            <div className="mono mt-0.5 text-[30px] font-semibold tracking-[0.12em]">{code}</div>
            <button
              type="button"
              onClick={() => void navigator.clipboard?.writeText(url).then(() => setCopied(true))}
              className="mt-1 flex items-center gap-1.5 text-[13px] font-medium text-forest/70 hover:text-forest"
            >
              <Copy className="size-3.5" /> {copied ? "Link copied" : "Copy the link"}
            </button>
          </div>
        </section>
      ) : null}

      {/* or by phone, from home: six digits for her call back */}
      {!done && status === "waiting" && !live?.opened ? (
        <section className="card mt-3 rounded-3xl p-4">
          <div className="flex items-center gap-2 text-[14px] font-semibold">
            <Phone className="size-4 text-teal" /> Or by phone, from home
          </div>
          {digits && digits !== "failed" ? (
            <>
              <div className="mono mt-1 text-[30px] font-semibold tracking-[0.18em]">{digits.digits}</div>
              <p className="mt-1 text-[13px] leading-snug text-forest/70">
                She gives Samjha a missed call and presses these on the call back. They work once, until {new Date(digits.expires).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}, on one call. They link the call to this session; they don't prove who she is.{" "}
                <Link to="/callback" className="font-medium underline decoration-forest/30 underline-offset-2">
                  Try it in the callback simulator
                </Link>
                .
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 text-[13px] leading-snug text-forest/70">Six digits she presses on Samjha's call back after her missed call. Simulated: no call is placed.</p>
              <button type="button" onClick={() => void makeDigits()} className="clay clay-press mt-2 rounded-full px-4 py-2 text-[14px] font-semibold">
                Make six digits
              </button>
              {digits === "failed" ? <p className="mt-1.5 text-[13px] text-haldi-ink">Couldn't make them: her screen may have opened the code, or the server can't be reached.</p> : null}
            </>
          )}
        </section>
      ) : null}

      {/* where she is: status only */}
      {status !== "stopped" && !p.gone ? (
        <ol className="mt-5 grid grid-cols-4 gap-1.5" aria-label="Where she is">
          {STEPS.map(([k, label], i) => (
            <li key={k} className={cn("rounded-2xl px-2 py-2.5 text-center text-[12.5px] font-semibold leading-tight", i === at ? (k === "needsYou" ? "bg-haldi/45" : k === "passed" ? "bg-moss/45" : "bg-forest text-cream") : i < at ? "bg-forest/[0.08] text-forest/70" : "bg-forest/[0.04] text-forest/45")}>
              {label}
            </li>
          ))}
        </ol>
      ) : null}

      <section className="mt-4">
        {p.gone ? (
          <Note
            icon={<CircleSlash className="size-5" />}
            title="This code has closed"
            body="No screen opened it within fifteen minutes, her screen sent no news for two hours, or Samjha's server restarted. Start again for a new code."
          />
        ) : null}
        {p.gone ? null : status === "waiting" && !live?.opened ? (
          <Note
            icon={<Hourglass className="size-5" />}
            title="Open the code on her screen"
            body="It opens on one screen only, and closes in fifteen minutes if no screen opens it. If another screen got it first, start again for a new code."
          />
        ) : null}
        {!p.gone && status === "waiting" && live?.opened && !live.byPhone ? (
          <Note icon={<Hourglass className="size-5" />} title={`Waiting for ${p.name} to press start`} body="Give her the screen and step out of earshot. Answers whispered to her don't show her understanding." />
        ) : null}
        {!p.gone && status === "waiting" && live?.opened && live.byPhone ? (
          <Note icon={<Phone className="size-5" />} title={`${p.name}'s call opened the code`} body="She's on her own phone, away from the branch. You'll see here where she is, never what she says." />
        ) : null}
        {status === "inProgress" ? (
          <Note
            icon={<Users className="size-5" />}
            title={explainedAt ? "She's being asked just those facts again" : "She's going through her loan"}
            body="You'll see here if a fact needs you. Her answers stay on her screen: you see where she is, not what she said."
          />
        ) : null}
        {status === "needsYou" && live ? (
          <div className="card rounded-3xl p-4">
            <div className="flex items-center gap-2 text-[16px] font-semibold">
              <MessageCircleQuestion className="size-5 text-haldi-ink" /> {live.facts.length === 1 ? "One fact needs you" : `${live.facts.length} facts need you`}
            </div>
            <ul className="mt-2 space-y-1.5">
              {live.facts.map((f) => (
                <li key={f} className="rounded-xl bg-haldi/20 px-3 py-2 text-[15px] font-medium">
                  {FACT_NAME[f]}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[13.5px] leading-relaxed text-forest/75">Go to her and explain these in person, in her language. Then she'll be asked only these again. Nothing is marked understood until she gets them right.</p>
            <button type="button" onClick={() => void explained()} className="clay-tone clay-press mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-forest text-[15px] font-semibold text-cream">
              I've explained these in person <ArrowRight className="size-4" />
            </button>
          </div>
        ) : null}
        {status === "passed" ? (
          <Note icon={<Check className="size-5" />} title={`${p.name} understood what she was asked`} body="Her record is sealed on her screen and signed by the lender's server. She keeps her own copy." />
        ) : null}
        {status === "passed" && live?.recap?.length ? (
          <div className="card mt-3 rounded-3xl p-4" data-testid="officer-recap">
            <div className="text-[15px] font-semibold">Before she signs, go over these in person</div>
            <ul className="mt-2 space-y-1.5">
              {live.recap.map((f) => (
                <li key={f} className="rounded-xl bg-forest/[0.06] px-3 py-2 text-[15px] font-medium">
                  {COVER_NAME[f]}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[13.5px] leading-relaxed text-forest/75">Her situations didn't ask these, so they aren't failed: about twenty seconds, in her language.</p>
          </div>
        ) : null}
        {status === "stopped" ? (
          <Note icon={<CircleSlash className="size-5" />} title="You stopped the check" body={`"${live?.reason ?? ""}". Nothing was marked understood, and the dashboard shows this as a flag.`} />
        ) : null}
      </section>

      {/* an override: a typed reason, flagged on the dashboard. It can't mark anything understood */}
      {!done ? (
        stopping ? (
          <div className="mt-5 rounded-3xl p-4 ring-1 ring-line">
            <label htmlFor="why" className="text-[14px] font-semibold">
              Why stop the check?
            </label>
            <p className="mt-0.5 text-[13px] text-forest/65">The lender's dashboard shows this, with your name. Nothing is marked understood.</p>
            <textarea id="why" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className="clay-well mt-2 w-full resize-none rounded-2xl px-3.5 py-2.5 text-[15px] outline-none" placeholder="In your own words" />
            <div className="mt-2 flex gap-2">
              <button type="button" disabled={reason.trim().length < 10} onClick={() => void stop()} className="flex-1 rounded-full bg-forest py-2.5 text-[14px] font-semibold text-cream disabled:opacity-40">
                Stop and flag
              </button>
              <button type="button" onClick={() => setStopping(false)} className="rounded-full px-4 py-2.5 text-[14px] font-medium ring-1 ring-line">
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setStopping(true)} className="mt-6 w-full text-center text-[13px] text-forest/65 underline decoration-line underline-offset-4">
            Stop the check (needs a reason)
          </button>
        )
      ) : (
        <button type="button" onClick={p.onNext} className="clay-tone clay-press mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-forest text-[15px] font-semibold text-cream">
          {p.gone ? "Start again" : "Next borrower"} <ArrowRight className="size-4" />
        </button>
      )}
    </div>
  )
}

function Note({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="card rounded-3xl p-4">
      <div className="flex items-center gap-2 text-[16px] font-semibold">
        {icon} {title}
      </div>
      <p className="mt-1.5 text-[13.5px] leading-relaxed text-forest/75">{body}</p>
    </div>
  )
}
