/*
  The conductor. One borrower session, start to finish:

  officer (types or dictates the KFS) → handover → consent → intro → explain ×5
         → teach-back (ask → correct | confirm → correct | re-explain) ×5
         → sealed            (all five understood, in her own words)
         → handback → officer explains in person → retry only what's left → sealed

  Hands-free by default: after Samjha speaks, it listens on its own; pressing the mic while
  it listens turns that into push-to-talk. A few quiet seconds on an explanation card mean
  "go on"; silence on a question gets one gentle prompt, then the pictures.

  Rules it never breaks:
  - only fixed code decides right or wrong (questions.ts / numbers.ts), never a model
  - a mic that didn't hear her is never counted as her not understanding: a right answer
    goes straight through, a wrong-looking one is read back to her first
  - "I didn't understand" means explain again, not a wrong answer
  - no listening without her yes; if she says no, she answers with pictures
*/
import { useSyncExternalStore } from "react"
import { CHECK, DEMO_LOAN, FACTS, firstNameOf, loanProblems, terms, type FactId, type Loan, type Terms } from "@/lib/kfs"
import { LANGS, PACKS, herName } from "@/lib/i18n"
import { makeOwn, makeQuestion, makeRecheck, makeTrap, payoffMonths, type Question } from "@/lib/questions"
import { factStatus, gradeQuestion, understood, type Grade } from "@/lib/grade"
import { totalSteps, lateSteps } from "@/lib/numeracy"
import { normText, pickFromAlternatives, type Lang } from "@/lib/numbers"
import { command, saysDontKnow, yesNo } from "@/lib/intent"
import { applyDictated, bestDictation, type Field } from "@/lib/dictation"
import { buildRecord, canonical, kfsFingerprint, sha256, snapshot, type Attempt, type Consent, type FactRecord, type SealedRecord, type Via } from "@/lib/record"
import { abortListening, canListen, DEFAULT_SPEAKER, hush, listen, mic, say, setVoicePrefs, setVoiceRate, stopListening, usingNaturalVoice, voiceIssue, voiceStore, type Heard } from "@/voice/speech"
import { checkCloud } from "@/voice/cloud"
import { answerFor, matchIntent, EXTRA, type Intent } from "@/lib/ask"
import { flushOutbox, sendSession, type SessionPayload } from "@/lib/sync"
import { issueFromError, type VoiceIssue } from "@/voice/support"
import { shuffle } from "@/lib/utils"
import { MEANING, pct } from "@/lib/meaning"
import { SAKHI } from "@/lib/sakhi"
import { isAndroid } from "@/lib/device"
import { affordability, aprGap, ownFact, ownWords, pickTrap, type ChecksPayload } from "@/lib/checks"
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
  /** the checks that catch a "yes" without understanding */
  checks: Omit<ChecksPayload, "afford" | "aprGap">
  /** the extra questions after the five facts: her own words, a wrong statement, the same facts asked another way */
  extras: Question[]
  extraIndex: number
  inExtras: boolean
  extrasBuilt: boolean
}

const FAST = 1.18
/** an answer this fast (ms after the question ends), perfect and first time, is asked again later another way */
export const QUICK_MS = 1200
const SAVE_KEY = "samjha.officer.v2"

// "voice" is the officer's pick; the older "speaker" field only ever held the old default, so it is ignored
type Saved = { loan: Loan; officerLang: Lang; handsFree: boolean; fastVoice: boolean; lang: Lang; voiceEngine: "natural" | "phone"; voice: string }

function loadSaved(): Partial<Saved> {
  try {
    const o = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null")
    if (!o || typeof o !== "object") return {}
    const out: Partial<Saved> = {}
    if (o.loan && typeof o.loan.amount === "number")
      out.loan = { ...DEMO_LOAN, ...o.loan, borrower: { ...DEMO_LOAN.borrower, ...o.loan.borrower }, foreclosure: { ...DEMO_LOAN.foreclosure, ...o.loan.foreclosure } }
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

const freshFacts = (): Record<FactId, FactRecord> =>
  Object.fromEntries(FACTS.map((f) => [f, { fact: f, status: "pending", tries: 0, attempts: [] }])) as unknown as Record<FactId, FactRecord>

/** Everything that belongs to one borrower's session (the officer's settings stay). */
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `s-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)

const session = () => ({
  phase: "officer" as Phase,
  consent: null,
  consentAt: null,
  sessionId: newId(),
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
  started: Date.now(),
  record: null,
  sealHash: null,
  clips: {},
  lastOk: null,
  money: { step: "income" as const, income: null, otherEmi: null, heard: null },
  checks: { trap: null, recheck: [], own: [], notSure: 0, officerAway: false } as FlowState["checks"],
  extras: [] as Question[],
  extraIndex: 0,
  inExtras: false,
  extrasBuilt: false,
})

function initial(): FlowState {
  const saved = typeof localStorage === "undefined" ? {} : loadSaved()
  const loan = saved.loan ?? DEMO_LOAN
  if (saved.fastVoice) setVoiceRate(FAST)
  setVoicePrefs({ engine: saved.voiceEngine ?? "natural", speaker: saved.voice ?? DEFAULT_SPEAKER })
  return {
    ...session(),
    lang: saved.lang ?? "hi",
    loan,
    t: terms(loan),
    officerLang: saved.officerLang ?? "hi",
    handsFree: saved.handsFree ?? true,
    fastVoice: saved.fastVoice ?? false,
    voiceEngine: saved.voiceEngine ?? "natural",
    speaker: saved.voice ?? DEFAULT_SPEAKER,
    dictation: null,
    recordAudio: !isAndroid(),
    micDenied: false,
    voiceIssue: voiceIssue(),
    showKeyboard: !canListen(),
  }
}

export const clipKey = (fact: FactId, attempt: number) => `${fact}:${attempt}`

class Flow {
  private s: FlowState = initial()
  private subs = new Set<() => void>()
  private scene = 0
  private askedAt = 0
  private downAt = 0
  private listening = false
  /** the current listening session was started by Samjha, not by a press */
  private autoMode = false
  private pointerHeld = false
  private micSeq = 0
  private tapTimer = 0
  private autoTimer = 0
  private silences = 0
  private pending: { via: Via; clip: string | null } = { via: "voice", clip: null }
  private roundStart: Partial<Record<FactId, number>> = {}
  /** the last question asked about each fact, so a recheck asks it the other way */
  private lastQ: Partial<Record<FactId, Question>> = {}
  /** facts answered perfectly and instantly by voice: asked again later, another way */
  private quick = new Set<FactId>()

  get = () => this.s
  subscribe = (fn: () => void) => {
    this.subs.add(fn)
    return () => {
      this.subs.delete(fn)
    }
  }
  private patch(p: Partial<FlowState>) {
    this.s = { ...this.s, ...p }
    this.subs.forEach((f) => f())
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
  get answerMode(): AnswerMode {
    if (this.s.consent?.voice === false || !canListen()) return "tap"
    return this.s.handsFree ? "hands" : "hold"
  }
  private get keepsAudio() {
    return this.s.recordAudio && mic.stream !== null
  }
  private newScene() {
    hush()
    if (this.listening && this.autoMode) {
      // Samjha was listening on its own; whatever comes next replaces that
      this.micSeq++
      this.listening = false
      this.autoMode = false
      clearTimeout(this.autoTimer)
      abortListening()
    }
    return ++this.scene
  }
  private live(id: number) {
    return id === this.scene
  }
  private async speak(text: string, id: number) {
    const ok = await say(text, this.s.lang)
    return ok && this.live(id)
  }
  private get L() {
    return CHECK_LINES[this.s.lang]
  }
  private questionText(q: Question) {
    if (q.role === "trap") {
      const t = this.s.t
      const tr = this.L.trap
      const line = q.fact === "inHand" ? tr.inHand(t.amount) : q.fact === "monthly" ? tr.monthly(t.emi) : tr.lateFee(t.lateFee)
      return line + " " + this.pack.say.yesNoOnly
    }
    if (q.role === "own") return q.fact === "inHand" ? this.L.ownAsk.inHand : this.L.ownAsk.lateFee
    if (q.fact === "total") {
      const m = MEANING[this.s.lang]
      return (q.variant === 0 ? m.totalMore(this.s.t.amount) : m.totalOnly(this.s.t.amount)) + " " + this.pack.say.yesNoOnly
    }
    const list = this.fx[q.fact].ask({ n: q.n, month: q.month })
    return list[q.variant % list.length]
  }

  private save() {
    try {
      const { loan, officerLang, handsFree, fastVoice, lang, voiceEngine, speaker } = this.s
      localStorage.setItem(SAVE_KEY, JSON.stringify({ loan, officerLang, handsFree, fastVoice, lang, voiceEngine, voice: speaker }))
    } catch {
      /* private mode */
    }
  }

  // ---------------- officer ----------------

  setLoan(loan: Loan) {
    this.patch({ loan, t: terms(loan) })
    this.save()
  }

  resetLoan() {
    this.patch({ dictation: null })
    this.setLoan(DEMO_LOAN)
  }

  setOfficerLang(officerLang: Lang) {
    this.patch({ officerLang })
    this.save()
  }

  setHandsFree(handsFree: boolean) {
    this.patch({ handsFree })
    this.save()
  }

  setFastVoice(fastVoice: boolean) {
    setVoiceRate(fastVoice ? FAST : 1)
    this.patch({ fastVoice })
    this.save()
  }

  setVoiceEngine(voiceEngine: "natural" | "phone") {
    setVoicePrefs({ engine: voiceEngine })
    this.patch({ voiceEngine })
    this.refreshVoice()
    this.save()
  }

  setSpeaker(speaker: string) {
    setVoicePrefs({ speaker })
    this.patch({ speaker })
    this.save()
  }

  /** Once we know whether the natural voice is available, re-check what the mic can do here. */
  refreshVoice() {
    const issue = voiceIssue()
    this.patch({ voiceIssue: issue, showKeyboard: issue ? true : this.s.showKeyboard && this.s.phase !== "officer" })
  }

  /** Samjha talks to the loan agent, in the language the agent reads the loan paper in. */
  sayToOfficer(text: string) {
    this.newScene()
    void say(text, this.s.officerLang)
  }

  /** Let the officer hear the chosen voice. */
  previewVoice() {
    const id = this.newScene()
    void this.speak(SAKHI[this.s.lang].intro(this.name).split(/(?<=[।.!?])\s+/)[0], id)
  }

  setLang(lang: Lang) {
    if (lang === this.s.lang) return
    this.patch({ lang })
    this.save()
    const p = this.s.phase
    if (p === "explain") void this.showCard(this.s.explainIndex)
    else if (p === "consent") void this.runConsent()
    else if (p === "money") void this.runMoney(this.s.money.step)
    else if (p === "ask" || p === "pictures") void this.reAsk()
    else if (p === "confirm" && this.s.heardValue !== null) void this.confirm(this.s.heardValue, this.s.heardText, this.pending.via, this.pending.clip)
  }

  setRecordAudio(recordAudio: boolean) {
    this.patch({ recordAudio })
  }

  toggleKeyboard() {
    this.patch({ showKeyboard: !this.s.showKeyboard })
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

  async beginSession() {
    if (loanProblems(this.s.loan).length) return
    this.newScene()
    this.roundStart = {}
    this.lastQ = {}
    this.quick = new Set()
    this.patch({ ...session(), started: Date.now(), order: shuffle(FACTS), phase: "handover" })
    if (this.s.recordAudio && !isAndroid()) {
      const ok = await mic.open()
      if (!ok) this.patch({ recordAudio: false })
    }
  }

  restart() {
    // she had started and it stopped partway: the lender sees an incomplete session, never a completed one
    const ph = this.s.phase
    if (this.s.consent && !["officer", "handover", "sealed", "handback"].includes(ph)) void this.postSession("incomplete")
    this.newScene()
    this.micSeq++
    this.listening = false
    abortListening()
    Object.values(this.s.clips).forEach((u) => URL.revokeObjectURL(u))
    this.patch({ ...session() })
  }

  /** The officer hands over and steps back, so her answers are her own. Recorded for the lender. */
  officerStepsAway() {
    if (this.s.phase === "handover") this.patch({ checks: { ...this.s.checks, officerAway: true } })
  }

  // ---------------- borrower: consent and explanation ----------------

  borrowerStart() {
    if (this.s.retry) void this.runRetry()
    else void this.runConsent()
  }

  private async runConsent() {
    const id = this.newScene()
    this.silences = 0
    this.patch({ phase: "consent" })
    if (await this.speak(this.pack.say.consent(this.keepsAudio), id)) this.autoListen(id)
  }

  consentAnswer(yes: boolean) {
    if (this.s.phase !== "consent") return
    this.patch({ consent: { voice: yes, keepAudio: yes && this.keepsAudio }, consentAt: new Date().toISOString() })
    if (yes) void this.runIntro()
    else void this.declined()
  }

  private async declined() {
    const id = this.newScene()
    if (await this.speak(this.pack.say.consentNo, id)) void this.runIntro()
  }

  private async runIntro() {
    const id = this.newScene()
    this.patch({ phase: "intro" })
    if (await this.speak(SAKHI[this.s.lang].intro(this.name), id)) void this.runMoney("income")
  }

  // ---------------- borrower: her household's money ----------------

  /** Two questions in her own money, before any loan term: what the home earns, what it already pays. Both can be skipped. */
  private async runMoney(step: "income" | "other") {
    const id = this.newScene()
    this.silences = 0
    this.patch({ phase: "money", money: { ...this.s.money, step, heard: null } })
    if (await this.speak(step === "income" ? this.L.incomeAsk : this.L.otherAsk, id)) this.autoListen(id)
  }

  private async moneyHeard(n: number) {
    const id = this.newScene()
    this.silences = 0
    this.patch({ money: { ...this.s.money, heard: n } })
    if (await this.speak(this.L.moneyHeard(n), id)) this.autoListen(id)
  }

  /** A picture tapped, "skip", or a heard amount she confirmed. null = she chose not to say. */
  moneySet(v: number | null) {
    if (this.s.phase !== "money") return
    const m = this.s.money
    if (m.step === "income") {
      this.patch({ money: { ...m, income: v, heard: null } })
      if (v === null) void this.moneyDone(true)
      else void this.runMoney("other")
    } else {
      this.patch({ money: { ...m, otherEmi: v, heard: null } })
      void this.moneyDone(false)
    }
  }

  moneyConfirm(yes: boolean) {
    const n = this.s.money.heard
    if (this.s.phase !== "money" || n === null) return
    if (yes) this.moneySet(n)
    else void this.runMoney(this.s.money.step)
  }

  private async moneyDone(skipped: boolean) {
    const id = this.newScene()
    if (skipped) {
      if (await this.speak(this.L.moneySkip, id)) void this.showCard(0)
    } else void this.showCard(0)
  }

  private moneyAnswer(alts: string[], auto: boolean) {
    const m = this.s.money
    if (!alts.length) {
      if (!auto) return
      this.silences++
      // the pictures are on screen; after one gentle repeat, wait for a tap
      if (this.silences < 2) void this.prompt(m.heard !== null ? this.L.moneyHeard(m.heard) : m.step === "income" ? this.L.incomeAsk : this.L.otherAsk)
      return
    }
    const c = command(alts[0])
    if (c?.cmd === "switchLang" && c.lang) return this.setLang(c.lang)
    if (c?.cmd === "repeat") return void this.runMoney(m.step)
    const skip = alts.some((a) => SKIP_WORDS.some((w) => normText(a).includes(normText(w)))) || alts.some(saysDontKnow)
    const hit = pickFromAlternatives(alts, this.s.lang, [])
    const yn = alts.map(yesNo).find((v) => v !== null) ?? null
    if (m.heard !== null) {
      if (hit && hit.value !== m.heard) return void this.moneyHeard(hit.value)
      if (yn === true || (hit && hit.value === m.heard)) return this.moneySet(m.heard)
      if (yn === false) return void this.runMoney(m.step)
      return void this.prompt(this.pack.say.yesNoOnly)
    }
    if (hit && hit.value > 0) return void this.moneyHeard(hit.value)
    if (m.step === "other" && (yn === false || (hit && hit.value === 0))) return this.moneySet(0)
    if (skip) return this.moneySet(null)
    void this.prompt(m.step === "income" ? this.L.incomeAsk : this.L.otherAsk)
  }

  /** Her instalment in her own money: a day's share, what is left for the home, and the RBI half-of-income line. */
  affordLine() {
    const t = this.s.t
    const m = this.s.money
    const a = affordability(t.emi, m.income, m.otherEmi)
    const L = this.L
    const parts = [L.perDay(t.emi, a.perDay)]
    if (a.left !== null) parts.push(L.left(a.left))
    if (a.level === "over") parts.push(L.over)
    else if (a.level === "tight") parts.push(L.tight)
    return parts.join(" ")
  }

  async showCard(i: number) {
    const id = this.newScene()
    const f = FACTS[i]
    this.patch({ phase: "explain", explainIndex: i, disclosed: this.s.disclosed.includes(f) ? this.s.disclosed : [...this.s.disclosed, f] })
    if (await this.speak(this.cardLine(f) + (i === 0 ? " " + this.pack.say.hint : ""), id)) this.autoListen(id)
  }

  /** The spoken explanation of a card: the language pack's line, plus why the fee is taken and the yearly cost said aloud. */
  private cardLine(f: FactId) {
    const t = this.s.t
    const m = MEANING[this.s.lang]
    if (f === "inHand" && t.processingFee > 0) return this.fx[f].explain + " " + m.feeWhy(t.processingFee, t.amount, t.inHand)
    if (f === "total") {
      const gap = aprGap(t.printedApr, t.apr)
      return this.fx[f].explain + " " + m.aprSay(pct(t.apr)) + (gap ? " " + this.L.aprGap(pct(gap.printed), pct(gap.computed)) : "")
    }
    if (f === "monthly") return this.fx[f].explain + " " + this.affordLine()
    return this.fx[f].explain
  }

  nextCard() {
    if (this.s.phase === "intro") return void this.runMoney("income")
    if (this.s.phase !== "explain") return
    if (this.s.explainIndex < FACTS.length - 1) void this.showCard(this.s.explainIndex + 1)
    else void this.teachIntro()
  }
  prevCard() {
    if (this.s.phase === "explain" && this.s.explainIndex > 0) void this.showCard(this.s.explainIndex - 1)
  }
  repeatCard() {
    if (this.s.phase !== "explain") return
    this.noteRevisit(FACTS[this.s.explainIndex])
    void this.showCard(this.s.explainIndex)
  }

  private async teachIntro() {
    const id = this.newScene()
    this.patch({ phase: "teachIntro" })
    if (await this.speak(this.pack.say.teachIntro(this.answerMode), id)) void this.ask(0)
  }

  // ---------------- borrower: teach-back ----------------

  private noteRevisit(f: FactId) {
    if (!this.s.revisit.includes(f)) this.patch({ revisit: [...this.s.revisit, f] })
  }

  private async ask(qIndex: number, prev?: Question, preface?: string) {
    const q = makeQuestion(this.s.order[qIndex], this.s.t, Math.random, prev)
    // adaptive: a fact she asked to hear again gets a worked example from her own loan before its first question
    if (!prev && this.s.revisit.includes(q.fact)) preface = [preface, this.exampleFor(q.fact)].filter(Boolean).join(" ")
    this.patch({ qIndex, inExtras: false })
    return this.askQ(q, preface)
  }

  private async askQ(q: Question, preface?: string) {
    const id = this.newScene()
    if (q.role !== "trap" && q.role !== "own") this.lastQ[q.fact] = q
    this.silences = 0
    this.patch({ phase: this.answerMode === "tap" ? "pictures" : "ask", q, hearFails: 0, heardValue: null, heardText: "", lastOk: null })
    this.askedAt = performance.now()
    const ok = await this.speak((preface ? preface + " " : "") + this.questionText(q), id)
    if (ok) {
      this.askedAt = performance.now()
      this.autoListen(id)
    }
  }

  private async reAsk() {
    const q = this.s.q
    if (!q) return
    const id = this.newScene()
    if (this.s.phase !== "pictures") this.patch({ phase: "ask" })
    if (await this.speak(this.questionText(q), id)) this.autoListen(id)
  }

  private async explainAgain() {
    const q = this.s.q
    if (!q) return
    const id = this.newScene()
    if (this.s.phase !== "pictures") this.patch({ phase: "ask" })
    if (await this.speak(this.fx[q.fact].explain + " " + this.questionText(q), id)) this.autoListen(id)
  }

  /** Say one line and, hands-free, listen again. */
  private async prompt(line: string) {
    const id = this.newScene()
    if (await this.speak(line, id)) this.autoListen(id)
  }

  /** Her answer couldn't be made out: a speech problem, counted apart from her understanding. */
  private markUnclear() {
    const q = this.s.q
    if (!q) return
    const r = this.s.facts[q.fact]
    this.patch({ facts: { ...this.s.facts, [q.fact]: { ...r, unclear: (r.unclear ?? 0) + 1 } } })
  }

  private async notHeard(line: string) {
    const fails = this.s.hearFails + 1
    this.markUnclear()
    this.patch({ hearFails: fails })
    if (fails >= 2) return this.pictures("mic")
    await this.prompt(line)
  }

  /** Hands-free and she said nothing: one gentle prompt, then the pictures (or the buttons). */
  private async silence() {
    const phase = this.s.phase
    this.silences++
    if (phase === "pictures") return
    if (this.silences >= 2) {
      if (phase === "ask" || phase === "reexplain") await this.pictures("quiet")
      return
    }
    await this.prompt(phase === "ask" || phase === "reexplain" ? this.pack.say.waiting : this.pack.say.yesNoOnly)
  }

  private async pictures(reason: "mic" | "quiet" = "mic") {
    const id = this.newScene()
    this.patch({ phase: "pictures" })
    if (await this.speak(reason === "mic" ? this.pack.say.pictures : this.pack.say.tapInstead, id)) this.autoListen(id)
  }

  private async confirm(value: number, text: string, via: Via, clip: string | null) {
    const id = this.newScene()
    this.pending = { via, clip }
    this.silences = 0
    this.patch({ phase: "confirm", heardValue: value, heardText: text })
    if (await this.speak(this.pack.say.confirm(value), id)) this.autoListen(id)
  }

  confirmTap(yes: boolean) {
    if (this.s.phase !== "confirm" || this.s.heardValue === null) return
    if (yes) void this.evaluate(this.s.heardValue, this.s.heardText, this.pending.via, this.pending.clip)
    else void this.sayAgain()
  }

  private async sayAgain() {
    this.markUnclear()
    this.patch({ phase: "ask", heardValue: null })
    this.silences = 0
    await this.prompt(this.pack.say.sayAgain)
  }

  pickPicture(choice: number | boolean) {
    if (this.s.phase !== "pictures") return
    void this.evaluate(choice, typeof choice === "number" ? String(choice) : choice ? this.pack.ui.yes : this.pack.ui.no, "picture", null)
  }

  typed(text: string) {
    if (!text.trim()) return
    this.onHeard({ alts: [text.trim()], confidence: 1 }, "typed", null)
  }

  private async evaluate(value: number | boolean, heard: string, via: Via, clip: string | null) {
    const s = this.s
    const q = s.q
    if (!q) return
    const grade = this.gradeOf(q, value)
    // nothing clear was heard: ask again, it never counts against her
    if (grade === "ambiguous") return this.notHeard(this.pack.say.louder)
    if (q.role === "trap") return this.trapAnswer(q, value === true)
    const ok = understood(grade)
    const prev = s.facts[q.fact]
    const attempt: Attempt = { q: q.id, heard, value, ok, grade, via, at: Date.now() - s.started, ms: Math.round(performance.now() - this.askedAt) }
    const rec: FactRecord = { ...prev, tries: prev.tries + 1, attempts: [...prev.attempts, attempt] }
    const roundTries = rec.tries - (this.roundStart[q.fact] ?? 0)
    // two tries a round, then the officer explains in person: no endless loop
    rec.status = factStatus(grade, roundTries)
    let checks = s.checks
    if (q.role === "recheck") {
      // the same fact, asked another way: both answers have to agree, or the officer goes over it
      checks = { ...checks, recheck: [...checks.recheck, { fact: q.fact, reason: q.reason ?? "meaning", same: ok }] }
      rec.status = ok ? "passed" : "help"
      if (!ok) rec.inconsistent = true
    } else if (ok && grade === "exact" && via === "voice" && attempt.ms < QUICK_MS && prev.attempts.length === 0) {
      // instant and perfect, first time: fine, but asked once more later, another way
      this.quick.add(q.fact)
    }
    const clips = clip ? { ...s.clips, [clipKey(q.fact, rec.attempts.length - 1)]: clip } : s.clips
    const id = this.newScene()
    this.patch({ facts: { ...s.facts, [q.fact]: rec }, clips, checks, lastOk: ok, phase: ok ? "correct" : "reexplain" })
    const p = this.pack
    const re = this.fx[q.fact].re({ n: q.n, month: q.month })
    if (ok) {
      // close counts as understood, but she always hears the exact amount
      const line = grade === "approx" && typeof value === "number" ? SAKHI[s.lang].approx(value, q.expected as number) : p.say.correct[Math.floor(Math.random() * p.say.correct.length)]
      if (await this.speak(line, id)) this.nextQuestion()
    } else if (rec.status === "help" || q.role === "recheck") {
      if (await this.speak(p.say.wrong + " " + re + " " + SAKHI[s.lang].officerNoted, id)) this.nextQuestion()
    } else {
      // a different way of saying it, with the sums done for her
      if (await this.speak(p.say.wrong + " " + this.simpler(q), id)) void this.ask(s.qIndex, q)
    }
  }

  /** The wrong statement: catching it is praised; agreeing is corrected kindly and noted, never a wrong fact. */
  private async trapAnswer(q: Question, agreed: boolean) {
    const id = this.newScene()
    this.patch({ checks: { ...this.s.checks, trap: { fact: q.fact, agreed } }, lastOk: !agreed, phase: agreed ? "reexplain" : "correct" })
    const line = agreed ? this.L.trapAgreed + " " + this.cardLine(q.fact) : this.L.trapCaught
    if (await this.speak(line, id)) this.nextQuestion()
  }

  /** Her own words, credited by fixed keyword lists; a miss is explained again and noted, never a wrong fact. */
  private async ownAnswer(q: Question, alts: string[]) {
    const res = ownWords(q.fact, this.s.lang, alts, this.s.t)
    const id = this.newScene()
    this.patch({
      checks: { ...this.s.checks, own: [...this.s.checks.own, { fact: q.fact, credited: res.credited }] },
      heardText: alts[0] ?? "",
      lastOk: res.credited,
      phase: res.credited ? "correct" : "reexplain",
    })
    const line = res.credited ? this.L.ownGood : this.L.ownMissed + " " + this.exampleFor(q.fact)
    if (await this.speak(line, id)) this.nextQuestion()
  }

  /** "I don't know" is a good answer, not a wrong one: thanked, then explained again. */
  private async notSure() {
    const q = this.s.q
    if (!q) return
    this.patch({ checks: { ...this.s.checks, notSure: this.s.checks.notSure + 1 } })
    if (q.role === "own") return this.ownAnswer(q, [])
    if (q.role === "trap") {
      // unsure about a wrong statement is not agreeing with it: noted as not agreed, and explained
      const id = this.newScene()
      this.patch({ checks: { ...this.s.checks, trap: { fact: q.fact, agreed: false } }, lastOk: false, phase: "reexplain" })
      if (await this.speak(this.L.notSure + " " + this.cardLine(q.fact), id)) this.nextQuestion()
      return
    }
    const id = this.newScene()
    if (this.s.phase === "reexplain" || this.s.phase === "confirm") this.patch({ phase: "ask" })
    const explain = q.fact === "total" || q.fact === "monthly" || q.fact === "inHand" ? this.cardLine(q.fact) : this.fx[q.fact].explain
    if (await this.speak(this.L.notSure + " " + explain + " " + this.questionText(q), id)) {
      this.askedAt = performance.now()
      this.autoListen(id)
    }
  }

  /** The "not sure" picture. */
  pickNotSure() {
    if (!["ask", "pictures"].includes(this.s.phase)) return
    void this.notSure()
  }

  /** After the five facts: her own words, one wrong statement, and every meaning check (and any instant answer) asked the other way. */
  private buildExtras(): Question[] {
    const t = this.s.t
    const passed = (f: FactId) => this.s.facts[f].status === "passed"
    const out: Question[] = []
    const own = ownFact(t)
    if (this.answerMode !== "tap" && passed(own)) out.push(makeOwn(own))
    out.push(makeTrap(pickTrap(t)))
    const meaning = FACTS.filter((f) => CHECK[f] === "meaning")
    for (const f of FACTS) {
      const prev = this.lastQ[f]
      if (!prev || !passed(f)) continue
      if (meaning.includes(f)) out.push(makeRecheck(prev, t, "meaning"))
      else if (this.quick.has(f)) out.push(makeRecheck(prev, t, "quick"))
    }
    return out
  }

  private async startExtras() {
    const extras = this.buildExtras()
    this.patch({ extras, extraIndex: 0, extrasBuilt: true, inExtras: true })
    if (!extras.length) return this.finish()
    return this.askQ(extras[0], extras[0].role === "recheck" ? this.L.recheckIntro : undefined)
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

  /** "Give me an example": a worked example from her own loan's numbers. */
  exampleFor(f: FactId) {
    const t = this.s.t
    if (f === "total") return totalSteps(this.s.lang, t.emi, t.months).join(" ")
    if (f === "inHand" && t.processingFee > 0) return MEANING[this.s.lang].feeWhy(t.processingFee, t.amount, t.inHand)
    if (f === "lateFee") return lateSteps(this.s.lang, t.lateFee).join(" ")
    const { before, after } = payoffMonths(t)
    return this.fx[f].re({ n: 2, month: before[Math.floor(before.length / 2)] ?? after[0] })
  }

  example() {
    const ph = this.s.phase
    if (ph === "explain") {
      const id = this.newScene()
      const f = FACTS[this.s.explainIndex]
      this.noteRevisit(f)
      void this.speak(this.exampleFor(f), id).then((ok) => ok && this.autoListen(id))
      return
    }
    const q = this.s.q
    if (q && (ph === "ask" || ph === "pictures" || ph === "reexplain")) {
      const id = this.newScene()
      if (ph === "reexplain") this.patch({ phase: "ask" })
      void this.speak(this.exampleFor(q.fact) + " " + this.questionText(q), id).then((ok) => ok && this.autoListen(id))
    }
  }

  /** She asks for the officer: noted, never counted as wrong, and she moves on. */
  async needHelp() {
    const q = this.s.q
    if (!q || !["ask", "pictures", "confirm", "reexplain"].includes(this.s.phase)) return
    const prev = this.s.facts[q.fact]
    const id = this.newScene()
    this.patch({ facts: { ...this.s.facts, [q.fact]: { ...prev, status: "help", askedOfficer: true } }, phase: "reexplain", lastOk: false })
    if (await this.speak(SAKHI[this.s.lang].officerNoted, id)) this.nextQuestion()
  }

  private nextQuestion() {
    const s = this.s
    if (s.inExtras) {
      const i = s.extraIndex + 1
      if (i < s.extras.length) {
        const q = s.extras[i]
        const first = q.role === "recheck" && s.extras[i - 1]?.role !== "recheck"
        this.patch({ extraIndex: i })
        return void this.askQ(q, first ? this.L.recheckIntro : undefined)
      }
      return void this.finish()
    }
    if (s.qIndex + 1 < s.order.length) void this.ask(s.qIndex + 1)
    else if (!s.extrasBuilt) void this.startExtras()
    else void this.finish()
  }

  private async finish() {
    const id = this.newScene()
    const all = FACTS.every((f) => this.s.facts[f].status === "passed")
    if (!all) {
      this.patch({ phase: "handback" })
      void this.postSession("handback")
      await this.speak(this.pack.say.handback, id)
      return
    }
    const kfs = await kfsFingerprint(snapshot(this.s.loan))
    if (!this.live(id)) return
    const record = buildRecord(this.s.lang, this.s.started, this.s.facts, this.s.loan, this.s.consent ?? { voice: true, keepAudio: false }, {
      sid: this.s.sessionId,
      kfs,
      consentAt: this.s.consentAt ? Date.parse(this.s.consentAt) : null,
      disclosed: this.s.disclosed,
    })
    const hash = await sha256(canonical(record))
    if (!this.live(id)) return
    this.patch({ phase: "sealed", record, sealHash: hash })
    try {
      const list = JSON.parse(localStorage.getItem("samjha.sessions") ?? "[]")
      list.unshift({ record, hash })
      localStorage.setItem("samjha.sessions", JSON.stringify(list.slice(0, 20)))
    } catch {
      /* private mode: the QR copy still works */
    }
    void this.postSession("sealed")
    if (await this.speak(this.pack.say.allDone(this.name) + " " + EXTRA[this.s.lang].askPrompt, id)) this.autoListen(id)
  }

  /** Send this session to the lender's server: sealed ones come back signed, with her reward. */
  private async postSession(outcome: "sealed" | "handback" | "incomplete") {
    const s = this.s
    const kfs = await kfsFingerprint(snapshot(s.loan))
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
        inconsistent: !!r.inconsistent,
        ms: r.attempts.map((a) => a.ms),
        via: r.attempts.map((a) => a.via),
      }
    })
    const payload: SessionPayload = {
      id: s.sessionId,
      loanId: s.loan.id,
      lender: s.loan.lender,
      officer: s.loan.officer,
      branch: (s.loan.borrower.place || "").split(",")[0].trim(),
      borrower: firstNameOf(s.loan.borrower.name),
      lang: s.lang,
      voice: usingNaturalVoice() ? "sarvam" : "browser",
      consentVoice: s.consent?.voice !== false,
      keepAudio: s.consent?.keepAudio === true,
      consentAt: s.consentAt,
      kfs,
      outcome,
      started: s.started,
      ended: Date.now(),
      facts,
      asked: s.asked,
      checks: this.checksPayload(),
      ...(outcome === "sealed" && s.record && s.sealHash ? { record: s.record, hash: s.sealHash } : {}),
    }
    this.patch({ sync: "sending" })
    const reply = await sendSession(payload)
    if (this.s.sessionId !== payload.id) return
    if (reply?.signed && reply.signature) this.patch({ sync: "sent", signed: { signature: reply.signature, signedAt: reply.signedAt ?? Date.now(), voucher: reply.voucher } })
    else this.patch({ sync: reply ? "sent" : "queued" })
  }

  /** What the lender sees of the checks: shares and levels, never her income. */
  checksPayload(): ChecksPayload {
    const s = this.s
    const a = affordability(s.t.emi, s.money.income, s.money.otherEmi)
    return {
      ...s.checks,
      afford: { level: a.level, share: a.share, otherLoans: s.money.otherEmi === null ? null : s.money.otherEmi > 0 },
      aprGap: aprGap(s.t.printedApr, s.t.apr),
    }
  }

  /** "Ask Samjha": answer from her own loan's numbers only. */
  askSamjha(textOrIntent: string | Intent) {
    const intent = (["missPayment", "repayEarly", "totalCost", "fee", "complaint"] as string[]).includes(textOrIntent) ? (textOrIntent as Intent) : matchIntent(textOrIntent)
    const text = answerFor(intent, this.s.lang, this.s.t)
    this.patch({ answer: { intent, text }, asked: intent && !this.s.asked.includes(intent) ? [...this.s.asked, intent] : this.s.asked })
    const id = this.newScene()
    void this.speak(text, id)
    if (intent && this.s.phase === "sealed") void this.postSession("sealed")
  }

  /** Officer explained in person; give the phone back for just the facts that are left. */
  officerRetry() {
    const left = FACTS.filter((f) => this.s.facts[f].status !== "passed")
    const facts = { ...this.s.facts }
    for (const f of left) {
      facts[f] = { ...facts[f], status: "pending", helped: true }
      this.roundStart[f] = facts[f].tries
    }
    this.newScene()
    this.patch({ facts, order: left, retry: true, phase: "handover", inExtras: false })
  }

  private async runRetry() {
    const id = this.newScene()
    this.patch({ phase: "teachIntro" })
    if (await this.speak(this.pack.say.retryIntro, id)) void this.ask(0, undefined, this.fx[this.s.order[0]].explain)
  }

  replayDone() {
    if (this.s.phase !== "sealed") return
    const id = this.newScene()
    void this.speak(this.pack.say.allDone(this.name), id)
  }

  // ---------------- the microphone ----------------

  /** Hands-free: once Samjha has finished speaking, listen on our own. */
  private autoListen(id: number) {
    if (!this.s.handsFree || this.s.phase === "officer") return
    if (this.s.consent?.voice === false || this.s.voiceIssue || !canListen()) return
    window.setTimeout(() => {
      if (this.live(id) && !this.listening) void this.startListen("auto")
    }, 260)
  }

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
    const officer = this.s.phase === "officer"
    if (!canListen()) {
      // voice can't work in this browser: say why, and let her answer with pictures instead
      this.patch({ voiceIssue: voiceIssue(), showKeyboard: true })
      if (!officer && (this.s.phase === "ask" || this.s.phase === "reexplain")) void this.pictures()
      return
    }
    if (!officer && this.s.consent?.voice === false) return
    hush()
    this.scene++ // anything still waiting on speech is now stale
    void this.startListen("hold")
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
    const officer = this.s.phase === "officer"
    const lang = officer ? this.s.officerLang : this.s.lang
    clearTimeout(this.tapTimer)
    clearTimeout(this.autoTimer)
    const my = ++this.micSeq
    this.listening = true
    this.autoMode = mode === "auto"
    this.pointerHeld = mode === "hold"
    this.downAt = performance.now()
    const rec = !officer && this.s.consent?.keepAudio === true && mic.stream !== null && ["ask", "pictures", "confirm", "reexplain"].includes(this.s.phase)
    if (rec) {
      mic.startMeter()
      mic.startClip()
    }
    if (this.autoMode) {
      // on an explanation card a few quiet seconds mean "go on"; a question gets longer to think
      const quiet = this.s.phase === "explain" ? 4500 : 8000
      this.autoTimer = window.setTimeout(() => {
        if (my === this.micSeq && this.autoMode && !voiceStore.get().interim) stopListening()
      }, quiet)
    }
    // while a finger is down, keep listening through pauses. The officer's dictation prefers the
    // browser's recogniser (it shows words live); her answers prefer Sarvam. Sarvam is never hinted
    // with her loan's numbers: those are the answers she is supposed to give.
    const heard = await listen(lang, () => this.pointerHeld, officer ? { prefer: "browser" } : {})
    clearTimeout(this.tapTimer)
    clearTimeout(this.autoTimer)
    const wasAuto = this.autoMode
    if (my === this.micSeq) {
      this.listening = false // free the button straight away, before the clip is finalised
      this.pointerHeld = false
      this.autoMode = false
    }
    const clip = rec ? await mic.stopClip() : null
    if (rec) mic.stopMeter()
    // a newer press (or a restart) took over, or this session was cancelled: say nothing
    if (my !== this.micSeq || heard.error === "aborted") {
      if (clip) URL.revokeObjectURL(clip)
      return
    }
    if (officer) return this.applyDictation(heard.alts, heard.error)
    this.onHeard(heard, "voice", clip, wasAuto)
  }

  private onHeard(heard: Heard, via: Via, clip: string | null, auto = false) {
    // a browser problem (Brave's blocked speech service, a blocked or busy mic) is never her being quiet
    const issue = issueFromError(heard.error)
    if (issue) {
      this.patch({ voiceIssue: issue, micDenied: issue === "denied", showKeyboard: true })
      if (this.s.phase === "ask" || this.s.phase === "reexplain" || this.s.phase === "confirm") void this.pictures()
      return
    }
    if (heard.alts.length && this.s.voiceIssue) this.patch({ voiceIssue: null, micDenied: false })
    const alts = heard.alts
    const quiet = !alts.length
    switch (this.s.phase) {
      case "consent": {
        if (quiet) return auto ? void this.silence() : undefined
        const yn = alts.map(yesNo).find((v) => v !== null)
        if (typeof yn === "boolean") return this.consentAnswer(yn)
        return void this.prompt(this.pack.say.yesNoOnly)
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
        if (c) return this.s.phase === "intro" ? void this.runMoney("income") : this.repeatCard()
        return auto ? this.nextCard() : undefined
      }
      case "ask":
      case "pictures":
      case "reexplain":
        if (quiet && auto) return void this.silence()
        return void this.answer(alts, via, clip)
      case "confirm":
        if (quiet && auto) return void this.silence()
        return void this.confirmBySpeech(alts, via, clip)
      case "sealed":
        if (quiet) return // she didn't want to ask anything: that's fine
        return this.askSamjha(alts.join(" "))
    }
  }

  private async answer(alts: string[], via: Via, clip: string | null) {
    const q = this.s.q
    if (!q) return
    if (this.s.phase === "reexplain") this.patch({ phase: "ask" })
    if (!alts.length) return this.notHeard(this.pack.say.louder)
    // "I don't know" is welcomed, never guessed around
    if (alts.some(saysDontKnow)) return this.notSure()
    const c = command(alts[0])
    if (c?.cmd === "switchLang" && c.lang) return this.setLang(c.lang)
    if (c?.cmd === "repeat") return this.reAsk()
    if (c?.cmd === "example" && q.role !== "trap") return this.example()
    if (c?.cmd === "notUnderstood") return q.role ? this.notSure() : this.explainAgain()
    if (q.kind === "words") return this.ownAnswer(q, alts)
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

  private async confirmBySpeech(alts: string[], via: Via, clip: string | null) {
    const q = this.s.q
    const heardValue = this.s.heardValue
    if (!q || heardValue === null || !alts.length) return
    const yn = alts.map(yesNo).find((v) => v !== null) ?? null
    const other = pickFromAlternatives(alts, this.s.lang, q.exclude)
    if (yn === true || (other && other.value === heardValue)) return this.evaluate(heardValue, this.s.heardText, this.pending.via, this.pending.clip)
    if (other && other.value !== heardValue) {
      if (understood(this.gradeOf(q, other.value))) return this.evaluate(other.value, other.text, via, clip ?? this.pending.clip)
      return this.confirm(other.value, other.text, via, clip ?? this.pending.clip)
    }
    if (yn === false) return this.sayAgain()
    await this.prompt(this.pack.say.yesNoOnly)
  }
}

export const flow = new Flow()

// find out whether the server has a natural voice, and send any sessions left from an offline day
void checkCloud().then(() => flow.refreshVoice())
void flushOutbox()
export const useFlow = () => useSyncExternalStore(flow.subscribe, flow.get, flow.get)

// dev-only handle for scripted testing in the browser console
if (import.meta.env.DEV) (window as unknown as { __samjha: Flow }).__samjha = flow
