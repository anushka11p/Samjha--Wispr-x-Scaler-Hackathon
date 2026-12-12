/*
  The callback simulator (/#/callback). DESIGNED, NOT PRODUCTION: no phone call is placed and no
  telephony provider is connected. This page plays both ends of the call Samjha would place after
  her missed call (phone/callback.ts): it names only Samjha, asks whether she can talk alone, offers
  a safer time if not, asks her yes, then takes the six digits her officer made on the console.
  Those digits really go to Samjha's server, which opens the officer's session once, for this call
  only (server/phone-line.mjs). The check then goes on with the same machine as the browser: on a
  real call by voice; here, on her screen, which asks its own first questions again.
*/
import * as React from "react"
import { Link, useNavigate } from "react-router-dom"
import { Mic, Phone, PhoneMissed, PhoneOff, SendHorizontal } from "lucide-react"
import { Logo } from "@/components/app/parts"
import { runCallback, type CallLine } from "@/phone/adapter"
import { CALLBACK_LINES, type CallbackState } from "@/phone/callback"
import type { CallEvent, CallLang } from "@/phone/reminder"
import { kioskKeyName, redeemDigits } from "@/lib/live"
import { hush, listen, say } from "@/voice/speech"
import { Turns } from "@/phone/turns"
import { cn } from "@/lib/utils"

const LANGS: Array<[CallLang, string]> = [["hi", "हिंदी"], ["mr", "मराठी"], ["ta", "தமிழ்"], ["kn", "ಕನ್ನಡ"], ["en", "English"]]
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"]
type Line = { who: "samjha" | "her"; text: string }
const OUTCOME: Record<NonNullable<CallbackState["outcome"]>, string> = {
  linked: "her session opened, for this call only",
  later: "she picked a safer time; nothing about her loan was said",
  declined: "she said no to talking about her loan",
  noCode: "the six digits didn't open her session",
  stopped: "she asked for no calls",
  silent: "no answer; nothing set",
  hungUp: "she hung up; nothing set",
}

export default function CallbackPage() {
  const nav = useNavigate()
  const [lang, setLang] = React.useState<CallLang>("hi")
  const [phase, setPhase] = React.useState<"idle" | "missed" | "ringing" | "live" | "ended">("idle")
  const [lines, setLines] = React.useState<Line[]>([])
  const [step, setStep] = React.useState<CallbackState["step"]>("private")
  const [end, setEnd] = React.useState<CallbackState | null>(null)
  const [linked, setLinked] = React.useState<{ code: string; key: string } | null>(null)
  const [typed, setTyped] = React.useState("")
  const [digits, setDigits] = React.useState("")
  const [hearing, setHearing] = React.useState(false)
  // her turn: a tap while Samjha talks stops the voice and skips to her turn, as on a real phone
  const [turns] = React.useState(() => new Turns<CallEvent>(hush))
  const feed = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    feed.current?.scrollTo({ top: feed.current.scrollHeight, behavior: "smooth" })
  }, [lines])
  React.useEffect(() => () => hush(), [])

  const answer = async (e: CallEvent, shown: string) => {
    if (!(await turns.cutIn())) return
    setLines((x) => [...x, { who: "her", text: shown }])
    turns.answer(e)
  }

  // her missed call: it rings once and she cuts it; Samjha calls back a moment later
  const missedCall = () => {
    setPhase("missed")
    window.setTimeout(() => setPhase("ringing"), 1800)
  }

  const pickUp = async () => {
    setPhase("live")
    setLines([])
    setEnd(null)
    setLinked(null)
    setDigits("")
    turns.reset()
    const callId = `sim-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    const line: CallLine = {
      say: async (text, l) => {
        setLines((x) => [...x, { who: "samjha", text }])
        await turns.say(() => say(text, l))
      },
      listen: () => turns.listen(),
      hangup: () => {
        hush()
        setPhase("ended")
      },
    }
    const final = await runCallback(line, { lang, callId }, {
      redeem: (d) => redeemDigits(callId, d),
      onEffect: (e) => {
        if (e.kind === "begin") setLinked({ code: e.code, key: e.key })
      },
      onState: (st) => setStep(st.step),
    })
    setEnd(final)
    if (final.step !== "linked") setPhase("ended")
  }

  const press = async (k: string) => {
    if (!(await turns.cutIn())) return
    // a menu answers at once; the six digits wait for #, and aren't shown in the call
    if (step !== "code") return answer({ type: "keys", digits: k }, `presses ${k}`)
    if (k === "#") {
      answer({ type: "keys", digits: digits + "#" }, `presses ${"•".repeat(digits.length) || "nothing"}, then #`)
      setDigits("")
    } else setDigits((d) => (d + k).slice(0, 8))
  }

  const speak = async () => {
    if (hearing || !(await turns.cutIn())) return
    setHearing(true)
    const h = await listen(lang)
    setHearing(false)
    answer(h.alts.length ? { type: "heard", alts: h.alts } : { type: "silence" }, h.alts[0] ?? "(says nothing)")
  }

  // on a real call the check would go on by voice; here her screen takes it over, with the call's key
  const continueOnScreen = () => {
    if (!linked) return
    try {
      sessionStorage.setItem(kioskKeyName(linked.code), linked.key)
    } catch {
      // private mode: her screen can't take the call's key
    }
    hush()
    nav(`/b/${linked.code}`)
  }

  return (
    <div className="min-h-svh bg-paper pb-10 text-forest">
      <header className="mx-auto flex max-w-[980px] items-center justify-between px-5 pt-5">
        <Link to="/">
          <Logo />
        </Link>
        <span className="text-[13px] font-medium text-forest/70">Callback simulator</span>
      </header>
      <div className="mx-auto mt-4 max-w-[980px] px-5">
        <p className="rounded-2xl bg-haldi/30 px-4 py-3 text-[14.5px] leading-relaxed">
          <b>Designed, not production.</b> No phone call is placed. Not built yet: a telephony provider, checks against the phone rules a lender must follow, and real call delivery. This page plays both ends of the call back after her missed call; the six digits really go to Samjha's server.
        </p>
      </div>

      <div className="mx-auto mt-5 grid max-w-[980px] gap-5 px-5 md:grid-cols-[380px_1fr]">
        {/* ---------- her phone ---------- */}
        <section className="flex h-[640px] flex-col overflow-hidden rounded-[36px] bg-forest text-cream shadow-xl">
          <div className="px-6 pt-6 text-center">
            <div className="text-[13px] text-cream/60">
              {phase === "idle" ? "Her phone" : phase === "missed" ? "Missed call sent" : phase === "ringing" ? "Incoming call" : phase === "live" ? (linked ? "Her session is open" : "On the call") : "Call ended"}
            </div>
            <div className="mt-1 text-[21px] font-semibold">Samjha</div>
            <div className="text-[13px] text-cream/60">calling back · names no lender, no loan</div>
          </div>

          <div ref={feed} className="noscroll mt-4 flex-1 space-y-2 overflow-y-auto px-4">
            {lines.map((l, i) => (
              <div key={i} className={cn("max-w-[85%] rounded-2xl px-3 py-2 text-[14.5px] leading-snug", l.who === "samjha" ? "bg-cream/12 text-cream" : "ml-auto bg-moss/80 text-forest")}>
                {l.text}
              </div>
            ))}
            {end?.outcome ? <div className="py-2 text-center text-[13px] text-cream/70">{OUTCOME[end.outcome]}</div> : null}
          </div>

          {linked ? (
            <div className="space-y-2 px-5 pb-6 pt-3 text-center">
              <p className="text-[13.5px] leading-snug text-cream/80">On a real call the check would go on by voice, with the same machine. Here her screen takes it over; it asks its own first questions again.</p>
              <button type="button" onClick={continueOnScreen} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-cream text-[15px] font-semibold text-forest">
                Continue the check on her screen
              </button>
            </div>
          ) : phase === "live" ? (
            <div className="space-y-3 px-4 pb-5 pt-3">
              <form
                className="flex items-center gap-2 rounded-full bg-cream/10 py-1 pl-4 pr-1"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (typed.trim()) answer({ type: "heard", alts: [typed.trim()] }, typed.trim())
                  setTyped("")
                }}
              >
                <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="What she says" className="min-w-0 flex-1 bg-transparent text-[15px] text-cream outline-none placeholder:text-cream/45" />
                <button type="button" onClick={() => void speak()} aria-label="Speak as her" className={cn("grid size-9 place-items-center rounded-full", hearing ? "bg-rose text-cream" : "bg-cream/15 text-cream")}>
                  <Mic className="size-4" />
                </button>
                <button type="submit" aria-label="Send" className="grid size-9 place-items-center rounded-full bg-cream text-forest">
                  <SendHorizontal className="size-4" />
                </button>
              </form>
              <div className="grid grid-cols-3 gap-2">
                {KEYS.map((k) => (
                  <button key={k} type="button" onClick={() => press(k)} className="h-10 rounded-full bg-cream/10 text-[17px] font-semibold hover:bg-cream/20">
                    {k}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between text-[13px] text-cream/60">
                <span className="tabular">{step === "code" && digits ? `${digits.length} typed, then #` : ""}</span>
                <button type="button" onClick={() => answer({ type: "silence" }, "(says nothing)")} className="rounded-full px-3 py-1 hover:bg-cream/10">
                  Say nothing
                </button>
              </div>
              <button type="button" onClick={() => answer({ type: "hangup" }, "(hangs up)")} className="mx-auto grid size-14 place-items-center rounded-full bg-[#c4553f] text-cream" aria-label="Hang up">
                <PhoneOff className="size-6" />
              </button>
            </div>
          ) : (
            <div className="space-y-3 px-5 pb-6">
              {phase === "ringing" ? (
                <button type="button" onClick={() => void pickUp()} className="mx-auto grid size-16 animate-pulse place-items-center rounded-full bg-[#4f8a3c] text-cream" aria-label="Answer the call">
                  <Phone className="size-7" />
                </button>
              ) : phase === "missed" ? (
                <p className="text-center text-[14px] text-cream/75">Her missed call reached Samjha. A call back comes in a moment…</p>
              ) : (
                <>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {LANGS.map(([l, name]) => (
                      <button key={l} type="button" onClick={() => setLang(l)} className={cn("rounded-full px-3 py-1.5 text-[13px] font-medium", l === lang ? "bg-cream text-forest" : "bg-cream/10")}>
                        {name}
                      </button>
                    ))}
                  </div>
                  <button type="button" onClick={missedCall} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-cream text-[15px] font-semibold text-forest">
                    <PhoneMissed className="size-4" /> {phase === "ended" ? "Give a missed call again" : "Give Samjha a missed call"}
                  </button>
                </>
              )}
            </div>
          )}
        </section>

        {/* ---------- how it works ---------- */}
        <section className="space-y-4">
          <div className="card rounded-3xl p-5 text-[14.5px] leading-relaxed">
            <h2 className="text-[18px] font-semibold">To try it</h2>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5">
              <li>
                On the{" "}
                <Link to="/officer" className="font-medium underline decoration-forest/30 underline-offset-2">
                  officer's console
                </Link>
                , start her check, then press <b>Make six digits</b> before any screen opens the code.
              </li>
              <li>Here, give Samjha a missed call, pick up, and answer as her: by voice, typing, or the keypad.</li>
              <li>Press the six digits, then #. Her session opens for this call only.</li>
            </ol>
          </div>
          <div className="card rounded-3xl p-5 text-[14.5px] leading-relaxed">
            <h2 className="text-[18px] font-semibold">Privacy first</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>A missed call asks for a call back, nothing more. It isn't her yes to talk about her loan, or to be recorded.</li>
              <li>The call names only Samjha. Until the six digits link it to her session, it holds no lender, loan or amount to say.</li>
              <li>"{CALLBACK_LINES.en.private.split("?")[0]}?" If not, she picks a safer time or goes to her branch, and nothing about a loan is said.</li>
              <li>Alone, she is asked to go on, and told she is listened to only to understand her answers, and nothing is recorded.</li>
              <li>The six digits are typed, never said aloud. They work once, for ten minutes, on one call, and link the call to her officer's session: they don't prove who she is. Three wrong tries end a call; twenty from one place in ten minutes stop it trying.</li>
              <li>"Don't call me", said at any point, or 9 on a menu, stops the calls.</li>
            </ul>
          </div>
          <div className="card rounded-3xl p-5 text-[14.5px] leading-relaxed">
            <h2 className="text-[18px] font-semibold">Not built yet</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>A telephony provider to receive her missed call and place the call back. The rules above run as they would behind its webhook.</li>
              <li>Checks against the phone rules a lender must follow (the lender's 1600xx number, the auto-dialler declaration, a record of her yes to calls), confirmed by its compliance team.</li>
              <li>Real call delivery, and the check itself over the phone: after the digits, this demo goes on on her screen.</li>
              <li>A safer time is offered but no call back is scheduled; the Marathi, Tamil and Kannada lines need a native speaker's review.</li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  )
}
