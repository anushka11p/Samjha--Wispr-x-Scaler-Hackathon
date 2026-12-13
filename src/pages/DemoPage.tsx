/*
  The two-screen demo (/#/demo). DESIGNED, NOT PRODUCTION: no phone call is placed. Left, the
  officer's app: her loan, her life as chips the officer taps, "Call her", and where the call is
  (never what she said). Right, her phone: a call, audio only, with no text and no buttons on it;
  judges' captions can be turned on beside it. The presenter answers as her under the phone, by
  voice, typing or the keypad.

  Day 1 runs the real session (machine.ts, through the app's own store) with the app's own check:
  her yes, all five facts explained (her life from the officer shapes the words), then all five
  asked back in her words; sealed, or back to the officer with what to explain. Day 20 runs "पैसा दे दूँ?" (phone/pay-call.ts): a red day with her yes lands in the
  officer's support inbox, never collections. Production would run the same machines behind a
  telephony webhook (phone/adapter.ts).
*/
import * as React from "react"
import { Link } from "react-router-dom"
import { Mic, Phone, PhoneOff, SendHorizontal } from "lucide-react"
import { flow, useFlow } from "@/app/flow"
import { autoStep, keyEvent, stageOf, type DemoStage } from "@/app/call-demo"
import { Logo } from "@/components/app/parts"
import { DEMO_LOAN, terms } from "@/lib/kfs"
import type { Archetype, Profile, Rhythm } from "@/lib/profile"
import { sendSupport } from "@/lib/sync"
import { runPayCall, type CallLine } from "@/phone/adapter"
import type { PayState } from "@/phone/pay-call"
import type { CallEvent, CallLang } from "@/phone/reminder"
import { hush, listen, say, useVoice, voiceStore } from "@/voice/speech"
import { cn, rupees } from "@/lib/utils"

const LANGS: Array<[CallLang, string]> = [["hi", "हिंदी"], ["mr", "मराठी"], ["ta", "தமிழ்"], ["kn", "ಕನ್ನಡ"], ["en", "English"]]
const WORK: Array<[Archetype, string]> = [["dairy", "Dairy"], ["vendor", "Vendor"], ["tailoring", "Tailoring"], ["dailyWage", "Daily wages"], ["farming", "Farming"], ["kirana", "Shop"]]
const RHYTHM: Array<[Rhythm, string]> = [["daily", "Daily"], ["weekly", "Weekly"], ["monthly", "Monthly"], ["seasonal", "At harvest"]]
const GOOD = [8000, 15000, 20000, 30000]
const BAD = [3000, 5000, 8000, 10000]
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"]
const STEPS: Array<[DemoStage, string]> = [
  ["calling", "Ringing"],
  ["consent", "Alone, and her yes"],
  ["story", "All five facts explained, in her money"],
  ["questions", "Asked back in her words, five questions"],
  ["sealed", "Understood"],
]
const loan = DEMO_LOAN
const first = loan.borrower.name.split(" ")[0]

type PhoneState = "idle" | "ringing" | "live" | "ended"

/** Bars that move with Samjha's voice, or with her microphone's level. */
function Waveform({ speaking, listening, level }: { speaking: boolean; listening: boolean; level: number }) {
  const [t, setT] = React.useState(0)
  React.useEffect(() => {
    const id = window.setInterval(() => setT((x) => x + 1), 110)
    return () => window.clearInterval(id)
  }, [])
  return (
    <div className="flex h-28 items-center justify-center gap-[5px]" aria-hidden>
      {Array.from({ length: 22 }, (_, i) => {
        const wave = Math.abs(Math.sin((t + i * 1.7) * 0.55)) * Math.abs(Math.cos((t * 0.7 + i) * 0.31))
        const h = speaking ? 10 + wave * 90 : listening ? 8 + Math.min(1, level * 3) * (40 + wave * 50) : 6
        return <span key={i} className={cn("w-[6px] rounded-full transition-[height] duration-100", speaking ? "bg-haldi" : listening ? "bg-moss" : "bg-cream/25")} style={{ height: h }} />
      })}
    </div>
  )
}

export default function DemoPage() {
  const s = useFlow()
  const v = useVoice()
  const [day, setDay] = React.useState<1 | 20>(1)
  const [lang, setLang] = React.useState<CallLang>("hi")
  const [captions, setCaptions] = React.useState(true)
  const [life, setLife] = React.useState<Profile>({ v: 1, archetype: "dairy", rhythm: "daily", good: 15000, bad: 8000, other: { kinds: [], monthly: 0 }, lowMonths: [] })
  const [phone, setPhone] = React.useState<PhoneState>("idle")
  const [startedAt, setStartedAt] = React.useState<number | null>(null)
  const [now, setNow] = React.useState(Date.now())
  const [said, setSaid] = React.useState("")
  const [digits, setDigits] = React.useState("")
  const [typed, setTyped] = React.useState("")
  const [hearing, setHearing] = React.useState(false)
  const [pay, setPay] = React.useState<PayState | null>(null)
  const [support, setSupport] = React.useState<{ sent: boolean } | null>(null)
  // day 20: the call waits here for her next answer
  const waiting = React.useRef<((e: CallEvent) => void) | null>(null)
  const t = terms(loan)

  // the demo listens only when the presenter presses the mic; the app's own setting comes back after
  React.useEffect(() => {
    const was = flow.get().handsFree
    flow.setHandsFree(false)
    return () => {
      hush()
      flow.setHandsFree(was)
    }
  }, [])

  React.useEffect(() => {
    if (phone !== "live") return
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [phone])

  // day 1: her loan is told card after card on its own, once Samjha has stopped speaking
  React.useEffect(() => {
    if (day !== 1 || phone !== "live") return
    if (!autoStep(s, v)) return
    const scene = s.scene
    const id = window.setTimeout(() => {
      const st = flow.get()
      const vs = voiceStore.get()
      const ev = st.scene === scene ? autoStep(st, vs) : null
      if (ev) flow.press(ev)
    }, 700)
    return () => window.clearTimeout(id)
  }, [day, phone, s, v])

  // day 1: the call ends once she is sealed or handed back, and Samjha has finished speaking
  React.useEffect(() => {
    if (day !== 1 || phone !== "live" || v.speaking) return
    if (s.phase !== "sealed" && s.phase !== "handback") return
    const id = window.setTimeout(() => {
      if (!voiceStore.get().speaking) setPhone("ended")
    }, 2500)
    return () => window.clearTimeout(id)
  }, [day, phone, s.phase, v.speaking])

  const reset = () => {
    hush()
    waiting.current = null
    setPhone("idle")
    setStartedAt(null)
    setSaid("")
    setDigits("")
    setPay(null)
  }

  const switchDay = (d: 1 | 20) => {
    reset()
    flow.restart()
    setDay(d)
  }

  /** Day 1: the officer taps "Call her". The same session as the app, with her life from the chips. */
  const callHer = () => {
    reset()
    flow.restart()
    flow.setLoan(loan)
    flow.setLang(lang)
    flow.beginWith(life)
    flow.officerStepsAway()
    setPhone("ringing")
  }

  /** Day 20: she calls Samjha two days before her date. */
  const sheCalls = () => {
    reset()
    flow.restart()
    setSupport(null)
    setPhone("ringing")
  }

  const pickUp = async () => {
    setPhone("live")
    setStartedAt(Date.now())
    setNow(Date.now())
    if (day === 1) return flow.borrowerStart()
    const line: CallLine = {
      say: async (text, l) => {
        await say(text, l)
      },
      listen: () => new Promise<CallEvent>((res) => (waiting.current = res)),
      hangup: () => {
        hush()
        setPhone("ended")
      },
    }
    await runPayCall(line, { loan, lang, daysToDue: 2, weak: [], callId: `demo-${Date.now()}` }, {
      onEffect: (e) => {
        if (e.kind === "support") void sendSupport(e.request).then((sent) => setSupport({ sent }))
      },
      onState: setPay,
    })
  }

  const hangUp = () => {
    if (day === 20 && waiting.current) waiting.current({ type: "hangup" })
    reset()
    if (day === 1) flow.restart()
  }

  /** Day 20: her answer goes to the waiting call. */
  const toCall = (e: CallEvent, shown: string) => {
    const w = waiting.current
    if (!w) return
    waiting.current = null
    hush()
    setSaid(shown)
    w(e)
  }

  const press = (k: string) => {
    if (phone !== "live") return
    if (day === 20) {
      // a menu (1 or 2) answers at once; an amount waits for #
      const menu = pay?.step === "sure" || pay?.step === "handoff"
      if (menu) return toCall({ type: "keys", digits: k }, `presses ${k}`)
      if (k === "#") {
        toCall({ type: "keys", digits }, digits ? `types ${digits} #` : "presses #")
        return setDigits("")
      }
      return setDigits((d) => (d + k).slice(0, 8))
    }
    const st = flow.get()
    const amount = (st.phase === "ask" || st.phase === "pictures" || st.phase === "reexplain") && st.q?.kind !== "yesno"
    const keys = amount ? (k === "#" ? `${digits}#` : null) : k
    if (amount && k !== "#") return setDigits((d) => (d + k).slice(0, 8))
    const ev = keys ? keyEvent(st, keys) : null
    setDigits("")
    if (!ev) return
    hush()
    setSaid(amount ? `types ${digits} #` : `presses ${k}`)
    flow.press(ev)
  }

  const send = (text: string) => {
    if (!text.trim() || phone !== "live") return
    if (day === 20) return toCall({ type: "heard", alts: [text.trim()] }, text.trim())
    hush()
    setSaid(text.trim())
    flow.typed(text.trim())
  }

  const speak = async () => {
    if (phone !== "live" || hearing) return
    hush()
    setHearing(true)
    const h = await listen(lang)
    setHearing(false)
    const words = h.alts[0] ?? ""
    if (day === 20) return toCall(h.alts.length ? { type: "heard", alts: h.alts } : { type: "silence" }, words || "(says nothing)")
    if (words) {
      setSaid(words)
      flow.typed(words)
    }
  }

  const stage = stageOf(s)
  const at = STEPS.findIndex(([k]) => k === stage.stage)
  const secs = startedAt ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0
  const timer = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`
  const chip = (on: boolean) => cn("rounded-full px-3 py-1.5 text-[13px] font-medium transition", on ? "bg-forest text-cream" : "bg-forest/[0.06] text-forest/80 hover:bg-forest/10")
  const busy = phone === "ringing" || phone === "live"

  return (
    <div className="min-h-svh bg-paper pb-10 text-forest">
      <header className="mx-auto flex max-w-[1180px] items-center justify-between px-5 pt-5">
        <Link to="/">
          <Logo />
        </Link>
        <div className="flex items-center gap-1.5 rounded-full bg-forest/[0.06] p-1">
          {([1, 20] as const).map((d) => (
            <button key={d} type="button" onClick={() => switchDay(d)} className={cn("rounded-full px-4 py-1.5 text-[14px] font-semibold", day === d ? "bg-forest text-cream" : "text-forest/75")}>
              {d === 1 ? "Day 1 · the loan" : "Day 20 · “पैसा दे दूँ?”"}
            </button>
          ))}
        </div>
      </header>

      <div className="mx-auto mt-5 grid max-w-[1180px] gap-6 px-5 lg:grid-cols-2">
        {/* ---------- the officer's app ---------- */}
        <section className="rounded-[36px] border border-line bg-cream p-5 shadow-xl">
          <div className="flex items-baseline justify-between">
            <div className="text-[12.5px] font-semibold uppercase tracking-wide text-forest/60">Officer app · {loan.lender}</div>
            <div className="text-[12.5px] text-forest/55">{loan.officer}</div>
          </div>

          {day === 1 ? (
            <>
              <h2 className="mt-2 text-[20px] font-semibold">{loan.borrower.name}</h2>
              <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 rounded-2xl bg-paper px-4 py-3 text-[14px]">
                <span className="text-forest/65">In her hand</span>
                <span className="tabular text-right font-semibold">{rupees(t.inHand)}</span>
                <span className="text-forest/65">Every month</span>
                <span className="tabular text-right font-semibold">
                  {rupees(t.emi)} × {t.months}
                </span>
                <span className="text-forest/65">Late fee</span>
                <span className="tabular text-right font-semibold">{rupees(t.lateFee)} each time</span>
                <span className="text-forest/65">Paying early</span>
                <span className="tabular text-right font-semibold">
                  {rupees(t.charge.amount)} per {rupees(t.charge.per)}, first {t.foreclosure.withinMonths} months
                </span>
              </div>

              <div className="mt-4 text-[13px] font-semibold text-forest/70">Her life · the officer taps, about 15 seconds; she is never asked</div>
              <fieldset disabled={busy} className="mt-2 space-y-2 disabled:opacity-60">
                <div className="flex flex-wrap gap-1.5">
                  {WORK.map(([k, name]) => (
                    <button key={k} type="button" onClick={() => setLife((p) => ({ ...p, archetype: k }))} className={chip(life.archetype === k)}>
                      {name}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {RHYTHM.map(([k, name]) => (
                    <button key={k} type="button" onClick={() => setLife((p) => ({ ...p, rhythm: k }))} className={chip(life.rhythm === k)}>
                      Money comes: {name}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[12.5px] text-forest/60">Good month</span>
                  {GOOD.map((n) => (
                    <button key={n} type="button" onClick={() => setLife((p) => ({ ...p, good: n }))} className={chip(life.good === n)}>
                      {rupees(n)}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[12.5px] text-forest/60">Hard month</span>
                  {BAD.map((n) => (
                    <button key={n} type="button" onClick={() => setLife((p) => ({ ...p, bad: n }))} className={chip(life.bad === n)}>
                      {rupees(n)}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {LANGS.map(([l, name]) => (
                    <button key={l} type="button" onClick={() => setLang(l)} className={chip(lang === l)}>
                      {name}
                    </button>
                  ))}
                </div>
              </fieldset>

              <button type="button" onClick={callHer} disabled={busy} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-forest text-[16px] font-semibold text-cream disabled:opacity-50">
                <Phone className="size-4" /> {phone === "ended" ? `Call ${first} again` : `Call ${first}`}
              </button>

              <div className="mt-5 text-[13px] font-semibold text-forest/70">The call · where it is, never what she says</div>
              <ol className="mt-2 space-y-1.5">
                {STEPS.map(([k, name], i) => {
                  const done = s.phase !== "officer" && (stage.stage === "sealed" || (at >= 0 && i < at))
                  const here = s.phase !== "officer" && i === at && stage.stage !== "sealed"
                  return (
                    <li key={k} className={cn("flex items-center gap-2.5 text-[14.5px]", done ? "text-forest" : here ? "font-semibold text-forest" : "text-forest/45")}>
                      <span className={cn("grid size-5 place-items-center rounded-full text-[11px]", done ? "bg-moss text-forest" : here ? "animate-pulse bg-haldi" : "bg-forest/10")}>{done ? "✓" : i + 1}</span>
                      {name}
                    </li>
                  )
                })}
              </ol>
              {s.phase !== "officer" ? (
                <div
                  className={cn(
                    "mt-4 rounded-2xl px-4 py-3 text-[15px] font-semibold",
                    stage.stage === "sealed" ? "bg-moss/40" : stage.stage === "officer" ? "bg-rose/30" : "bg-forest/[0.05]",
                  )}
                >
                  {stage.label}
                  {stage.stage === "sealed" ? <div className="mt-1 text-[13px] font-normal text-forest/70">Her record is sealed; the officer can now finish the loan.</div> : null}
                  {stage.stage === "officer" ? <div className="mt-1 text-[13px] font-normal text-forest/70">Not a fail: the officer explains these in person, then she can try again.</div> : null}
                </div>
              ) : null}
            </>
          ) : (
            <>
              <h2 className="mt-2 text-[20px] font-semibold">Support inbox</h2>
              <p className="mt-1 text-[14px] text-forest/70">Borrowers who are short before their date and said yes to a call. Support, never collections: it shows who and why, never her money.</p>
              {support ? (
                <div className="mt-4 rounded-2xl border-2 border-teal/40 bg-paper p-4">
                  <div className="text-[12.5px] font-semibold uppercase tracking-wide text-teal">New · support, not collections</div>
                  <div className="mt-1 text-[17px] font-semibold">{first} asked to talk before her date</div>
                  <div className="mt-1 text-[14px]">
                    Loan {loan.id} · {LANGS.find(([l]) => l === lang)?.[1]} · short before the due date (asked Sakhi on the call). Call her to help.
                  </div>
                  <div className="mt-2 text-[13px] text-forest/65">
                    {support.sent ? "Sent to Samjha's server." : "Not sent: no Samjha server answered this page (the public demo site has none). This card shows what the officer would see."} Nothing she said about her money was sent.
                  </div>
                </div>
              ) : (
                <div className="mt-4 rounded-2xl bg-forest/[0.04] px-4 py-6 text-center text-[14px] text-forest/60">Nothing yet. A red day with her yes lands here.</div>
              )}
              {pay?.light ? <div className="mt-3 text-[13.5px] text-forest/65">Sakhi's answer on the call: {pay.light}{pay.told === false ? ", and her no: nothing sent" : ""}.</div> : null}
            </>
          )}
        </section>

        {/* ---------- her phone ---------- */}
        <section className="flex flex-col items-center">
          <div className="flex h-[440px] w-[300px] flex-col items-center rounded-[44px] bg-forest px-6 py-7 text-cream shadow-2xl">
            <div className="text-[13px] text-cream/55">{first}'s phone</div>
            {phone === "idle" ? (
              <div className="mt-auto mb-auto text-center text-[15px] text-cream/45">{day === 1 ? "Waiting for the officer to call" : "Two days before her date"}</div>
            ) : phone === "ringing" ? (
              <>
                <div className="mt-10 text-[24px] font-semibold">Samjha</div>
                <div className="text-[13px] text-cream/60">{day === 1 ? "calling…" : `${first} is calling Samjha…`}</div>
                <button type="button" onClick={() => void pickUp()} aria-label="Answer the call" className="mt-auto mb-6 grid size-16 animate-pulse place-items-center rounded-full bg-[#4f8a3c]">
                  <Phone className="size-7" />
                </button>
              </>
            ) : (
              <>
                <div className="mt-6 text-[22px] font-semibold">Samjha</div>
                <div className="tabular text-[15px] text-cream/70">{phone === "ended" ? "Call ended" : timer}</div>
                <div className="mt-auto mb-auto w-full">
                  <Waveform speaking={v.speaking} listening={v.listening || hearing} level={v.level} />
                </div>
                {phone === "live" ? (
                  <button type="button" onClick={hangUp} aria-label="Hang up" className="mb-1 grid size-14 place-items-center rounded-full bg-[#c4553f]">
                    <PhoneOff className="size-6" />
                  </button>
                ) : null}
              </>
            )}
          </div>

          <div className="mt-3 flex w-full max-w-[460px] items-center justify-between">
            <label className="flex items-center gap-2 text-[13.5px] font-medium">
              <input type="checkbox" checked={captions} onChange={(e) => setCaptions(e.target.checked)} /> Judges' captions
            </label>
            {day === 20 ? (
              <button type="button" onClick={sheCalls} disabled={busy} className="rounded-full bg-forest px-4 py-2 text-[14px] font-semibold text-cream disabled:opacity-50">
                {first} calls Samjha
              </button>
            ) : null}
          </div>

          {captions ? (
            <div className="mt-2 w-full max-w-[460px] rounded-2xl bg-cream px-4 py-3 text-[15px] leading-snug shadow-sm">
              <div>
                <span className="text-[12px] font-semibold uppercase tracking-wide text-forest/50">Sakhi </span>
                {v.caption || "…"}
              </div>
              {said ? (
                <div className="mt-1.5 text-forest/75">
                  <span className="text-[12px] font-semibold uppercase tracking-wide text-forest/50">{first} </span>
                  {said}
                </div>
              ) : null}
            </div>
          ) : null}

          {phone === "live" ? (
            <div className="mt-3 w-full max-w-[460px] rounded-2xl border border-dashed border-forest/25 p-3">
              <div className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-forest/50">Presenter · answer as {first}</div>
              <form
                className="flex items-center gap-2 rounded-full bg-forest/[0.06] py-1 pl-4 pr-1"
                onSubmit={(e) => {
                  e.preventDefault()
                  send(typed)
                  setTyped("")
                }}
              >
                <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="What she says" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-forest/40" />
                <button type="button" onClick={() => void speak()} aria-label="Speak as her" className={cn("grid size-9 place-items-center rounded-full", hearing ? "bg-rose text-cream" : "bg-forest/10")}>
                  <Mic className="size-4" />
                </button>
                <button type="submit" aria-label="Send" className="grid size-9 place-items-center rounded-full bg-forest text-cream">
                  <SendHorizontal className="size-4" />
                </button>
              </form>
              <div className="mt-2 grid grid-cols-6 gap-1.5">
                {KEYS.map((k) => (
                  <button key={k} type="button" onClick={() => press(k)} className="h-9 rounded-full bg-forest/[0.07] text-[16px] font-semibold hover:bg-forest/15">
                    {k}
                  </button>
                ))}
              </div>
              <div className="mt-1.5 text-[12.5px] text-forest/55">{digits ? `typed ${digits}, then #` : "1 yes · 2 no · an amount, then #"}</div>
            </div>
          ) : null}
        </section>
      </div>
      <RealCall />
      <p className="mx-auto mt-6 max-w-[1180px] px-5 text-[14px] leading-relaxed text-forest/75">
        <b className="text-forest">Two ways to try it.</b> The two screens above play both ends of the call on this laptop. The card above places a real call through Twilio, and Sakhi answers her own questions with a language model, from her loan's numbers only.
      </p>
    </div>
  )
}

/** A real phone call: Twilio rings the number, Sakhi answers her questions with the agent (server/agent.mjs). */
function RealCall() {
  const [to, setTo] = React.useState("+91")
  const [lang, setLang] = React.useState<"hi" | "en">("hi")
  const [state, setState] = React.useState<{ kind: "idle" | "calling" | "ok" | "error"; text?: string }>({ kind: "idle" })
  const [ready, setReady] = React.useState<{ twilio: boolean; publicUrl: boolean; agent: string | null } | null>(null)
  React.useEffect(() => {
    fetch("/api/call/status").then((r) => (r.ok ? r.json() : null)).then(setReady).catch(() => setReady(null))
  }, [])
  async function call() {
    setState({ kind: "calling" })
    try {
      const r = await fetch("/api/call/start", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ to: to.replace(/\s+/g, ""), lang, loan: DEMO_LOAN }) })
      const j = await r.json().catch(() => ({}))
      if (r.ok) setState({ kind: "ok", text: "Ringing now. Pick up, press any key after the trial message, and listen: Sakhi explains, then asks you." })
      else setState({ kind: "error", text: j.message || j.error || `Server said ${r.status}` })
    } catch {
      setState({ kind: "error", text: "No Samjha server here." })
    }
  }
  const missing = ready ? [!ready.twilio && "Twilio keys", !ready.publicUrl && "a public address (PUBLIC_URL)", !ready.agent && "a model key"].filter(Boolean) : ["a Samjha server"]
  return (
    <section className="card mx-auto mt-6 max-w-[1180px] rounded-3xl p-5 mx-5 lg:mx-auto">
      <div className="flex flex-wrap items-center gap-2 text-[18px] font-semibold">
        <Phone className="size-5 text-teal" /> Call my phone, for real
        {ready?.agent ? <span className="rounded-full bg-forest/10 px-2.5 py-0.5 text-[12.5px] font-medium">Agent: {ready.agent}</span> : null}
      </div>
      <p className="mt-1 text-[14.5px] text-forest/75">Sakhi calls this number and does the whole check by voice: she explains the sample ₹30,000 loan in rupees, asks each of the five facts back, explains again if an answer is off, then answers any question: “if I pay two instalments late, how much in all?”</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input value={to} onChange={(e) => setTo(e.target.value)} inputMode="tel" aria-label="Phone number with country code" className="clay w-[220px] rounded-full px-4 py-2 text-[16px] outline-none" />
        {(["hi", "en"] as const).map((l) => (
          <button key={l} type="button" onClick={() => setLang(l)} className={cn("clay-press rounded-full px-3 py-2 text-[14px] font-medium", lang === l ? "clay-tone bg-forest text-cream" : "clay")}>
            {l === "hi" ? "हिंदी" : "English"}
          </button>
        ))}
        <button type="button" disabled={state.kind === "calling"} onClick={call} className="clay-tone clay-press flex items-center gap-2 rounded-full bg-forest px-5 py-2 text-[15px] font-semibold text-cream disabled:opacity-60">
          <Phone className="size-4" /> {state.kind === "calling" ? "Calling…" : "Call me"}
        </button>
      </div>
      {state.text ? <p className={cn("mt-2 text-[14.5px]", state.kind === "error" ? "text-[#9a4f43]" : "text-forest")}>{state.text}</p> : null}
      {missing.length ? <p className="mt-2 text-[13px] text-forest/60">Not ready on this server: needs {missing.join(", ")}.</p> : null}
    </section>
  )
}
