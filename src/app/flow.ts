/*
  The conductor in the browser. The session's rules live in machine.ts as a pure function; this
  file carries out what the machine asks for: speech, the microphone and its timers, storage on
  this phone, and the lender's server. It keeps the methods the screens call, so a screen never
  talks to the machine directly.

  How a line works: the machine asks to say it ("say", with a scene number and what comes next).
  Once it has been said, and only if no newer scene has started since, the driver tells the
  machine ("spoke"), and the machine decides what happens next. A new scene always starts with
  "hush": whatever was being said stops, and so does listening Samjha started on its own.
*/
import { useSyncExternalStore } from "react"
import { DEMO_LOAN, type FactId, type Loan } from "@/lib/kfs"
import { LANGS } from "@/lib/i18n"
import { canonical, kfsFingerprint, sha256, snapshot } from "@/lib/record"
import { abortListening, canListen, DEFAULT_SPEAKER, hush, listen, mic, say, setVoicePrefs, setVoiceRate, stopListening, usingNaturalVoice, voiceIssue, voiceStore } from "@/voice/speech"
import { API, checkCloud, recheckCloud, cloudStore } from "@/voice/cloud"
import type { Intent } from "@/lib/ask"
import type { Lang } from "@/lib/numbers"
import { flushOutbox, queueTally, sendSession, sendSupport } from "@/lib/sync"
import type { SarathiStep } from "@/lib/sarathi"
import { isAndroid } from "@/lib/device"
import type { ChecksPayload } from "@/lib/checks"
import { borrowerKey, type Archetype, type Part, type Profile, type Rhythm, type Season } from "@/lib/profile"
import {
  FAST,
  answerModeOf,
  checksOf,
  exampleOf,
  initialState,
  listenPlan,
  payloadOf,
  recordOf,
  step,
  type AnswerMode,
  type Effect,
  type Env,
  type Event,
  type FlowState,
  type Outcome,
  type Saved,
} from "./machine"

export type { AnswerMode, FlowState, Phase } from "./machine"
export { clipKey } from "./machine"

const SAVE_KEY = "samjha.officer.v2"

// "voice" is the officer's pick; the older "speaker" field only ever held the old default, so it is ignored
function loadSaved(): Partial<Saved> {
  try {
    const o = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null")
    if (!o || typeof o !== "object") return {}
    const out: Partial<Saved> = {}
    if (o.loan && typeof o.loan.amount === "number") {
      const loan = { ...DEMO_LOAN, ...o.loan, borrower: { ...DEMO_LOAN.borrower, ...o.loan.borrower }, foreclosure: { ...DEMO_LOAN.foreclosure, ...o.loan.foreclosure } }
      // the demo loan saved before its borrower was renamed: same place, old name. A real borrower keeps hers.
      if (loan.borrower.name === "Sunita Devi" && loan.borrower.place === DEMO_LOAN.borrower.place) loan.borrower = { ...DEMO_LOAN.borrower }
      out.loan = loan
    }
    if (LANGS.includes(o.officerLang)) out.officerLang = o.officerLang
    if (LANGS.includes(o.lang)) out.lang = o.lang
    if (typeof o.handsFree === "boolean") out.handsFree = o.handsFree
    if (typeof o.fastVoice === "boolean") out.fastVoice = o.fastVoice
    if (o.voiceEngine === "natural" || o.voiceEngine === "phone") out.voiceEngine = o.voiceEngine
    if (typeof o.voice === "string") out.voice = o.voice
    return out
  } catch {
    return {}
  }
}

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `s-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)

/** The clock, the dice and what this browser can do, as the machine sees them right now. */
/** a Samjha server answered /api/health with a model for the agent */
function agentAvailable(): boolean {
  const c = cloudStore.get()
  return !!(c.server && c.agent)
}

/** her question to Sakhi's agent on the Samjha server; null if it can't answer in time */
async function askAgent(e: { question: string; lang: string; loan: unknown; history: unknown }): Promise<{ answer: string; model?: string } | null> {
  try {
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), 15000)
    const r = await fetch(API + "/agent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: e.question, lang: e.lang, loan: e.loan, history: e.history }), signal: ctl.signal })
    clearTimeout(timer)
    if (!r.ok) return null
    const j = (await r.json()) as { ok?: boolean; answer?: string; model?: string }
    return j.ok && j.answer ? { answer: j.answer, model: j.model } : null
  } catch {
    return null
  }
}

function browserEnv(): Env {
  return {
    now: Date.now(),
    perf: performance.now(),
    rnd: () => Math.random(),
    uuid: newId,
    canListen: canListen(),
    micOpen: mic.stream !== null,
    android: isAndroid(),
    agent: agentAvailable(),
  }
}

/**
  Confirmed profiles, kept in memory on this device for as long as the page is open, so a second
  session for the same borrower doesn't ask her four questions again. Never in localStorage: on
  an officer's phone, that would leave her income on the lender's device (profile.ts, FIREWALL).
*/
const profiles = new Map<string, Profile>()

class Flow {
  private s: FlowState
  private subs = new Set<() => void>()
  // the microphone, which only this browser has
  private downAt = 0
  private listening = false
  /** the current listening session was started by Samjha, not by a press */
  private autoMode = false
  private pointerHeld = false
  private micSeq = 0
  private tapTimer = 0
  private autoTimer = 0
  private micOpening: Promise<void> = Promise.resolve()

  constructor() {
    const saved = typeof localStorage === "undefined" ? {} : loadSaved()
    if (saved.fastVoice) setVoiceRate(FAST)
    setVoicePrefs({ engine: saved.voiceEngine ?? "natural", speaker: saved.voice ?? DEFAULT_SPEAKER })
    this.s = initialState(saved, browserEnv(), { issue: voiceIssue(), speaker: DEFAULT_SPEAKER })
  }

  get = () => this.s
  subscribe = (fn: () => void) => {
    this.subs.add(fn)
    return () => {
      this.subs.delete(fn)
    }
  }

  /** Hand one event to the machine, keep the state it returns, and carry out what it asks for, in order. */
  private dispatch(ev: Event) {
    const { state, effects } = step(this.s, ev, browserEnv())
    if (state !== this.s) {
      this.s = state
      this.subs.forEach((f) => f())
    }
    for (const e of effects) this.run(e)
  }

  private run(e: Effect) {
    switch (e.kind) {
      case "hush":
        return this.hushAll()
      case "say":
        void say(e.text, e.lang).then((ok) => {
          if (ok && e.next && e.scene === this.s.scene) this.dispatch({ type: "spoke", scene: e.scene, next: e.next })
        })
        return
      case "listen":
        window.setTimeout(() => {
          if (e.scene === this.s.scene && !this.listening) void this.startListen("auto")
        }, 260)
        return
      case "listenNow":
        void this.startListen("hold")
        return
      case "stopListening":
        this.micSeq++
        this.listening = false
        abortListening()
        return
      case "openMic":
        this.micOpening = mic.open().then((ok) => {
          if (!ok) this.dispatch({ type: "micOpened", ok })
        })
        return
      case "voiceRate":
        return setVoiceRate(e.rate)
      case "voicePrefs":
        return setVoicePrefs(e.prefs)
      case "refreshVoice":
        return this.refreshVoice()
      case "save":
        return this.save()
      case "seal":
        void this.seal(e.scene)
        return
      case "keep":
        try {
          const list = JSON.parse(localStorage.getItem("samjha.sessions") ?? "[]")
          list.unshift({ record: e.record, hash: e.hash })
          localStorage.setItem("samjha.sessions", JSON.stringify(list.slice(0, 20)))
        } catch {
          /* private mode: the QR copy still works */
        }
        return
      case "post":
        void this.post(e.outcome, e.from)
        return
      case "revoke":
        e.urls.forEach((u) => URL.revokeObjectURL(u))
        return
      case "keepProfile":
        profiles.set(e.key, e.profile)
        return
      case "support":
        void sendSupport(e.request)
        return
      case "agent":
        void askAgent(e).then((r) => this.dispatch({ type: "agentReply", seq: e.seq, q: e.question, text: r?.answer ?? null, model: r?.model }))
        return
      case "tally":
        void queueTally(e.item)
        return
    }
  }

  /** A new scene: stop speaking, and stop listening that Samjha started on its own (a press keeps going). */
  private hushAll() {
    hush()
    if (this.listening && this.autoMode) {
      this.micSeq++
      this.listening = false
      this.autoMode = false
      clearTimeout(this.autoTimer)
      abortListening()
    }
  }

  private save() {
    try {
      const { loan, officerLang, handsFree, fastVoice, lang, voiceEngine, speaker } = this.s
      localStorage.setItem(SAVE_KEY, JSON.stringify({ loan, officerLang, handsFree, fastVoice, lang, voiceEngine, voice: speaker }))
    } catch {
      /* private mode */
    }
  }

  /** All five understood: fingerprint the KFS, build the record and hash it, unless something new started meanwhile. */
  private async seal(scene: number) {
    const kfs = await kfsFingerprint(snapshot(this.s.loan))
    if (scene !== this.s.scene) return
    const record = recordOf(this.s, kfs, Date.now())
    const hash = await sha256(canonical(record))
    if (scene !== this.s.scene) return
    this.dispatch({ type: "sealed", scene, record, hash })
  }

  /** Send a session to the lender's server: sealed ones come back signed, with her reward. */
  private async post(outcome: Outcome, from: FlowState) {
    const kfs = await kfsFingerprint(snapshot(from.loan))
    const payload = payloadOf(from, outcome, kfs, Date.now(), usingNaturalVoice() ? "sarvam" : "browser")
    this.dispatch({ type: "sending", id: payload.id })
    const reply = await sendSession(payload)
    this.dispatch({ type: "synced", id: payload.id, reply })
  }

  get answerMode(): AnswerMode {
    return answerModeOf(this.s, canListen())
  }

  // ---------------- officer ----------------

  setLoan(loan: Loan) {
    this.dispatch({ type: "setLoan", loan })
  }
  resetLoan() {
    this.dispatch({ type: "resetLoan" })
  }
  setOfficerLang(lang: Lang) {
    this.dispatch({ type: "setOfficerLang", lang })
  }
  setHandsFree(on: boolean) {
    this.dispatch({ type: "setHandsFree", on })
  }
  setFastVoice(on: boolean) {
    this.dispatch({ type: "setFastVoice", on })
  }
  setVoiceEngine(engine: "natural" | "phone") {
    this.dispatch({ type: "setVoiceEngine", engine })
  }
  setSpeaker(speaker: string) {
    this.dispatch({ type: "setSpeaker", speaker })
  }
  /** Once we know whether the natural voice is available, re-check what the mic can do here. */
  refreshVoice() {
    this.dispatch({ type: "voiceChecked", issue: voiceIssue() })
  }
  /** Samjha talks to the loan agent, in the language the agent reads the loan paper in. */
  sayToOfficer(text: string) {
    this.dispatch({ type: "sayToOfficer", text })
  }
  /** Let the officer hear the chosen voice. */
  previewVoice() {
    this.dispatch({ type: "previewVoice" })
  }
  /** The officer's "Check again" (say, after topping up Sarvam). The server's own check only knows the key is set,
   *  so a spoken line is what asks Sarvam: a top-up is heard at once, and no credits switch the natural voice back off. */
  async checkVoiceAgain() {
    await recheckCloud()
    this.refreshVoice()
    this.previewVoice()
  }
  setLang(lang: Lang) {
    this.dispatch({ type: "setLang", lang })
  }
  setRecordAudio(on: boolean) {
    this.dispatch({ type: "setRecordAudio", on })
  }
  toggleKeyboard() {
    this.dispatch({ type: "toggleKeyboard" })
  }
  async beginSession() {
    this.micOpening = Promise.resolve()
    this.dispatch({ type: "begin", profile: profiles.get(borrowerKey(this.s.loan.borrower)) ?? null })
    await this.micOpening
  }
  restart() {
    this.dispatch({ type: "restart" })
  }
  /**
    The two-screen demo (call-demo.ts): the officer gave her life, so she isn't asked about her work.
    Her life shapes the explanations; the check is the app's five questions, not situations.
  */
  beginWith(profile: Profile) {
    this.micOpening = Promise.resolve()
    this.dispatch({ type: "begin", profile, check: "five" })
  }
  /** The two-screen demo: a press on her phone's keypad, as keyEvent() reads it. */
  press(ev: Event) {
    this.dispatch(ev)
  }
  /** The officer hands over and steps back, so her answers are her own. Recorded for the lender. */
  officerStepsAway() {
    this.dispatch({ type: "officerStepsAway" })
  }
  /** Officer explained in person; give the phone back for just the facts that are left. */
  officerRetry() {
    this.dispatch({ type: "officerRetry" })
  }

  // ---------------- borrower ----------------

  borrowerStart() {
    this.dispatch({ type: "borrowerStart" })
  }
  /** "क्या आप अकेली हैं?": someone with her means no amount is said out loud */
  alone(yes: boolean) {
    this.dispatch({ type: "alone", yes })
  }
  /** DPDP: may the sound of her answers be kept, here, for the officer? */
  keep(yes: boolean) {
    this.dispatch({ type: "keep", yes })
  }
  /** the kiosk: amount questions show their pictures at once */
  setPictureFirst(on: boolean) {
    this.dispatch({ type: "setPictureFirst", on })
  }
  /** Her kiosk: the officer's loan, language and settings, then straight to her start button. */
  async startKiosk(l: { loan: Loan; lang: Lang; settings: { handsFree: boolean; fastVoice: boolean; voiceEngine: "natural" | "phone"; speaker: string; recordAudio: boolean } }) {
    this.restart()
    this.setLoan(l.loan)
    this.setLang(l.lang)
    this.setHandsFree(l.settings.handsFree)
    this.setFastVoice(l.settings.fastVoice)
    this.setVoiceEngine(l.settings.voiceEngine)
    if (l.settings.speaker) this.setSpeaker(l.settings.speaker)
    // the officer's console can't play her clips back, so the kiosk keeps none and doesn't ask
    this.setRecordAudio(false)
    this.setPictureFirst(true)
    await this.beginSession()
    this.officerStepsAway()
  }
  consentAnswer(yes: boolean) {
    this.dispatch({ type: "consent", yes })
  }
  // her life (Jeevan Chitra), by pictures: null means she skipped that one
  profileWork(archetype: Archetype | null) {
    this.dispatch({ type: "profileWork", archetype })
  }
  profileTiming(rhythm: Rhythm | null) {
    this.dispatch({ type: "profileTiming", rhythm })
  }
  profileSeason(season: Season) {
    this.dispatch({ type: "profileSeason", season })
  }
  profileAmount(value: number | null) {
    this.dispatch({ type: "profileAmount", value })
  }
  profileOther(value: number | null) {
    this.dispatch({ type: "profileOther", value })
  }
  profileConfirm(yes: boolean) {
    this.dispatch({ type: "profileConfirm", yes })
  }
  profileFix(part: Part) {
    this.dispatch({ type: "profileFix", part })
  }
  /** she'd rather not say: nothing is kept */
  profileSkip() {
    this.dispatch({ type: "profileSkip" })
  }
  showCard(i: number) {
    this.dispatch({ type: "showCard", i })
  }
  nextCard() {
    this.dispatch({ type: "nextCard" })
  }
  prevCard() {
    this.dispatch({ type: "prevCard" })
  }
  repeatCard() {
    this.dispatch({ type: "repeatCard" })
  }
  confirmTap(yes: boolean) {
    this.dispatch({ type: "confirmTap", yes })
  }
  pickPicture(choice: number | boolean) {
    this.dispatch({ type: "picture", choice })
  }
  /** One of a situation's three tiles (the scenario check). */
  choose(option: number) {
    this.dispatch({ type: "choose", option })
  }
  typed(text: string) {
    if (!text.trim()) return
    this.dispatch({ type: "heard", alts: [text.trim()], via: "typed", clip: null, auto: false })
  }
  /** The "not sure" picture. */
  pickNotSure() {
    this.dispatch({ type: "notSure" })
  }
  /** "Give me an example": a worked example from her own loan's numbers. */
  exampleFor(f: FactId) {
    return exampleOf(this.s, f)
  }
  example() {
    this.dispatch({ type: "example" })
  }
  /** She asks for the officer: noted, never counted as wrong, and she moves on. */
  needHelp() {
    this.dispatch({ type: "needHelp" })
  }
  /** What the lender sees of the checks: shares and levels, never her income. */
  checksPayload(): ChecksPayload {
    return checksOf(this.s)
  }
  /** "Ask Samjha": answer from her own loan's numbers only. */
  askSamjha(textOrIntent: string | Intent) {
    this.dispatch({ type: "askSamjha", q: textOrIntent })
  }
  replayDone() {
    this.dispatch({ type: "replayDone" })
  }

  // ---------------- Sarathi: "paisa de doon?" ----------------
  sarathi() {
    this.dispatch({ type: "sarathi" })
  }
  sarathiSet(value: number) {
    this.dispatch({ type: "sarathiSet", value })
  }
  sarathiFix(step: SarathiStep) {
    this.dispatch({ type: "sarathiFix", step })
  }
  sarathiSure(sure: boolean) {
    this.dispatch({ type: "sarathiSure", sure })
  }
  sarathiCompare() {
    this.dispatch({ type: "sarathiCompare" })
  }
  sarathiOther(value: number | null) {
    this.dispatch({ type: "sarathiOther", value })
  }
  sarathiHandoff(yes: boolean) {
    this.dispatch({ type: "sarathiHandoff", yes })
  }
  sarathiClose() {
    this.dispatch({ type: "sarathiClose" })
  }

  // ---------------- the microphone ----------------

  async micDown() {
    if (this.listening) {
      if (this.autoMode) {
        // she pressed while Samjha was already listening: from now on it's push-to-talk
        this.autoMode = false
        clearTimeout(this.autoTimer)
        this.pointerHeld = true
        this.downAt = performance.now()
        return
      }
      // already listening (a tap earlier): this press means "I'm done"
      stopListening()
      return
    }
    this.dispatch({ type: "micDown", issue: voiceIssue() })
  }

  micUp() {
    this.pointerHeld = false
    if (!this.listening || this.autoMode) return
    const held = performance.now() - this.downAt
    clearTimeout(this.tapTimer)
    if (held > 380) stopListening()
    else this.tapTimer = window.setTimeout(() => stopListening(), 8000) // a tap: listen until she pauses
  }

  private async startListen(mode: "auto" | "hold") {
    const plan = listenPlan(this.s, mic.stream !== null)
    clearTimeout(this.tapTimer)
    clearTimeout(this.autoTimer)
    const my = ++this.micSeq
    this.listening = true
    this.autoMode = mode === "auto"
    this.pointerHeld = mode === "hold"
    this.downAt = performance.now()
    if (plan.record) {
      mic.startMeter()
      mic.startClip()
    }
    if (this.autoMode) {
      this.autoTimer = window.setTimeout(() => {
        if (my === this.micSeq && this.autoMode && !voiceStore.get().interim) stopListening()
      }, plan.quietMs)
    }
    // while a finger is down, keep listening through pauses. The officer's dictation prefers the
    // browser's recogniser (it shows words live); her answers prefer Sarvam. Sarvam is never hinted
    // with her loan's numbers: those are the answers she is supposed to give.
    const heard = await listen(plan.lang, () => this.pointerHeld, plan.officer ? { prefer: "browser" } : {})
    clearTimeout(this.tapTimer)
    clearTimeout(this.autoTimer)
    const wasAuto = this.autoMode
    if (my === this.micSeq) {
      this.listening = false // free the button straight away, before the clip is finalised
      this.pointerHeld = false
      this.autoMode = false
    }
    const clip = plan.record ? await mic.stopClip() : null
    if (plan.record) mic.stopMeter()
    // a newer press (or a restart) took over, or this session was cancelled: say nothing
    if (my !== this.micSeq || heard.error === "aborted") {
      if (clip) URL.revokeObjectURL(clip)
      return
    }
    if (plan.officer) return this.dispatch({ type: "dictated", alts: heard.alts, error: heard.error })
    this.dispatch({ type: "heard", alts: heard.alts, error: heard.error, via: "voice", clip, auto: wasAuto })
  }
}

export const flow = new Flow()

// find out whether the server has a natural voice, and send any sessions left from an offline day
void checkCloud().then(() => flow.refreshVoice())
void flushOutbox()
export const useFlow = () => useSyncExternalStore(flow.subscribe, flow.get, flow.get)

// dev-only handle for scripted testing in the browser console
if (import.meta.env.DEV) (window as unknown as { __samjha: Flow }).__samjha = flow
