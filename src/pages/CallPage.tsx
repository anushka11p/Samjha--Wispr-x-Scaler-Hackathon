/*
  The call simulator (/#/call). DESIGNED, NOT PRODUCTION: no phone call is placed and no telephony
  provider is connected. This page plays both ends of the reminder call two days before her first
  instalment: Samjha speaks through this device's voice, and you answer as her, by speaking, typing
  or the keypad. The call first names only Samjha and asks whether she can talk alone; the lender and
  her instalment come only after her yes. It runs the same pure machine a provider's webhook would (phone/reminder.ts) over
  the same line interface (phone/adapter.ts). Her "yes" on a no-money day really reaches the
  support queue on Samjha's server, so the dashboard shows it.
  What the call explains again comes from what she kept, with her yes, on this phone (kept.ts),
  read with her key; with nothing kept, a labelled demo box stands in for it.
*/
import * as React from "react"
import { Link } from "react-router-dom"
import { Mic, Phone, PhoneOff, SendHorizontal } from "lucide-react"
import { useFlow } from "@/app/flow"
import { Logo } from "@/components/app/parts"
import { runPayCall, runReminder, type CallLine } from "@/phone/adapter"
import type { PayState } from "@/phone/pay-call"
import { CALL_LINES, type CallEvent, type CallLang, type CallState } from "@/phone/reminder"
import { CALLBACK_LINES } from "@/phone/callback"
import { Turns } from "@/phone/turns"
import { CALL_HOURS, callsFor } from "@/phone/schedule"
import { sendSupport } from "@/lib/sync"
import { keyOnPhone, readKept } from "@/lib/kept"
import { againOf, type Needs } from "@/lib/needs"
import { factTitles } from "@/lib/needs-lines"
import { hush, listen, say } from "@/voice/speech"
import { cn } from "@/lib/utils"

const LANGS: Array<[CallLang, string]> = [["hi", "हिंदी"], ["mr", "मराठी"], ["ta", "தமிழ்"], ["kn", "ಕನ್ನಡ"], ["en", "English"]]
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"]
type Line = { who: "samjha" | "her"; text: string }

/** Her first instalment, for the schedule: the officer's due day next month (or the 13th). */
function firstDue(dueDay: number | undefined, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth() + 1, Math.min(dueDay ?? 13, 28))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}
const shortDate = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" })

/** How the call ended, for the line under it. */
function endNote(end: CallState) {
  switch (end.outcome) {
    case "right":
      return "Her answer: right"
    case "wrong":
      return "Her answer: not right, and she was told the amount"
    case "told":
      return "Her answer: not heard, so she was told the amount"
    case "later":
      return `Not alone: Samjha would call ${end.at ? CALLBACK_LINES.en.when[end.at] : "later"} (not scheduled yet); nothing about her loan was said`
    case "silent":
      return "No clear answer before her yes; nothing about her loan was said"
    default:
      return "Her answer: none"
  }
}

export default function CallPage() {
  const s = useFlow()
  const loan = s.loan
  const [lang, setLang] = React.useState<CallLang>("hi")
  const [weak, setWeak] = React.useState(true)
  // what she kept on this phone: null while reading, "none" if nothing is kept or it can't be read
  const [kept, setKept] = React.useState<Needs | "none" | null>(null)
  React.useEffect(() => {
    const k = keyOnPhone()
    if (!k) return setKept("none")
    void readKept(k).then((r) => setKept(r.kind === "ok" ? r.kept.needs : "none"))
  }, [])
  const keptAgain = kept && kept !== "none" ? againOf(kept) : null
  const [phase, setPhase] = React.useState<"idle" | "ringing" | "live" | "ended">("idle")
  const [lines, setLines] = React.useState<Line[]>([])
  const [step, setStep] = React.useState<CallState["step"]>("private")
  // the fast-forward: she asks "paisa de doon?" on the call (pay-call.ts)
  const [mode, setMode] = React.useState<"reminder" | "pay">("reminder")
  const [pay, setPay] = React.useState<PayState | null>(null)
  const [end, setEnd] = React.useState<CallState | null>(null)
  const [sent, setSent] = React.useState(false)
  const [stopped, setStopped] = React.useState(false)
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

  const pickUp = async () => {
    setPhase("live")
    setLines([])
    setSent(false)
    setStopped(false)
    setEnd(null)
    setPay(null)
    turns.reset()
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
    if (mode === "pay") {
      const done = await runPayCall(line, { loan, lang, daysToDue: 2, weak: keptAgain ?? (weak ? ["lateFee"] : []), callId: `pay-${Date.now()}` }, {
        onEffect: (e) => {
          if (e.kind === "support") void sendSupport(e.request).then(() => setSent(true))
        },
        onState: setPay,
      })
      setPay(done)
      setPhase("ended")
      return
    }
    const final = await runReminder(line, { loan, lang, daysToDue: 2, weak: keptAgain ?? (weak ? ["lateFee"] : []), callId: `call-${Date.now()}` }, {
      onEffect: (e) => {
        if (e.kind === "support") void sendSupport(e.request).then(() => setSent(true))
        // designed: her loan would be marked "no reminder calls"; the simulator only shows it
        if (e.kind === "optOut") setStopped(true)
      },
      onState: (st) => setStep(st.step),
    })
    setEnd(final)
    setPhase("ended")
  }

  const press = async (k: string) => {
    if (!(await turns.cutIn())) return
    // a menu (1 or 2) answers at once; an amount (or days) waits for #
    const waits = mode === "pay" ? !!pay && pay.step !== "sure" && pay.step !== "handoff" : step === "ask"
    if (!waits) return answer({ type: "keys", digits: k }, `presses ${k}`)
    if (k === "#") {
      answer({ type: "keys", digits }, `types ${digits || "nothing"} #`)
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

  const calls = callsFor(firstDue(loan.dueDay), loan.months)

  return (
    <div className="min-h-svh bg-paper pb-10 text-forest">
      <header className="mx-auto flex max-w-[980px] items-center justify-between px-5 pt-5">
        <Link to="/">
          <Logo />
        </Link>
        <span className="text-[13px] font-medium text-forest/70">Call simulator</span>
      </header>
      <div className="mx-auto mt-4 max-w-[980px] px-5">
        <p className="rounded-2xl bg-haldi/30 px-4 py-3 text-[14.5px] leading-relaxed">
          <b>Designed, not production.</b> No phone call is placed and no telephony provider is connected. This page plays both ends of the reminder call: Samjha speaks through this device, and you answer as her. The rules are the same code a provider's webhook would run.
        </p>
      </div>

      <div className="mx-auto mt-5 grid max-w-[980px] gap-5 px-5 md:grid-cols-[380px_1fr]">
        {/* ---------- her phone ---------- */}
        <section className="flex h-[640px] flex-col overflow-hidden rounded-[36px] bg-forest text-cream shadow-xl">
          <div className="px-6 pt-6 text-center">
            <div className="text-[13px] text-cream/60">{phase === "idle" ? "Her phone" : phase === "ringing" ? "Incoming call" : phase === "live" ? "On the call" : "Call ended"}</div>
            <div className="mt-1 text-[21px] font-semibold">Samjha</div>
            <div className="text-[13px] text-cream/60">{mode === "pay" ? "fast-forward · two days before her date, she's alone and asks “पैसा दे दूँ?”" : "reminder call · no lender or amount until she's alone"}</div>
          </div>

          <div ref={feed} className="noscroll mt-4 flex-1 space-y-2 overflow-y-auto px-4">
            {lines.map((l, i) => (
              <div key={i} className={cn("max-w-[85%] rounded-2xl px-3 py-2 text-[14.5px] leading-snug", l.who === "samjha" ? "bg-cream/12 text-cream" : "ml-auto bg-moss/80 text-forest")}>
                {l.text}
              </div>
            ))}
            {phase === "ended" && mode === "pay" && pay ? (
              <div className="py-2 text-center text-[13px] text-cream/70">
                {pay.light ? `Sakhi's answer: ${pay.light}` : "No answer: the call ended first"}
                {sent ? " · support asked to call her (with her yes)" : pay.told === false ? " · nothing sent (her no)" : ""}
              </div>
            ) : null}
            {phase === "ended" && mode === "reminder" && end ? (
              <div className="py-2 text-center text-[13px] text-cream/70">
                {endNote(end)}
                {sent ? " · support asked to call her (with her yes)" : ""}
                {stopped ? " · she asked for no more of these calls" : ""}
              </div>
            ) : null}
          </div>

          {phase === "live" ? (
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
                <span className="tabular">{digits ? `typed ${digits}, then #` : ""}</span>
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
              ) : (
                <>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {LANGS.map(([l, name]) => (
                      <button key={l} type="button" onClick={() => setLang(l)} className={cn("rounded-full px-3 py-1.5 text-[13px] font-medium", l === lang ? "bg-cream text-forest" : "bg-cream/10")}>
                        {name}
                      </button>
                    ))}
                  </div>
                  {keptAgain ? (
                    <p className="text-center text-[13.5px] leading-snug text-cream/80">
                      From what she kept on her phone:{" "}
                      {keptAgain.length ? <b>{keptAgain.map((f) => factTitles("en")[f]).join(", ")}</b> : "nothing"} to explain again.{" "}
                      <Link to="/mine" className="underline decoration-cream/40 underline-offset-2">
                        Her page
                      </Link>
                    </p>
                  ) : (
                    <label className="flex items-center justify-center gap-2 text-[13.5px] text-cream/80">
                      <input type="checkbox" checked={weak} onChange={(e) => setWeak(e.target.checked)} /> Demo stand-in, nothing kept here: she missed the late fee
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMode("reminder")
                      setPhase("ringing")
                    }}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-cream text-[15px] font-semibold text-forest"
                  >
                    <Phone className="size-4" /> {phase === "ended" ? "Call her again" : "Ring her phone"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("pay")
                      setPhase("ringing")
                    }}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-cream/12 text-[14.5px] font-semibold text-cream"
                  >
                    Fast-forward: she asks “पैसा दे दूँ?”
                  </button>
                </>
              )}
            </div>
          )}
        </section>

        {/* ---------- what Samjha would do, and when ---------- */}
        <section className="space-y-4">
          {mode === "pay" && sent ? (
            <div className="card rounded-3xl border-2 border-teal/40 p-5">
              <div className="text-[12.5px] font-semibold uppercase tracking-wide text-teal">On the officer's screen · support, not collections</div>
              <h2 className="mt-1 text-[18px] font-semibold">{loan.borrower.name.split(" ")[0]} asked to talk before her date</h2>
              <p className="mt-1 text-[14.5px] leading-relaxed">
                Loan {loan.id} · {LANGS.find(([l]) => l === lang)?.[1]} · short before the due date (asked Sakhi on the call). Call her to help.
              </p>
              <p className="mt-2 text-[13.5px] text-forest/70">Sent only after her yes. Nothing she said about her money was sent: just her loan, her language and the reason. It is in the support queue on Samjha's server now.</p>
              <Link to="/lender" className="mt-3 inline-block text-[14px] font-semibold underline decoration-forest/30 underline-offset-2">
                Open the lender dashboard's support queue
              </Link>
            </div>
          ) : null}
          <div className="card rounded-3xl p-5">
            <h2 className="text-[18px] font-semibold">When Samjha would call {loan.borrower.name.split(" ")[0]}</h2>
            <p className="mt-1 text-[14px] text-forest/70">From her loan: {loan.months} instalments, due on the {loan.dueDay ?? 13}th. Calls only from {CALL_HOURS.from} am to {CALL_HOURS.to - 12} pm.</p>
            <ul className="mt-3 divide-y divide-line text-[14.5px]">
              {calls.slice(0, 4).map((c) => (
                <li key={c.n} className="flex items-baseline justify-between gap-3 py-2">
                  <span>
                    <b className="tabular">{shortDate(c.on)}</b> {c.kind === "check" ? "One question: how much is the instalment? (this call)" : "Reminder, three days before"}
                  </span>
                  <span className="shrink-0 text-[13px] text-forest/60">due {shortDate(c.due)}</span>
                </li>
              ))}
              {calls.length > 4 ? <li className="py-2 text-[13.5px] text-forest/60">and {calls.length - 4} more, three days before each instalment</li> : null}
            </ul>
          </div>
          <div className="card rounded-3xl p-5 text-[14.5px] leading-relaxed">
            <h2 className="text-[18px] font-semibold">Rules, not a model</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              <li>First it names only Samjha and asks whether she can talk alone. The lender and her instalment come only after her yes. If she can't talk, she picks a safer time and nothing about her loan is said; nothing schedules that call yet. It protects what the call says, not the number it comes from: a reminder would come from the lender's 1600xx number.</li>
              <li>Right or wrong, she hears her instalment; the late fee is said again if she kept it to explain again (her yes, read from her own phone with her key, never from the lender).</li>
              <li>"{CALL_LINES[lang].ready.split("?")[0]}?" A no, or "paisa nahi hai", asks whether to tell the officer. Only her yes sends the loan, her language and the reason to the support queue, never collections.</li>
              <li>"पैसा दे दूँ?" on the call: Sakhi asks her numbers one at a time (cash, what must be spent, money coming and how sure), by voice or keypad, and answers with the same rule as the app. Red asks whether to tell the officer; only her yes sends a support request, with none of her numbers in it. The fast-forward button starts the call there.</li>
              <li>"फ़ोन मत करना", or 9 on a menu, stops these calls. The call says it isn't recorded.</li>
              <li>Two late payments also go to support (the lender's own repayment data).</li>
              <li>Her low months and her other instalments' days stay on her phone: the heads-up before a lean month and the warning when three instalments fall in one week would run there, never on the lender's server. Designed and tested, not yet on her phone.</li>
            </ul>
          </div>
        </section>
      </div>
    </div>
  )
}
