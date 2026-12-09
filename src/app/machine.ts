/*
  The session's rules, and nothing else: one borrower session as a pure function,

    step(state, event, env) → { state, effects }

  No speech, microphone, timers, storage or network in here. Those are effects, carried out by a
  driver: flow.ts in the browser, a test, or later the lender's server or a phone call. The clock
  and the dice come in through env, so the same events give the same session, word for word.

  One borrower session, start to finish:

  officer (types or dictates the KFS) → handover → consent → intro → her money → explain ×5
         → teach-back (ask → correct | confirm → correct | re-explain) ×5
         → sealed            (all five understood, in her own words)
         → handback → officer explains in person → retry only what's left → sealed

  Every step costs her effort, and she may not follow an idea even when it is repeated, so
  nothing is asked beyond the five facts. Agreeing with everything is caught inside them: one of
  her two yes-or-no questions always has "no" for its answer, and a retry keeps that answer.

  Hands-free by default: after Samjha speaks, it listens on its own; pressing the mic while
  it listens turns that into push-to-talk. A few quiet seconds on an explanation card mean
  "go on"; silence on a question gets one gentle prompt, then the pictures.

  Rules it never breaks:
  - only fixed code decides right or wrong (questions.ts / numbers.ts), never a model
  - a mic that didn't hear her is never counted as her not understanding: a right answer
    goes straight through, a wrong-looking one is read back to her first
  - "I didn't understand" means explain again, a simpler way, once; the second time the officer
    explains it in person. Never a wrong answer, never an endless loop
  - she hears money (rupees in her hand, a month's instalment, ₹2 on every ₹100), never a
    percentage or "APR"
  - no listening without her yes; if she says no, she answers with pictures
*/
import { DEMO_LOAN, FACTS, firstNameOf, loanProblems, terms, type FactId, type Loan, type Terms } from "@/lib/kfs"
import { PACKS, herName } from "@/lib/i18n"
import { makeQuestion, meaningKeys, payoffMonths, type MeaningKeys, type Question } from "@/lib/questions"
import { factStatus, gradeQuestion, understood, type Grade } from "@/lib/grade"
import { totalSteps, lateSteps } from "@/lib/numeracy"
import { normText, pickFromAlternatives, type Lang } from "@/lib/numbers"
import { command, saysDontKnow, yesNo } from "@/lib/intent"
import { applyDictated, bestDictation, type Field } from "@/lib/dictation"
import { buildRecord, type Attempt, type Consent, type FactRecord, type SealedRecord, type Via } from "@/lib/record"
import { answerFor, matchIntent, EXTRA, INTENTS, type Intent } from "@/lib/ask"
import type { SessionPayload, SignedReply } from "@/lib/sync"
import { issueFromError, type VoiceIssue } from "@/voice/support"
import { shuffle } from "@/lib/utils"
import { MEANING } from "@/lib/meaning"
import { SAKHI } from "@/lib/sakhi"
import { affordability, aprGap, type ChecksPayload } from "@/lib/checks"
import { CHECK_LINES, SKIP_WORDS } from "@/lib/checks-lines"

export type Phase =
  | "officer"
  | "handover"
  | "consent"
  | "intro"
  | "money"
  | "explain"
  | "teachIntro"
  | "ask"
  | "confirm"
  | "pictures"
  | "correct"
  | "reexplain"
  | "handback"
  | "sealed"

export type AnswerMode = "hands" | "hold" | "tap"

export type FlowState = {
  phase: Phase
  lang: Lang
  /** the Key Facts Statement being explained, as the officer entered it */
  loan: Loan
  t: Terms
  officerLang: Lang
  handsFree: boolean
  fastVoice: boolean
  /** what the officer's last dictation filled in */
  dictation: { text: string; fields: Field[] } | null
  /** Sarvam's natural voice, or the phone's own */
  voiceEngine: "natural" | "phone"
  speaker: string
  /** this borrower's session, as the lender's server knows it */
  sessionId: string
  signed: { signature: string; signedAt: number; voucher?: string } | null
  sync: "idle" | "sending" | "sent" | "queued"
  /** "Ask Samjha": what she asked, and the last answer */
  asked: Intent[]
  answer: { intent: Intent | null; text: string } | null
  consent: Consent | null
  /** when she answered the consent question (ISO) */
  consentAt: string | null
  explainIndex: number
  /** the facts whose explanation she has been shown (a fact is never checked before it is disclosed) */
  disclosed: FactId[]
  order: FactId[]
  /** facts she asked to hear again, or asked an example for, while they were being explained */
  revisit: FactId[]
  qIndex: number
  q: Question | null
  heardValue: number | null
  heardText: string
  facts: Record<FactId, FactRecord>
  hearFails: number
  retry: boolean
  started: number
  record: SealedRecord | null
  sealHash: string | null
  recordAudio: boolean
  clips: Record<string, string>
  micDenied: boolean
  /** why voice can't work in this browser right now (Brave, http, blocked mic…), or null */
  voiceIssue: VoiceIssue | null
  showKeyboard: boolean
  lastOk: boolean | null
  /** her household's money, as she chose to tell it (never sent to the lender: only the share is) */
  money: { step: "income" | "other"; income: number | null; otherEmi: number | null; heard: number | null }
  /** what the lender sees of a "yes" without understanding: none of it costs her a question */
  checks: Omit<ChecksPayload, "afford" | "aprGap">

  // ---- the machine's own bookkeeping: never shown to her ----
  /** goes up whenever Samjha starts something new; a line's follow-up runs only while its scene is still the current one */
  scene: number
  /** quiet listens in a row on this step */
  silences: number
  /** when the current question finished being asked (env.perf), to time her answer */
  askedAt: number
  /** how the number being read back to her was given */
  pending: { via: Via; clip: string | null }
  /** a fact's tries before the officer explained it in person: two tries a round */
  roundStart: Partial<Record<FactId, number>>
  /** this session's right answers for the two yes-or-no questions: one "yes", one "no" */
  keys: MeaningKeys
  /** numbers the questions, so the same events always give the same ids */
  qSeq: number
}

/** What the machine is given besides the event: the clock, the dice, and what this device can do. */
export type Env = {
  /** Date.now() */
  now: number
  /** performance.now(), for timing her answers */
  perf: number
  /** Math.random, or a seeded stand-in */
  rnd: () => number
  /** a new session id */
  uuid: () => string
  /** the microphone can hear her here */
  canListen: boolean
  /** a recording microphone is open (her voice can be kept, with her yes) */
  micOpen: boolean
  android: boolean
}

/** What happens once Samjha has finished a line, if nothing new has started since. */
export type Next =
  | { to: "listen" }
  /** the question has been put to her: time her answer from now, then listen */
  | { to: "asked" }
  | { to: "intro" }
  | { to: "money" }
  | { to: "card"; i: number }
  | { to: "ask"; qIndex: number; prev?: Question }
  /** after the officer explained in person: the first fact left, with its explanation first */
  | { to: "retryAsk" }
  | { to: "nextQuestion" }

export type Outcome = "sealed" | "handback" | "incomplete"

export type HeardEvent = { type: "heard"; alts: string[]; error?: string; via: Via; clip: string | null; auto: boolean }

export type Event =
  // the officer
  | { type: "setLoan"; loan: Loan }
  | { type: "resetLoan" }
  | { type: "setOfficerLang"; lang: Lang }
  | { type: "setHandsFree"; on: boolean }
  | { type: "setFastVoice"; on: boolean }
  | { type: "setVoiceEngine"; engine: "natural" | "phone" }
  | { type: "setSpeaker"; speaker: string }
  | { type: "setRecordAudio"; on: boolean }
  | { type: "toggleKeyboard" }
  | { type: "voiceChecked"; issue: VoiceIssue | null }
  | { type: "sayToOfficer"; text: string }
  | { type: "previewVoice" }
  | { type: "dictated"; alts: string[]; error?: string }
  | { type: "begin" }
  | { type: "micOpened"; ok: boolean }
  | { type: "restart" }
  | { type: "officerStepsAway" }
  | { type: "officerRetry" }
  // her
  | { type: "setLang"; lang: Lang }
  | { type: "borrowerStart" }
  | { type: "consent"; yes: boolean }
  | { type: "moneySet"; value: number | null }
  | { type: "moneyConfirm"; yes: boolean }
  | { type: "showCard"; i: number }
  | { type: "nextCard" }
  | { type: "prevCard" }
  | { type: "repeatCard" }
  | { type: "confirmTap"; yes: boolean }
  | { type: "picture"; choice: number | boolean }
  | { type: "notSure" }
  | { type: "example" }
  | { type: "needHelp" }
  | { type: "askSamjha"; q: string | Intent }
  | { type: "replayDone" }
  // the voice
  | { type: "micDown"; issue: VoiceIssue | null }
  | HeardEvent
  | { type: "spoke"; scene: number; next: Next }
  // the record and the lender's server
  | { type: "sealed"; scene: number; record: SealedRecord; hash: string }
  | { type: "sending"; id: string }
  | { type: "synced"; id: string; reply: SignedReply | null }

export type Effect =
  /** stop whatever is being said, and any listening Samjha started on its own */
  | { kind: "hush" }
  /** say a line; once said, and only if scene is still current, send { type: "spoke", scene, next } */
  | { kind: "say"; text: string; lang: Lang; scene: number; next?: Next }
  /** hands-free: start listening on its own, shortly, if scene is still current and nothing is listening */
  | { kind: "listen"; scene: number }
  /** she or the officer pressed the mic: listen now */
  | { kind: "listenNow" }
  /** drop any listening session at once */
  | { kind: "stopListening" }
  /** open a recording microphone; send { type: "micOpened", ok: false } if it can't be opened */
  | { kind: "openMic" }
  | { kind: "voiceRate"; rate: number }
  | { kind: "voicePrefs"; prefs: { engine?: "natural" | "phone"; speaker?: string } }
  /** check again what the voice can do here; send { type: "voiceChecked", issue } */
  | { kind: "refreshVoice" }
  /** keep the officer's settings on this device */
  | { kind: "save" }
  /** fingerprint the KFS, build the record (recordOf), hash it; send { type: "sealed", scene, record, hash } */
  | { kind: "seal"; scene: number }
  /** keep the sealed record on this device */
  | { kind: "keep"; record: SealedRecord; hash: string }
  /** send this session to the lender (payloadOf(from, …)); send "sending", then { type: "synced", id, reply } */
  | { kind: "post"; outcome: Outcome; from: FlowState }
  /** the recordings of a session that ended are let go */
  | { kind: "revoke"; urls: string[] }

/** The officer's settings, as this device keeps them. "voice" is the officer's pick of speaker. */
export type Saved = { loan: Loan; officerLang: Lang; handsFree: boolean; fastVoice: boolean; lang: Lang; voiceEngine: "natural" | "phone"; voice: string }

export const FAST = 1.18

export const clipKey = (fact: FactId, attempt: number) => `${fact}:${attempt}`

const freshFacts = (): Record<FactId, FactRecord> =>
  Object.fromEntries(FACTS.map((f) => [f, { fact: f, status: "pending", tries: 0, attempts: [] }])) as unknown as Record<FactId, FactRecord>

/** Everything that belongs to one borrower's session (the officer's settings stay, and so does the scene count). */
const session = (env: Pick<Env, "now" | "uuid">) => ({
  phase: "officer" as Phase,
  consent: null,
  consentAt: null,
  sessionId: env.uuid(),
  signed: null,
  sync: "idle" as const,
  asked: [] as Intent[],
  answer: null,
  explainIndex: 0,
  disclosed: [] as FactId[],
  order: [...FACTS],
  revisit: [] as FactId[],
  qIndex: 0,
  q: null,
  heardValue: null,
  heardText: "",
  facts: freshFacts(),
  hearFails: 0,
  retry: false,
  started: env.now,
  record: null,
  sealHash: null,
  clips: {},
  lastOk: null,
  money: { step: "income" as const, income: null, otherEmi: null, heard: null },
  checks: { trap: null, notSure: 0, officerAway: false } as FlowState["checks"],
})

export function initialState(saved: Partial<Saved>, env: Env, voice: { issue: VoiceIssue | null; speaker: string }): FlowState {
  const loan = saved.loan ?? DEMO_LOAN
  return {
    ...session(env),
    lang: saved.lang ?? "hi",
    loan,
    t: terms(loan),
    officerLang: saved.officerLang ?? "hi",
    handsFree: saved.handsFree ?? true,
    fastVoice: saved.fastVoice ?? false,
    voiceEngine: saved.voiceEngine ?? "natural",
    speaker: saved.voice ?? voice.speaker,
    dictation: null,
    recordAudio: !env.android,
    micDenied: false,
    voiceIssue: voice.issue,
    showKeyboard: !env.canListen,
    scene: 0,
    silences: 0,
    askedAt: 0,
    pending: { via: "voice", clip: null },
    roundStart: {},
    keys: { total: true, earlyPayoff: false },
    qSeq: 0,
  }
}

export function step(state: FlowState, ev: Event, env: Env): { state: FlowState; effects: Effect[] } {
  const tx = new Tx(state, env)
  tx.handle(ev)
  return { state: tx.s, effects: tx.effects }
}

// ---------------- what the browser (or anything else running a session) reads ----------------

export const answerModeOf = (s: FlowState, canListen: boolean): AnswerMode => (s.consent?.voice === false || !canListen ? "tap" : s.handsFree ? "hands" : "hold")

/** Her instalment in her own money: a day's share, what is left for the home, and the RBI half-of-income line. */
export function affordLineOf(s: FlowState) {
  const t = s.t
  const m = s.money
  const a = affordability(t.emi, m.income, m.otherEmi)
  const L = CHECK_LINES[s.lang]
  const parts = [L.perDay(t.emi, a.perDay)]
  if (a.left !== null) parts.push(L.left(a.left))
  if (a.level === "over") parts.push(L.over)
  else if (a.level === "tight") parts.push(L.tight)
  return parts.join(" ")
}

/** "Give me an example": a worked example from her own loan's numbers. */
export function exampleOf(s: FlowState, f: FactId) {
  const t = s.t
  if (f === "total") return totalSteps(s.lang, t.emi, t.months).join(" ")
  if (f === "inHand" && t.processingFee > 0) return MEANING[s.lang].feeWhy(t.processingFee, t.amount, t.inHand)
  if (f === "lateFee") return lateSteps(s.lang, t.lateFee).join(" ")
  const { before, after } = payoffMonths(t)
  return PACKS[s.lang].facts(t)[f].re({ n: 2, month: before[Math.floor(before.length / 2)] ?? after[0] })
}

/** What the lender sees of the checks: shares and levels, never her income. */
export function checksOf(s: FlowState): ChecksPayload {
  const a = affordability(s.t.emi, s.money.income, s.money.otherEmi)
  return {
    ...s.checks,
    afford: { level: a.level, share: a.share, otherLoans: s.money.otherEmi === null ? null : s.money.otherEmi > 0 },
    aprGap: aprGap(s.t.printedApr, s.t.apr),
  }
}

/**
  How to listen, decided when listening starts. The officer's dictation is heard in the officer's
  language. On an explanation card a few quiet seconds mean "go on"; a question gets longer to
  think. Her voice is kept only with her yes, and only for her answers.
*/
export function listenPlan(s: FlowState, micOpen: boolean) {
  const officer = s.phase === "officer"
  return {
    officer,
    lang: officer ? s.officerLang : s.lang,
    record: !officer && s.consent?.keepAudio === true && micOpen && ["ask", "pictures", "confirm", "reexplain"].includes(s.phase),
    quietMs: s.phase === "explain" ? 4500 : 8000,
  }
}

/** The sealed record of this session, given the KFS fingerprint. */
export function recordOf(s: FlowState, kfs: string, now: number): SealedRecord {
  return buildRecord(
    s.lang,
    s.started,
    s.facts,
    s.loan,
    s.consent ?? { voice: true, keepAudio: false },
    { sid: s.sessionId, kfs, consentAt: s.consentAt ? Date.parse(s.consentAt) : null, disclosed: s.disclosed },
    now,
  )
}

/** What the lender's server is sent about this session: sealed ones come back signed, with her reward. */
export function payloadOf(s: FlowState, outcome: Outcome, kfs: string, ended: number, voice: "sarvam" | "browser"): SessionPayload {
  const facts = FACTS.map((f) => {
    const r = s.facts[f]
    const accepted = [...r.attempts].reverse().find((a) => a.ok)
    return {
      f,
      tries: r.tries,
      firstTry: r.attempts[0]?.ok === true && !r.helped,
      passed: r.status === "passed",
      grade: r.status === "passed" ? (accepted?.grade === "approx" ? ("approx" as const) : ("exact" as const)) : null,
      grades: r.attempts.map((a) => (a.ok ? (a.grade === "approx" ? ("approx" as const) : ("exact" as const)) : ("incorrect" as const))),
      disclosed: s.disclosed.includes(f),
      unclear: r.unclear ?? 0,
      askedOfficer: !!r.askedOfficer,
      helped: !!r.helped,
      ms: r.attempts.map((a) => a.ms),
      via: r.attempts.map((a) => a.via),
    }
  })
  return {
    id: s.sessionId,
    loanId: s.loan.id,
    lender: s.loan.lender,
    officer: s.loan.officer,
    branch: (s.loan.borrower.place || "").split(",")[0].trim(),
    borrower: firstNameOf(s.loan.borrower.name),
    lang: s.lang,
    voice,
    consentVoice: s.consent?.voice !== false,
    keepAudio: s.consent?.keepAudio === true,
    consentAt: s.consentAt,
    kfs,
    outcome,
    started: s.started,
    ended,
    facts,
    asked: s.asked,
    checks: checksOf(s),
    ...(outcome === "sealed" && s.record && s.sealHash ? { record: s.record, hash: s.sealHash } : {}),
  }
}

// ---------------- one step: the rules ----------------

/** One event's worth of work: a scratch copy of the state, and the effects asked for, in order. */
class Tx {
  effects: Effect[] = []
  s: FlowState
  private env: Env

  constructor(s: FlowState, env: Env) {
    this.s = s
    this.env = env
  }

  private patch(p: Partial<FlowState>) {
    this.s = { ...this.s, ...p }
  }
  private do(e: Effect) {
    this.effects.push(e)
  }
  private get pack() {
    return PACKS[this.s.lang]
  }
  /** the five facts, in her language, with this loan's numbers */
  private get fx() {
    return this.pack.facts(this.s.t)
  }
  private get name() {
    return this.pack.name(herName(this.s.loan.borrower.name, this.s.lang))
  }
  private get answerMode() {
    return answerModeOf(this.s, this.env.canListen)
  }
  private get keepsAudio() {
    return this.s.recordAudio && this.env.micOpen
  }
  private get L() {
    return CHECK_LINES[this.s.lang]
  }
  /** Something new starts: whatever was being said stops, and so does listening Samjha started on its own. */
  private newScene() {
    this.do({ kind: "hush" })
    this.patch({ scene: this.s.scene + 1 })
    return this.s.scene
  }
  /** Say a line; once it is said, and only if nothing new has started since, go on to next. */
  private speak(text: string, id: number, next?: Next, lang: Lang = this.s.lang) {
    this.do({ kind: "say", text, lang, scene: id, next })
  }
  private save() {
    this.do({ kind: "save" })
  }
  private post(outcome: Outcome) {
    this.do({ kind: "post", outcome, from: this.s })
  }
  private questionText(q: Question) {
    if (q.fact === "total") {
      const m = MEANING[this.s.lang]
      return (q.variant === 0 ? m.totalMore(this.s.t.amount) : m.totalOnly(this.s.t.amount)) + " " + this.pack.say.yesNoOnly
    }
    const list = this.fx[q.fact].ask({ n: q.n, month: q.month })
    return list[q.variant % list.length]
  }

  handle(ev: Event) {
    switch (ev.type) {
      case "setLoan":
        return this.setLoan(ev.loan)
      case "resetLoan":
        this.patch({ dictation: null })
        return this.setLoan(DEMO_LOAN)
      case "setOfficerLang":
        this.patch({ officerLang: ev.lang })
        return this.save()
      case "setHandsFree":
        this.patch({ handsFree: ev.on })
        return this.save()
      case "setFastVoice":
        this.do({ kind: "voiceRate", rate: ev.on ? FAST : 1 })
        this.patch({ fastVoice: ev.on })
        return this.save()
      case "setVoiceEngine":
        this.do({ kind: "voicePrefs", prefs: { engine: ev.engine } })
        this.patch({ voiceEngine: ev.engine })
        this.do({ kind: "refreshVoice" })
        return this.save()
      case "setSpeaker":
        this.do({ kind: "voicePrefs", prefs: { speaker: ev.speaker } })
        this.patch({ speaker: ev.speaker })
        return this.save()
      case "setRecordAudio":
        return this.patch({ recordAudio: ev.on })
      case "toggleKeyboard":
        return this.patch({ showKeyboard: !this.s.showKeyboard })
      case "voiceChecked":
        // once we know whether the natural voice is available, re-check what the mic can do here
        return this.patch({ voiceIssue: ev.issue, showKeyboard: ev.issue ? true : this.s.showKeyboard && this.s.phase !== "officer" })
      case "sayToOfficer": {
        // Samjha talks to the loan agent, in the language the agent reads the loan paper in
        const id = this.newScene()
        return this.speak(ev.text, id, undefined, this.s.officerLang)
      }
      case "previewVoice": {
        // let the officer hear the chosen voice
        const id = this.newScene()
        return this.speak(SAKHI[this.s.lang].intro(this.name).split(/(?<=[।.!?])\s+/)[0], id)
      }
      case "dictated":
        return this.applyDictation(ev.alts, ev.error)
      case "begin":
        return this.beginSession()
      case "micOpened":
        if (!ev.ok) this.patch({ recordAudio: false })
        return
      case "restart":
        return this.restart()
      case "officerStepsAway":
        // the officer hands over and steps back, so her answers are her own. Recorded for the lender
        if (this.s.phase === "handover") this.patch({ checks: { ...this.s.checks, officerAway: true } })
        return
      case "officerRetry":
        return this.officerRetry()
      case "setLang":
        return this.setLang(ev.lang)
      case "borrowerStart":
        return this.s.retry ? this.runRetry() : this.runConsent()
      case "consent":
        return this.consentAnswer(ev.yes)
      case "moneySet":
        return this.moneySet(ev.value)
      case "moneyConfirm":
        return this.moneyConfirm(ev.yes)
      case "showCard":
        return this.showCard(ev.i)
      case "nextCard":
        return this.nextCard()
      case "prevCard":
        if (this.s.phase === "explain" && this.s.explainIndex > 0) this.showCard(this.s.explainIndex - 1)
        return
      case "repeatCard":
        return this.repeatCard()
      case "confirmTap":
        return this.confirmTap(ev.yes)
      case "picture":
        return this.pickPicture(ev.choice)
      case "notSure":
        // the "not sure" picture
        if (["ask", "pictures"].includes(this.s.phase)) this.notSure()
        return
      case "example":
        return this.example()
      case "needHelp":
        return this.needHelp()
      case "askSamjha":
        return this.askSamjha(ev.q)
      case "replayDone": {
        if (this.s.phase !== "sealed") return
        const id = this.newScene()
        return this.speak(this.pack.say.allDone(this.name), id)
      }
      case "micDown":
        return this.micDown(ev.issue)
      case "heard":
        return this.onHeard(ev)
      case "spoke":
        if (ev.scene === this.s.scene) this.after(ev.next)
        return
      case "sealed":
        return this.sealed(ev.scene, ev.record, ev.hash)
      case "sending":
        if (ev.id === this.s.sessionId) this.patch({ sync: "sending" })
        return
      case "synced":
        return this.synced(ev.id, ev.reply)
    }
  }

  /** A line was said and nothing new started since: go on. */
  private after(n: Next) {
    switch (n.to) {
      case "listen":
        return this.autoListen()
      case "asked":
        this.patch({ askedAt: this.env.perf })
        return this.autoListen()
      case "intro":
        return this.runIntro()
      case "money":
        return this.runMoney("income")
      case "card":
        return this.showCard(n.i)
      case "ask":
        return this.ask(n.qIndex, n.prev)
      case "retryAsk":
        return this.ask(0, undefined, this.fx[this.s.order[0]].explain)
      case "nextQuestion":
        return this.nextQuestion()
    }
  }

  // ---------------- officer ----------------

  private setLoan(loan: Loan) {
    this.patch({ loan, t: terms(loan) })
    this.save()
  }

  private setLang(lang: Lang) {
    if (lang === this.s.lang) return
    this.patch({ lang })
    this.save()
    const p = this.s.phase
    if (p === "explain") this.showCard(this.s.explainIndex)
    else if (p === "consent") this.runConsent()
    else if (p === "money") this.runMoney(this.s.money.step)
    else if (p === "ask" || p === "pictures") this.reAsk()
    else if (p === "confirm" && this.s.heardValue !== null) this.confirm(this.s.heardValue, this.s.heardText, this.s.pending.via, this.s.pending.clip)
  }

  /** The officer read the KFS aloud: fill in every field we could hear, keep the rest. */
  private applyDictation(alts: string[], error?: string) {
    const issue = issueFromError(error)
    if (issue) {
      this.patch({ voiceIssue: issue, micDenied: issue === "denied" })
      return
    }
    const best = bestDictation(alts, this.s.officerLang)
    const fields = best ? (Object.keys(best.fields) as Field[]) : []
    if (best && fields.length) this.setLoan(applyDictated(this.s.loan, best.fields))
    this.patch({ dictation: { text: best?.text ?? "", fields }, voiceIssue: alts.length ? null : this.s.voiceIssue })
  }

  private beginSession() {
    if (loanProblems(this.s.loan).length) return
    this.newScene()
    const keys = meaningKeys(this.s.t, this.env.rnd)
    this.patch({ ...session(this.env), started: this.env.now, order: shuffle(FACTS, this.env.rnd), phase: "handover", roundStart: {}, keys })
    if (this.s.recordAudio && !this.env.android) this.do({ kind: "openMic" })
  }

  private restart() {
    // she had started and it stopped partway: the lender sees an incomplete session, never a completed one
    const ph = this.s.phase
    if (this.s.consent && !["officer", "handover", "sealed", "handback"].includes(ph)) this.post("incomplete")
    this.newScene()
    this.do({ kind: "stopListening" })
    this.do({ kind: "revoke", urls: Object.values(this.s.clips) })
    this.patch({ ...session(this.env) })
  }

  // ---------------- borrower: consent and explanation ----------------

  private runConsent() {
    const id = this.newScene()
    this.patch({ silences: 0, phase: "consent" })
    this.speak(this.pack.say.consent(this.keepsAudio), id, { to: "listen" })
  }

  private consentAnswer(yes: boolean) {
    if (this.s.phase !== "consent") return
    this.patch({ consent: { voice: yes, keepAudio: yes && this.keepsAudio }, consentAt: new Date(this.env.now).toISOString() })
    if (yes) this.runIntro()
    else this.declined()
  }

  private declined() {
    const id = this.newScene()
    this.speak(this.pack.say.consentNo, id, { to: "intro" })
  }

  private runIntro() {
    const id = this.newScene()
    this.patch({ phase: "intro" })
    this.speak(SAKHI[this.s.lang].intro(this.name), id, { to: "money" })
  }

  // ---------------- borrower: her household's money ----------------

  /** Two questions in her own money, before any loan term: what the home earns, what it already pays. Both can be skipped. */
  private runMoney(step: "income" | "other") {
    const id = this.newScene()
    this.patch({ silences: 0, phase: "money", money: { ...this.s.money, step, heard: null } })
    this.speak(step === "income" ? this.L.incomeAsk : this.L.otherAsk, id, { to: "listen" })
  }

  private moneyHeard(n: number) {
    const id = this.newScene()
    this.patch({ silences: 0, money: { ...this.s.money, heard: n } })
    this.speak(this.L.moneyHeard(n), id, { to: "listen" })
  }

  /** A picture tapped, "skip", or a heard amount she confirmed. null = she chose not to say. */
  private moneySet(v: number | null) {
    if (this.s.phase !== "money") return
    const m = this.s.money
    if (m.step === "income") {
      this.patch({ money: { ...m, income: v, heard: null } })
      if (v === null) this.moneyDone(true)
      else this.runMoney("other")
    } else {
      this.patch({ money: { ...m, otherEmi: v, heard: null } })
      this.moneyDone(false)
    }
  }

  private moneyConfirm(yes: boolean) {
    const n = this.s.money.heard
    if (this.s.phase !== "money" || n === null) return
    if (yes) this.moneySet(n)
    else this.runMoney(this.s.money.step)
  }

  private moneyDone(skipped: boolean) {
    const id = this.newScene()
    if (skipped) this.speak(this.L.moneySkip, id, { to: "card", i: 0 })
    else this.showCard(0)
  }

  private moneyAnswer(alts: string[], auto: boolean) {
    const m = this.s.money
    if (!alts.length) {
      if (!auto) return
      const silences = this.s.silences + 1
      this.patch({ silences })
      // the pictures are on screen; after one gentle repeat, wait for a tap
      if (silences < 2) this.prompt(m.heard !== null ? this.L.moneyHeard(m.heard) : m.step === "income" ? this.L.incomeAsk : this.L.otherAsk)
      return
    }
    const c = command(alts[0])
    if (c?.cmd === "switchLang" && c.lang) return this.setLang(c.lang)
    if (c?.cmd === "repeat") return this.runMoney(m.step)
    const skip = alts.some((a) => SKIP_WORDS.some((w) => normText(a).includes(normText(w)))) || alts.some(saysDontKnow)
    const hit = pickFromAlternatives(alts, this.s.lang, [])
    const yn = alts.map(yesNo).find((v) => v !== null) ?? null
    if (m.heard !== null) {
      if (hit && hit.value !== m.heard) return this.moneyHeard(hit.value)
      if (yn === true || (hit && hit.value === m.heard)) return this.moneySet(m.heard)
      if (yn === false) return this.runMoney(m.step)
      return this.prompt(this.pack.say.yesNoOnly)
    }
    if (hit && hit.value > 0) return this.moneyHeard(hit.value)
    if (m.step === "other" && (yn === false || (hit && hit.value === 0))) return this.moneySet(0)
    if (skip) return this.moneySet(null)
    this.prompt(m.step === "income" ? this.L.incomeAsk : this.L.otherAsk)
  }

  private showCard(i: number) {
    const id = this.newScene()
    const f = FACTS[i]
    this.patch({ phase: "explain", explainIndex: i, disclosed: this.s.disclosed.includes(f) ? this.s.disclosed : [...this.s.disclosed, f] })
    this.speak(this.cardLine(f) + (i === 0 ? " " + this.pack.say.hint : ""), id, { to: "listen" })
  }

  /**
    The spoken explanation of a card: the language pack's line, in money she can picture. The
    monthly card adds her own money (a day's share, what is left); the total card says the loan's
    cost in rupees, and if the APR printed on the paper doesn't match, that the officer must check
    it before she signs. She never hears the percentage itself.
  */
  private cardLine(f: FactId) {
    const t = this.s.t
    if (f === "total") return this.fx[f].explain + (aprGap(t.printedApr, t.apr) ? " " + this.L.aprGap : "")
    if (f === "monthly") return this.fx[f].explain + " " + affordLineOf(this.s)
    return this.fx[f].explain
  }

  private nextCard() {
    if (this.s.phase === "intro") return this.runMoney("income")
    if (this.s.phase !== "explain") return
    if (this.s.explainIndex < FACTS.length - 1) this.showCard(this.s.explainIndex + 1)
    else this.teachIntro()
  }

  private repeatCard() {
    if (this.s.phase !== "explain") return
    this.noteRevisit(FACTS[this.s.explainIndex])
    this.showCard(this.s.explainIndex)
  }

  private teachIntro() {
    const id = this.newScene()
    this.patch({ phase: "teachIntro" })
    this.speak(this.pack.say.teachIntro(this.answerMode), id, { to: "ask", qIndex: 0 })
  }

  // ---------------- borrower: teach-back ----------------

  private noteRevisit(f: FactId) {
    if (!this.s.revisit.includes(f)) this.patch({ revisit: [...this.s.revisit, f] })
  }

  private ask(qIndex: number, prev?: Question, preface?: string) {
    const f = this.s.order[qIndex]
    // a yes-or-no question is first asked with this session's chosen answer; a retry keeps it
    const want = prev ? undefined : f === "total" || f === "earlyPayoff" ? this.s.keys[f] : undefined
    const qSeq = this.s.qSeq + 1
    const q = makeQuestion(f, this.s.t, this.env.rnd, prev, want, `${f}-${qSeq}`)
    // adaptive: a fact she asked to hear again gets a worked example from her own loan before its first question
    if (!prev && this.s.revisit.includes(q.fact)) preface = [preface, exampleOf(this.s, q.fact)].filter(Boolean).join(" ")
    this.patch({ qIndex, qSeq })
    this.askQ(q, preface)
  }

  private askQ(q: Question, preface?: string) {
    const id = this.newScene()
    this.patch({ silences: 0, phase: this.answerMode === "tap" ? "pictures" : "ask", q, hearFails: 0, heardValue: null, heardText: "", lastOk: null, askedAt: this.env.perf })
    this.speak((preface ? preface + " " : "") + this.questionText(q), id, { to: "asked" })
  }

  private reAsk() {
    const q = this.s.q
    if (!q) return
    const id = this.newScene()
    if (this.s.phase !== "pictures") this.patch({ phase: "ask" })
    this.speak(this.questionText(q), id, { to: "listen" })
  }

  /** Say one line and, hands-free, listen again. */
  private prompt(line: string) {
    const id = this.newScene()
    this.speak(line, id, { to: "listen" })
  }

  /** Her answer couldn't be made out: a speech problem, counted apart from her understanding. */
  private markUnclear() {
    const q = this.s.q
    if (!q) return
    const r = this.s.facts[q.fact]
    this.patch({ facts: { ...this.s.facts, [q.fact]: { ...r, unclear: (r.unclear ?? 0) + 1 } } })
  }

  private notHeard(line: string) {
    const fails = this.s.hearFails + 1
    this.markUnclear()
    this.patch({ hearFails: fails })
    if (fails >= 2) return this.pictures("mic")
    this.prompt(line)
  }

  /** Hands-free and she said nothing: one gentle prompt, then the pictures (or the buttons). */
  private silence() {
    const phase = this.s.phase
    const silences = this.s.silences + 1
    this.patch({ silences })
    if (phase === "pictures") return
    if (silences >= 2) {
      if (phase === "ask" || phase === "reexplain") this.pictures("quiet")
      return
    }
    this.prompt(phase === "ask" || phase === "reexplain" ? this.pack.say.waiting : this.pack.say.yesNoOnly)
  }

  private pictures(reason: "mic" | "quiet" = "mic") {
    const id = this.newScene()
    this.patch({ phase: "pictures" })
    this.speak(reason === "mic" ? this.pack.say.pictures : this.pack.say.tapInstead, id, { to: "listen" })
  }

  private confirm(value: number, text: string, via: Via, clip: string | null) {
    const id = this.newScene()
    this.patch({ pending: { via, clip }, silences: 0, phase: "confirm", heardValue: value, heardText: text })
    this.speak(this.pack.say.confirm(value), id, { to: "listen" })
  }

  private confirmTap(yes: boolean) {
    if (this.s.phase !== "confirm" || this.s.heardValue === null) return
    if (yes) this.evaluate(this.s.heardValue, this.s.heardText, this.s.pending.via, this.s.pending.clip)
    else this.sayAgain()
  }

  private sayAgain() {
    this.markUnclear()
    this.patch({ phase: "ask", heardValue: null, silences: 0 })
    this.prompt(this.pack.say.sayAgain)
  }

  private pickPicture(choice: number | boolean) {
    if (this.s.phase !== "pictures") return
    this.evaluate(choice, typeof choice === "number" ? String(choice) : choice ? this.pack.ui.yes : this.pack.ui.no, "picture", null)
  }

  private evaluate(value: number | boolean, heard: string, via: Via, clip: string | null) {
    const s = this.s
    const q = s.q
    if (!q) return
    const grade = this.gradeOf(q, value)
    // nothing clear was heard: ask again, it never counts against her
    if (grade === "ambiguous") return this.notHeard(this.pack.say.louder)
    const ok = understood(grade)
    const prev = s.facts[q.fact]
    const attempt: Attempt = { q: q.id, heard, value, ok, grade, via, at: this.env.now - s.started, ms: Math.round(this.env.perf - s.askedAt) }
    const rec: FactRecord = { ...prev, tries: prev.tries + 1, attempts: [...prev.attempts, attempt] }
    const roundTries = rec.tries - (s.roundStart[q.fact] ?? 0)
    // two tries a round, then the officer explains in person: no endless loop
    rec.status = factStatus(grade, roundTries)
    let checks = s.checks
    // her first answer to the question whose answer is "no": a "yes" there is agreeing without
    // following, the same thing a wrong statement on purpose would catch, at no extra question
    if (q.kind === "yesno" && q.expected === false && prev.attempts.length === 0 && !checks.trap) checks = { ...checks, trap: { fact: q.fact, agreed: value === true } }
    const clips = clip ? { ...s.clips, [clipKey(q.fact, rec.attempts.length - 1)]: clip } : s.clips
    const id = this.newScene()
    this.patch({ facts: { ...s.facts, [q.fact]: rec }, clips, checks, lastOk: ok, phase: ok ? "correct" : "reexplain" })
    const p = this.pack
    if (ok) {
      // close counts as understood, but she always hears the exact amount
      const line = grade === "approx" && typeof value === "number" ? SAKHI[s.lang].approx(value, q.expected as number) : p.say.correct[Math.floor(this.env.rnd() * p.say.correct.length)]
      this.speak(line, id, { to: "nextQuestion" })
    } else if (rec.status === "help") {
      // a second miss: the same idea told a third time won't help her, so the officer explains it in person
      this.speak(SAKHI[s.lang].officerNoted, id, { to: "nextQuestion" })
    } else {
      // a different way of saying it, with the sums done for her
      this.speak(p.say.wrong + " " + this.simpler(q), id, { to: "ask", qIndex: s.qIndex, prev: q })
    }
  }

  /**
    "I don't know" is a good answer, not a wrong one: she is thanked and told a simpler way, once.
    Saying it again means telling it again won't help: the officer explains it in person, and she
    moves on. Never counted as a wrong answer.
  */
  private notSure() {
    const q = this.s.q
    if (!q) return
    const prev = this.s.facts[q.fact]
    const unsure = (prev.unsure ?? 0) + 1
    const checks = { ...this.s.checks, notSure: this.s.checks.notSure + 1 }
    const id = this.newScene()
    if (unsure >= 2) {
      this.patch({ checks, facts: { ...this.s.facts, [q.fact]: { ...prev, unsure, status: "help" } }, phase: "reexplain", lastOk: false })
      this.speak(SAKHI[this.s.lang].officerNoted, id, { to: "nextQuestion" })
      return
    }
    this.patch({ checks, facts: { ...this.s.facts, [q.fact]: { ...prev, unsure } } })
    if (this.s.phase === "reexplain" || this.s.phase === "confirm") this.patch({ phase: "ask" })
    this.speak(this.L.notSure + " " + this.simpler(q) + " " + this.questionText(q), id, { to: "asked" })
  }

  private gradeOf(q: Question, value: number | boolean | null): Grade {
    return gradeQuestion(q, value, this.s.t)
  }

  /** The second way of explaining a fact: the total added up in groups, the rest in plain words. */
  private simpler(q: Question) {
    const t = this.s.t
    if (q.fact === "total") return totalSteps(this.s.lang, t.emi, t.months).join(" ")
    return this.fx[q.fact].re({ n: q.n, month: q.month })
  }

  private example() {
    const ph = this.s.phase
    if (ph === "explain") {
      const id = this.newScene()
      const f = FACTS[this.s.explainIndex]
      this.noteRevisit(f)
      this.speak(exampleOf(this.s, f), id, { to: "listen" })
      return
    }
    const q = this.s.q
    if (q && (ph === "ask" || ph === "pictures" || ph === "reexplain")) {
      const id = this.newScene()
      if (ph === "reexplain") this.patch({ phase: "ask" })
      this.speak(exampleOf(this.s, q.fact) + " " + this.questionText(q), id, { to: "listen" })
    }
  }

  /** She asks for the officer: noted, never counted as wrong, and she moves on. */
  private needHelp() {
    const q = this.s.q
    if (!q || !["ask", "pictures", "confirm", "reexplain"].includes(this.s.phase)) return
    const prev = this.s.facts[q.fact]
    const id = this.newScene()
    this.patch({ facts: { ...this.s.facts, [q.fact]: { ...prev, status: "help", askedOfficer: true } }, phase: "reexplain", lastOk: false })
    this.speak(SAKHI[this.s.lang].officerNoted, id, { to: "nextQuestion" })
  }

  private nextQuestion() {
    if (this.s.qIndex + 1 < this.s.order.length) this.ask(this.s.qIndex + 1)
    else this.finish()
  }

  private finish() {
    const id = this.newScene()
    const all = FACTS.every((f) => this.s.facts[f].status === "passed")
    if (!all) {
      this.patch({ phase: "handback" })
      this.post("handback")
      this.speak(this.pack.say.handback, id)
      return
    }
    this.do({ kind: "seal", scene: id })
  }

  private sealed(scene: number, record: SealedRecord, hash: string) {
    if (scene !== this.s.scene) return
    this.patch({ phase: "sealed", record, sealHash: hash })
    this.do({ kind: "keep", record, hash })
    this.post("sealed")
    this.speak(this.pack.say.allDone(this.name) + " " + EXTRA[this.s.lang].askPrompt, scene, { to: "listen" })
  }

  private synced(id: string, reply: SignedReply | null) {
    if (this.s.sessionId !== id) return
    if (reply?.signed && reply.signature) this.patch({ sync: "sent", signed: { signature: reply.signature, signedAt: reply.signedAt ?? this.env.now, voucher: reply.voucher } })
    else this.patch({ sync: reply ? "sent" : "queued" })
  }

  /** "Ask Samjha": answer from her own loan's numbers only. */
  private askSamjha(textOrIntent: string | Intent) {
    const intent = (INTENTS as string[]).includes(textOrIntent) ? (textOrIntent as Intent) : matchIntent(textOrIntent)
    const text = answerFor(intent, this.s.lang, this.s.t)
    this.patch({ answer: { intent, text }, asked: intent && !this.s.asked.includes(intent) ? [...this.s.asked, intent] : this.s.asked })
    const id = this.newScene()
    this.speak(text, id)
    if (intent && this.s.phase === "sealed") this.post("sealed")
  }

  /** Officer explained in person; give the phone back for just the facts that are left. */
  private officerRetry() {
    const left = FACTS.filter((f) => this.s.facts[f].status !== "passed")
    const facts = { ...this.s.facts }
    const roundStart = { ...this.s.roundStart }
    for (const f of left) {
      facts[f] = { ...facts[f], status: "pending", helped: true, unsure: 0 }
      roundStart[f] = facts[f].tries
    }
    this.newScene()
    this.patch({ facts, order: left, retry: true, phase: "handover", roundStart })
  }

  private runRetry() {
    const id = this.newScene()
    this.patch({ phase: "teachIntro" })
    this.speak(this.pack.say.retryIntro, id, { to: "retryAsk" })
  }

  // ---------------- the microphone ----------------

  /** Hands-free: once Samjha has finished speaking, listen on our own. */
  private autoListen() {
    if (!this.s.handsFree || this.s.phase === "officer") return
    if (this.s.consent?.voice === false || this.s.voiceIssue || !this.env.canListen) return
    this.do({ kind: "listen", scene: this.s.scene })
  }

  /** A press on the mic when nothing is listening. */
  private micDown(issue: VoiceIssue | null) {
    const officer = this.s.phase === "officer"
    if (!this.env.canListen) {
      // voice can't work in this browser: say why, and let her answer with pictures instead
      this.patch({ voiceIssue: issue, showKeyboard: true })
      if (!officer && (this.s.phase === "ask" || this.s.phase === "reexplain")) this.pictures()
      return
    }
    if (!officer && this.s.consent?.voice === false) return
    this.newScene() // anything still waiting on speech is now stale
    this.do({ kind: "listenNow" })
  }

  private onHeard({ alts, error, via, clip, auto }: HeardEvent) {
    // a browser problem (Brave's blocked speech service, a blocked or busy mic) is never her being quiet
    const issue = issueFromError(error)
    if (issue) {
      this.patch({ voiceIssue: issue, micDenied: issue === "denied", showKeyboard: true })
      if (this.s.phase === "ask" || this.s.phase === "reexplain" || this.s.phase === "confirm") this.pictures()
      return
    }
    if (alts.length && this.s.voiceIssue) this.patch({ voiceIssue: null, micDenied: false })
    const quiet = !alts.length
    switch (this.s.phase) {
      case "consent": {
        if (quiet) return auto ? this.silence() : undefined
        const yn = alts.map(yesNo).find((v) => v !== null)
        if (typeof yn === "boolean") return this.consentAnswer(yn)
        return this.prompt(this.pack.say.yesNoOnly)
      }
      case "money":
        return this.moneyAnswer(alts, auto)
      case "intro":
      case "explain": {
        if (quiet) return auto && this.s.phase === "explain" ? this.nextCard() : undefined
        const c = command(alts[0])
        if (c?.cmd === "switchLang" && c.lang) return this.setLang(c.lang)
        if (c?.cmd === "next") return this.nextCard()
        if (c && this.s.phase === "explain") this.noteRevisit(FACTS[this.s.explainIndex])
        if (c?.cmd === "example" && this.s.phase === "explain") return this.example()
        if (c) return this.s.phase === "intro" ? this.runMoney("income") : this.repeatCard()
        return auto ? this.nextCard() : undefined
      }
      case "ask":
      case "pictures":
      case "reexplain":
        if (quiet && auto) return this.silence()
        return this.answer(alts, via, clip)
      case "confirm":
        if (quiet && auto) return this.silence()
        return this.confirmBySpeech(alts, via, clip)
      case "sealed":
        if (quiet) return // she didn't want to ask anything: that's fine
        return this.askSamjha(alts.join(" "))
    }
  }

  private answer(alts: string[], via: Via, clip: string | null) {
    const q = this.s.q
    if (!q) return
    if (this.s.phase === "reexplain") this.patch({ phase: "ask" })
    if (!alts.length) return this.notHeard(this.pack.say.louder)
    // "I don't know" is welcomed, never guessed around
    if (alts.some(saysDontKnow)) return this.notSure()
    const c = command(alts[0])
    if (c?.cmd === "switchLang" && c.lang) return this.setLang(c.lang)
    if (c?.cmd === "repeat") return this.reAsk()
    if (c?.cmd === "example") return this.example()
    // "I didn't understand" is the same as "not sure": a simpler way once, then the officer
    if (c?.cmd === "notUnderstood") return this.notSure()
    if (q.kind === "number") {
      const hit = pickFromAlternatives(alts, this.s.lang, q.exclude)
      if (!hit) return this.notHeard(this.pack.say.louder)
      // a right answer needs no "did you say…?"; a wrong-looking one is read back first,
      // so a number the recogniser misheard is never marked against her
      if (understood(this.gradeOf(q, hit.value)) || via === "typed") return this.evaluate(hit.value, hit.text, via, clip)
      return this.confirm(hit.value, hit.text, via, clip)
    }
    for (const a of alts) {
      const yn = yesNo(a)
      if (yn !== null) return this.evaluate(yn, a, via, clip)
    }
    return this.notHeard(this.pack.say.yesNoOnly)
  }

  private confirmBySpeech(alts: string[], via: Via, clip: string | null) {
    const q = this.s.q
    const heardValue = this.s.heardValue
    if (!q || heardValue === null || !alts.length) return
    const yn = alts.map(yesNo).find((v) => v !== null) ?? null
    const other = pickFromAlternatives(alts, this.s.lang, q.exclude)
    if (yn === true || (other && other.value === heardValue)) return this.evaluate(heardValue, this.s.heardText, this.s.pending.via, this.s.pending.clip)
    if (other && other.value !== heardValue) {
      if (understood(this.gradeOf(q, other.value))) return this.evaluate(other.value, other.text, via, clip ?? this.s.pending.clip)
      return this.confirm(other.value, other.text, via, clip ?? this.s.pending.clip)
    }
    if (yn === false) return this.sayAgain()
    this.prompt(this.pack.say.yesNoOnly)
  }
}
