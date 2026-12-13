/*
  The session's rules, and nothing else: one borrower session as a pure function,

    step(state, event, env) → { state, effects }

  No speech, microphone, timers, storage or network in here. Those are effects, carried out by a
  driver: flow.ts in the browser, a test, or later the lender's server or a phone call. The clock
  and the dice come in through env, so the same events give the same session, word for word.

  One borrower session, start to finish:

  officer (types or dictates the KFS) → handover → consent → intro → her life → explain ×5
         → teach-back (ask → correct | confirm → correct | re-explain) ×5
         → sealed            (all five understood, in her own words)
         → handback → officer explains in person → retry only what's left → sealed

  With her life profile, in the five languages that have it, the teach-back is the scenario
  check instead (scenarios.ts): situations from her own work, each a choice of three (pay now /
  pay when the money comes, inside the grace days / tell the officer before the due date) and
  then a number from her loan. Two right in a row seal it; three at most, then the officer.

  Her life: in Hindi, Marathi, Tamil, Kannada and English, Jeevan Chitra (profile.ts): four
  questions about her work and money, read back for her yes, asked once and skipped when her
  profile is already known; she can always say she'd rather not. In the other six languages,
  nothing about her money is asked. Never sent to the lender, not even as an affordability level
  (domains.ts): what the lender is sent passes lenderSession(), an allowlist.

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
import { asksToPay, command, isQuestion, saysDontKnow, yesNo } from "@/lib/intent"
import { applyDictated, bestDictation, type Field } from "@/lib/dictation"
import { buildRecord, type Attempt, type Consent, type FactRecord, type SealedRecord, type SealedScenario, type Via } from "@/lib/record"
import { answerFor, matchIntent, EXTRA, INTENTS, type Intent } from "@/lib/ask"
import type { SessionPayload, SignedReply } from "@/lib/sync"
import { issueFromError, type VoiceIssue } from "@/voice/support"
import { rupees, shuffle } from "@/lib/utils"
import { echoLine } from "@/lib/echo"
import { isLifeLang, lifeAsk, lifeQuestion, lifeRight, lifeWord } from "@/lib/life"
import { MEANING } from "@/lib/meaning"
import { SAKHI } from "@/lib/sakhi"
import { lenderSession } from "@/lib/domains"
import { aprGap, perDayOf, type ChecksPayload } from "@/lib/checks"
import { CHECK_LINES, SKIP_WORDS } from "@/lib/checks-lines"
import {
  amountsOf,
  archetypeOf,
  borrowerKey,
  emptyProfile,
  lowMonthsOf,
  obligationsOf,
  partOf,
  rhythmOf,
  saysNothing,
  saysRight,
  saysSame,
  SEASON_MONTHS,
  type Archetype,
  type Part,
  type Profile,
  type Rhythm,
  type Season,
} from "@/lib/profile"
import { hasProfile, PROFILE_LINES, readBack, unitLine, type ProfileLang } from "@/lib/profile-lines"
import { choiceOf, hasScenarios, isStale, makeScenario, scenarioQuestion, STREAK, type Scenario, type ScenarioLang } from "@/lib/scenarios"
import { addResult, CARD_OF, COVER_FACTS, emptyCoverage, nextMove, planNext, recapOf, requiredFacts, sealable, shownBy, type CoverFact, type Coverage } from "@/lib/coverage"
import { numberAsk, numberHelp, numberWhy, otherLine, REVIEW_STATUS, sarathiLine, SCENARIO_LINES, simplerStory, storyOf, whenText, whyLine } from "@/lib/scenario-lines"
import { againOf, needsOf } from "@/lib/needs"
import { MAX_COMING_DAYS, MAX_DUE_DAYS, daysOf, daysToDueDay, decide, emptyDraft, sarathiNext, snapOf, sureOf, type Decision, type Draft, type NumberStep, type SarathiStep } from "@/lib/sarathi"
import { ALONE_LINES, hasAlone, quietAmounts } from "@/lib/alone"
import { KEEP_LINES, hasKeep } from "@/lib/keep"
import type { ScenarioPayload } from "@/lib/sync"

export type Phase =
  | "officer"
  | "handover"
  | "consent"
  /** DPDP: keeping a recording of her voice, asked on its own after her yes to listening (keep.ts) */
  | "keep"
  /** "क्या आप अकेली हैं?": asked before any amount is said out loud (alone.ts) */
  | "alone"
  | "intro"
  | "profile"
  | "explain"
  | "teachIntro"
  /** a situation from her life: she picks one of three things to do (the scenario check) */
  | "choose"
  | "ask"
  | "confirm"
  | "pictures"
  | "correct"
  | "reexplain"
  | "handback"
  | "sealed"

export type AnswerMode = "hands" | "hold" | "tap"

/** Jeevan Chitra's steps: four questions (the amounts can take two turns), the read-back, and which part to change. */
export type ProfileStep = "work" | "timing" | "amounts" | "bad" | "other" | "readback" | "fix"
/** The profile being asked, until she says it's right. redo: one part is being asked again, then the read-back. */
export type ProfileDraft = {
  step: ProfileStep
  p: Profile
  redo: boolean
  /** her yes to the read-back: the thanks is being said, and further taps on yes or no change nothing */
  done?: boolean
}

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
  /** queued: kept on the phone to be sent later; refused: the server said no to it for good (sync.ts), so it will not be signed */
  sync: "idle" | "sending" | "sent" | "queued" | "refused"
  /** "Ask Samjha": what she asked, and the last answer */
  asked: Intent[]
  answer: { intent: Intent | null; text: string; pending?: boolean; model?: string } | null
  /** her free questions to Sakhi's agent, and its answers (last few turns), for follow-ups */
  agentChat: { role: "user" | "assistant"; content: string }[]
  agentSeq: number
  /** Sarathi, "paisa de doon?", after the seal: her numbers stay on this phone, in this state only */
  sarathi: SarathiState | null
  consent: Consent | null
  /** when she answered the consent question (ISO) */
  consentAt: string | null
  /**
    Is she on her own? null: not asked (yet, or her language has no lines for it). false: someone is
    with her, so no amount is said out loud (quietAmounts) and she taps her answers.
  */
  alone: boolean | null
  /** the kiosk: every amount question shows its pictures at once; her voice still counts */
  pictureFirst: boolean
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
  /**
    Jeevan Chitra, once she said it's right (or known from before). FIREWALL: for explaining and for
    Sarathi only; payloadOf and recordOf never read it (profile.ts).
  */
  profile: Profile | null
  /** the two-screen demo's call: her life (from the officer) shapes the words, the check is the five questions (not situations), and nothing says to hold a button */
  fiveOnly: boolean
  pdraft: ProfileDraft
  /** what the lender sees of a "yes" without understanding: none of it costs her a question */
  checks: Omit<ChecksPayload, "aprGap">
  /** the check she does: the five questions, or situations from her life (fixed when it starts) */
  mode: "recall" | "scenario"
  /** the scenario check: every situation so far (the last is the one being asked) and how each went */
  scen: {
    list: Scenario[]
    results: ScenarioPayload[]
    /** which facts she has shown, missed, and her streak (coverage.ts) */
    cover: Coverage
    /** cards still to show before the next situation, or before the end (every fact is told before she is done) */
    cards: { list: FactId[]; then: "intro" | "scenario" | "finish" } | null
  }
  /**
    Time and effort, measured apart (targets, not claims: profile ~60–90 s, the check ≤ 3 min).
    Durations come from env.perf; repeats are explanations said again, micFails answers the
    microphone couldn't make out. Counts only: nothing she said.
  */
  metrics: { profileFrom: number | null; profileMs: number | null; checkFrom: number | null; checkMs: number | null; repeats: number; micFails: number }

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
  /** Sakhi's agent can answer free questions here (a Samjha server with a model key) */
  agent?: boolean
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
  /** after her no to the voice: then whether she is on her own */
  | { to: "alone" }
  | { to: "life" }
  /** after her life's questions: the check (situations, each fact explained just before it), or the five cards */
  | { to: "check" }
  /** the situation just made: told, then she chooses */
  | { to: "tell" }
  | { to: "card"; i: number }
  | { to: "ask"; qIndex: number; prev?: Question }
  /** after the officer explained in person: the first fact left, with its explanation first */
  | { to: "retryAsk" }
  | { to: "nextQuestion" }
  /** after a situation: the next one, or the end of the check */
  | { to: "scenario" }

export type Outcome = "sealed" | "handback" | "incomplete"

/**
  Sarathi's conversation: one number at a time (and whether money she expects is sure), then
  decide() answers. On a red day it asks whether to tell the officer. It never asks about borrowing
  elsewhere: only if she brings up another lender ("sarathiCompare") does it put that lender's
  charge, as she says it, next to her late fee.
*/
export type SarathiState = {
  draft: Draft
  step: SarathiStep | "result" | "other" | "handoff" | "done"
  decision: Decision | null
  /** what Sarathi said with the decision (with the rule of any fact she tripped on), shown under the light */
  line: string | null
  /** red: what another lender would take back extra, in her words; null: she isn't thinking of it */
  other: number | null
  /** red: her answer to "shall I tell the officer?" */
  told: boolean | null
}

/** One session in the running totals by kind of work, sent in batches with nothing that names her (sync.ts). */
export type TallyItem = { archetype: Archetype; sealed: boolean }

/**
  A check of situations that ended (sealed, or back to the officer) counts once in the lender's
  totals by kind of work. Only the kind of work and the outcome: the profile itself stays here.
*/
export function tallyOf(s: Pick<FlowState, "phase" | "mode" | "profile">): TallyItem | null {
  if (s.mode !== "scenario" || !s.profile) return null
  if (s.phase !== "sealed" && s.phase !== "handback") return null
  return { archetype: s.profile.archetype, sealed: s.phase === "sealed" }
}

/** Her yes on a red day: a person calls her. Never her numbers: only who, in what language, and why. */
export type SupportRequest = { loanId: string; lang: Lang; reason: "sarathi"; sessionId: string }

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
  /** profile: hers, if it is already known (a returning borrower): her four questions are skipped */
  | { type: "begin"; profile?: Profile | null; check?: "five" }
  | { type: "micOpened"; ok: boolean }
  | { type: "restart" }
  | { type: "officerStepsAway" }
  | { type: "officerRetry" }
  // her
  | { type: "setLang"; lang: Lang }
  | { type: "borrowerStart" }
  | { type: "consent"; yes: boolean }
  | { type: "alone"; yes: boolean }
  | { type: "keep"; yes: boolean }
  | { type: "setPictureFirst"; on: boolean }
  // her life, by pictures: null means she skipped that one
  | { type: "profileWork"; archetype: Archetype | null }
  | { type: "profileTiming"; rhythm: Rhythm | null }
  /** a season chip, on or off */
  | { type: "profileSeason"; season: Season }
  | { type: "profileAmount"; value: number | null }
  | { type: "profileOther"; value: number | null }
  | { type: "profileConfirm"; yes: boolean }
  | { type: "profileFix"; part: Part }
  /** she'd rather not say: nothing is kept */
  | { type: "profileSkip" }
  | { type: "showCard"; i: number }
  | { type: "nextCard" }
  | { type: "prevCard" }
  | { type: "repeatCard" }
  | { type: "confirmTap"; yes: boolean }
  | { type: "picture"; choice: number | boolean }
  /** one of a situation's three tiles */
  | { type: "choose"; option: number }
  | { type: "notSure" }
  | { type: "example" }
  | { type: "needHelp" }
  | { type: "askSamjha"; q: string | Intent }
  // Sarathi, "paisa de doon?": a tile for the number being asked, a row tapped to change it, the red day's two questions
  | { type: "sarathi" }
  | { type: "sarathiSet"; value: number }
  | { type: "sarathiFix"; step: SarathiStep }
  | { type: "sarathiOther"; value: number | null }
  /** she says whether the money she expects is sure to come */
  | { type: "sarathiSure"; sure: boolean }
  /** red: she brings up a loan someone is offering, to compare with her late fee */
  | { type: "sarathiCompare" }
  | { type: "sarathiHandoff"; yes: boolean }
  | { type: "sarathiClose" }
  | { type: "replayDone" }
  // the voice
  | { type: "micDown"; issue: VoiceIssue | null }
  | HeardEvent
  | { type: "spoke"; scene: number; next: Next }
  // the record and the lender's server
  | { type: "sealed"; scene: number; record: SealedRecord; hash: string }
  | { type: "sending"; id: string }
  | { type: "synced"; id: string; reply: SignedReply | "refused" | null }
  | { type: "agentReply"; seq: number; q: string; text: string | null; model?: string }
  /** presenter: move the story one step on with the right answer (a short live demo); graded like any answer */
  | { type: "demoSkip" }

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
  /** keep her confirmed profile for Sarathi and for her next session: never with the lender's data (profile.ts) */
  | { kind: "keepProfile"; key: string; profile: Profile }
  /** her yes on a red day: ask the lender's support queue (never collections) for a person to call her */
  | { kind: "support"; request: SupportRequest }
  /** her own question to Sakhi's agent (a small language model, answering from her loan only); send { type: "agentReply", seq, q, text, model } */
  | { kind: "agent"; seq: number; question: string; lang: Lang; loan: Loan; history: { role: "user" | "assistant"; content: string }[] }
  /** count this session in the lender's running totals by kind of work: no loan, no session, no time */
  | { kind: "tally"; item: TallyItem }

/** The officer's settings, as this device keeps them. "voice" is the officer's pick of speaker. */
export type Saved = { loan: Loan; officerLang: Lang; handsFree: boolean; fastVoice: boolean; lang: Lang; voiceEngine: "natural" | "phone"; voice: string }

export const FAST = 1.18

export const clipKey = (fact: FactId, attempt: number) => `${fact}:${attempt}`

/** Which of her numbers each of Sarathi's questions fills. */
const SARATHI_KEY: Record<NumberStep, keyof Draft> = { cash: "cash", must: "mustSpend", incoming: "incoming", inDays: "incomingDaysAway", due: "daysToDue" }
/** the most days an answer can mean: further than that, she is asked again */
const SARATHI_MOST_DAYS: Partial<Record<NumberStep, number>> = { inDays: MAX_COMING_DAYS, due: MAX_DUE_DAYS }

const freshFacts = (): Record<FactId, FactRecord> =>
  Object.fromEntries(FACTS.map((f) => [f, { fact: f, status: "pending", tries: 0, attempts: [] }])) as unknown as Record<FactId, FactRecord>

/** Everything that belongs to one borrower's session (the officer's settings stay, and so does the scene count). */
const session = (env: Pick<Env, "now" | "uuid">) => ({
  phase: "officer" as Phase,
  consent: null,
  consentAt: null,
  alone: null as boolean | null,
  sessionId: env.uuid(),
  signed: null,
  sync: "idle" as const,
  asked: [] as Intent[],
  answer: null,
  agentChat: [] as { role: "user" | "assistant"; content: string }[],
  agentSeq: 0,
  sarathi: null,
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
  profile: null as Profile | null,
  fiveOnly: false,
  pdraft: { step: "work", p: emptyProfile(), redo: false } as ProfileDraft,
  checks: { trap: null, notSure: 0, officerAway: false } as FlowState["checks"],
  mode: "recall" as FlowState["mode"],
  scen: { list: [], results: [], cover: emptyCoverage(), cards: null } as FlowState["scen"],
  metrics: { profileFrom: null, profileMs: null, checkFrom: null, checkMs: null, repeats: 0, micFails: 0 },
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
    // off until the officer turns it on: keeping her voice is never a default (keep.ts)
    recordAudio: false,
    micDenied: false,
    voiceIssue: voice.issue,
    showKeyboard: !env.canListen,
    pictureFirst: false,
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

export const answerModeOf = (s: FlowState, canListen: boolean): AnswerMode => (s.consent?.voice === false || s.alone === false || !canListen ? "tap" : s.handsFree ? "hands" : "hold")

/** The facts the officer explains in person: after the situations, only those she tried and missed (one never asked was explained). */
export function factsForOfficer(s: FlowState): FactId[] {
  const scenario = s.mode === "scenario"
  return FACTS.filter((f) => {
    const r = s.facts[f]
    return r.status !== "passed" && (!scenario || r.tries > 0 || r.status === "help")
  })
}

/**
  At her seal: the facts required for everyone that no situation showed (coverage.ts), for the
  officer to go over in person in twenty seconds. Not failed: never asked. Only the facts required
  for everyone, so the list says nothing about her work (the total is required only on a monthly wage).
*/
export function recapForOfficer(s: FlowState): CoverFact[] {
  if (s.mode !== "scenario" || s.phase !== "sealed" || !s.scen.cover.asked) return []
  return recapOf(s.scen.cover, requiredFacts(s.t, null))
}

export type LiveStatus = "waiting" | "inProgress" | "needsYou" | "passed"
/** What her kiosk tells the officer's console: where she is, never what she said. */
export function liveStatusOf(s: FlowState): { status: LiveStatus; facts: FactId[]; recap: CoverFact[] } {
  if (s.phase === "officer" || (s.phase === "handover" && !s.retry)) return { status: "waiting", facts: [], recap: [] }
  if (s.phase === "handback") return { status: "needsYou", facts: factsForOfficer(s), recap: [] }
  if (s.phase === "sealed") return { status: "passed", facts: [], recap: recapForOfficer(s) }
  return { status: "inProgress", facts: [], recap: [] }
}

/** Her instalment as a day's money: the loan's own arithmetic, nothing of hers, and no verdict on whether she can pay it. */
export function perDayLineOf(s: Pick<FlowState, "t" | "lang">) {
  return CHECK_LINES[s.lang].perDay(s.t.emi, perDayOf(s.t.emi))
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

/** What the lender sees of the checks: what catches a "yes" without understanding, nothing about her money. */
export function checksOf(s: FlowState): ChecksPayload {
  return { ...s.checks, aprGap: aprGap(s.t.printedApr, s.t.apr) }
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
    record: !officer && s.consent?.keepAudio === true && micOpen && ["choose", "ask", "pictures", "confirm", "reexplain"].includes(s.phase),
    quietMs: s.phase === "explain" ? 4500 : 8000,
  }
}

/** The situations, as the record signs them: no story, no kind of work. */
const sealedScenarios = (s: FlowState): SealedScenario[] =>
  s.scen.results.map((r) => ({ l: r.light, f: r.fact, c: r.choiceOk ? 1 : 0, n: r.numberOk === null ? null : r.numberOk ? 1 : 0, ok: r.ok ? 1 : 0 }))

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
    s.mode === "scenario" ? sealedScenarios(s) : undefined,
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
  // FIREWALL: built field by field, then passed through the lender's allowlist (domains.ts)
  return lenderSession({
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
    checks: checksOf(s),
    mode: s.mode,
    // FIREWALL: each field copied by name, so the story and her kind of work can never ride along
    ...(s.mode === "scenario" ? { scenarios: s.scen.results.map((r) => ({ light: r.light, fact: r.fact, choiceOk: r.choiceOk, numberOk: r.numberOk, ok: r.ok, ms: r.ms, tests: r.tests, shown: r.shown, rule: r.rule, v: r.v, review: r.review })) } : {}),
    // time and effort, measured apart: never when each clock started
    metrics: { profileMs: s.metrics.profileMs, checkMs: s.metrics.checkMs, repeats: s.metrics.repeats, micFails: s.metrics.micFails },
    ...(outcome === "sealed" && s.record && s.sealHash ? { record: s.record, hash: s.sealHash } : {}),
  })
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
  /**
    At her seal: what she showed she knows, said back in her loan's numbers (echo.ts); in the other
    languages, the usual well done. "You told me yourself" only for a fact whose amount (or yes or
    no) she gave right herself, never one a situation's choice only touched.
  */
  private get doneLine() {
    // only an amount she said herself: a yes or a no is not her saying the amount
    const answered = new Set(FACTS.filter((f) => this.s.facts[f].status === "passed" && this.s.facts[f].attempts.some((a) => a.ok && typeof a.value === "number")))
    return echoLine(this.s.lang, this.name, this.s.t, answered) ?? this.pack.say.allDone(this.name)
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
  /** Jeevan Chitra's lines: only asked for in a language that has them (hasProfile) */
  private get P() {
    return PROFILE_LINES[this.s.lang as ProfileLang]
  }
  /** the situations' lines: only used in a language that has them (hasScenarios) */
  private get SL() {
    return SCENARIO_LINES[this.s.lang as ScenarioLang]
  }
  /** the check will be situations: her profile is known and her language has them */
  private get scenarioMode() {
    return this.s.profile !== null && !this.s.fiveOnly && hasScenarios(this.s.lang)
  }
  /** the situations are being asked (not the officer's retry after them) */
  private get scenarioActive() {
    return this.s.mode === "scenario" && !this.s.retry
  }
  /** Counts and durations for the check's time and effort (FlowState.metrics). */
  private metric(m: Partial<FlowState["metrics"]>) {
    this.patch({ metrics: { ...this.s.metrics, ...m } })
  }
  private since(from: number | null) {
    return from === null ? null : Math.max(0, Math.round(this.env.perf - from))
  }
  /** the situation being asked */
  private get current(): Scenario | null {
    const l = this.s.scen.list
    return l.length ? l[l.length - 1] : null
  }
  /** Something new starts: whatever was being said stops, and so does listening Samjha started on its own. */
  private newScene() {
    this.do({ kind: "hush" })
    this.patch({ scene: this.s.scene + 1 })
    return this.s.scene
  }
  /** Say a line; once it is said, and only if nothing new has started since, go on to next. */
  private speak(text: string, id: number, next?: Next, lang: Lang = this.s.lang) {
    // someone is with her: no amount is said out loud, only "the amount on the screen"
    const said = this.s.alone === false && hasAlone(lang) ? quietAmounts(text, lang) : text
    this.do({ kind: "say", text: said, lang, scene: id, next })
  }
  private save() {
    this.do({ kind: "save" })
  }
  private post(outcome: Outcome) {
    this.do({ kind: "post", outcome, from: this.s })
  }
  private questionText(q: Question) {
    if (q.scenario) return numberAsk(q, this.s.t, this.s.lang as ScenarioLang)
    if (q.life && isLifeLang(this.s.lang)) return lifeAsk(this.s.lang, this.s.t, q.variant)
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
        return this.beginSession(ev.profile ?? null, ev.check === "five")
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
      case "alone":
        return this.aloneAnswer(ev.yes)
      case "keep":
        return this.keepAnswer(ev.yes)
      case "setPictureFirst":
        return this.patch({ pictureFirst: ev.on })
      case "profileWork":
        if (this.atStep("work")) this.setDraft({ archetype: ev.archetype ?? "other" }, "work")
        return
      case "profileTiming":
        if (this.atStep("timing")) this.setDraft({ rhythm: ev.rhythm }, "timing")
        return
      case "profileSeason":
        return this.toggleSeason(ev.season)
      case "profileAmount":
        return this.profileAmount(ev.value)
      case "profileOther":
        if (this.atStep("other")) this.setDraft({ other: { kinds: ev.value ? this.s.pdraft.p.other.kinds : [], monthly: ev.value } }, "other")
        return
      case "profileConfirm":
        // an impatient second tap while she says thanks would start the thanks again
        if (!this.atStep("readback") || this.s.pdraft.done) return
        return ev.yes ? this.profileDone() : this.runProfile("fix")
      case "profileFix":
        if ((this.atStep("readback") || this.atStep("fix")) && !this.s.pdraft.done) this.profileFix(ev.part)
        return
      case "profileSkip":
        return this.profileSkip()
      case "demoSkip":
        return this.demoSkip()
      case "showCard":
        return this.showCard(ev.i)
      case "nextCard":
        return this.nextCard()
      case "prevCard":
        return this.prevCard()
      case "repeatCard":
        return this.repeatCard()
      case "confirmTap":
        return this.confirmTap(ev.yes)
      case "picture":
        return this.pickPicture(ev.choice)
      case "choose":
        return this.choose(ev.option, null, "picture", null)
      case "notSure":
        // the "not sure" picture
        if (this.s.phase === "choose") return this.chooseUnsure()
        if (["ask", "pictures"].includes(this.s.phase)) this.notSure()
        return
      case "example":
        return this.example()
      case "needHelp":
        return this.needHelp()
      case "askSamjha":
        return this.askSamjha(ev.q)
      case "sarathi":
        return this.sarathiStart()
      case "sarathiSet":
        return this.sarathiSet(ev.value)
      case "sarathiFix":
        return this.sarathiFix(ev.step)
      case "sarathiOther":
        return this.sarathiOther(ev.value)
      case "sarathiSure":
        return this.sarathiSure(ev.sure)
      case "sarathiCompare":
        return this.sarathiCompare()
      case "sarathiHandoff":
        return this.sarathiHandoff(ev.yes)
      case "sarathiClose":
        if (!this.s.sarathi) return
        this.newScene()
        return this.patch({ sarathi: null })
      case "replayDone": {
        if (this.s.phase !== "sealed") return
        const id = this.newScene()
        return this.speak(this.doneLine, id)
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
      case "agentReply":
        return this.agentReply(ev.seq, ev.q, ev.text, ev.model)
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
      case "alone":
        return this.runAlone()
      case "life":
        return this.herLife()
      case "card":
        return this.showCard(n.i)
      case "ask":
        return this.ask(n.qIndex, n.prev)
      case "retryAsk":
        // nothing left for her to answer again: the check ends as it stands
        if (!this.s.order.length) return this.finish()
        return this.ask(0, undefined, this.fx[this.s.order[0]].explain)
      case "nextQuestion":
        return this.nextQuestion()
      case "scenario":
        return this.scenarioNext()
      case "check":
        return this.startCheck()
      case "tell":
        return this.tellScenario(false)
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
    // the situations have no lines in this language: the five questions instead
    if (this.scenarioActive && !hasScenarios(lang) && (p === "choose" || (["ask", "pictures", "confirm"].includes(p) && this.s.q?.scenario))) return this.toRecall()
    if (p === "explain") this.showCard(this.s.explainIndex)
    else if (p === "consent") this.runConsent()
    else if (p === "keep") return hasKeep(lang) ? this.runKeep() : this.afterKeep()
    else if (p === "alone") return hasAlone(lang) ? this.runAlone() : this.runIntro()
    else if (p === "profile") return hasProfile(lang) ? this.runProfile(this.s.pdraft.step) : this.showCard(0)
    else if (p === "choose") this.tellScenario(false)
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

  private beginSession(profile: Profile | null, fiveOnly = false) {
    if (loanProblems(this.s.loan).length) return
    this.newScene()
    const keys = meaningKeys(this.s.t, this.env.rnd)
    this.patch({ ...session(this.env), started: this.env.now, order: shuffle(FACTS, this.env.rnd), phase: "handover", roundStart: {}, keys, profile, fiveOnly })
    if (this.s.recordAudio && !this.env.android) this.do({ kind: "openMic" })
  }

  private restart() {
    // she had started and it stopped partway: the lender sees an incomplete session, never a completed one
    const ph = this.s.phase
    if (this.s.consent && !["officer", "handover", "sealed", "handback"].includes(ph)) this.post("incomplete")
    // back to the officer and never sealed: counted now (a sealed one was counted when it sealed)
    const tally = ph === "handback" ? tallyOf(this.s) : null
    if (tally) this.do({ kind: "tally", item: tally })
    this.newScene()
    this.do({ kind: "stopListening" })
    this.do({ kind: "revoke", urls: Object.values(this.s.clips) })
    this.patch({ ...session(this.env) })
  }

  // ---------------- borrower: consent and explanation ----------------

  private runConsent() {
    const id = this.newScene()
    this.patch({ silences: 0, phase: "consent" })
    // keeping her voice is never part of this question: it is asked on its own (keep.ts)
    this.speak(this.pack.say.consent(false), id, { to: "listen" })
  }

  /** presenter's skip: each press is one step of her story, answered the right way, so a two-minute demo reaches the seal */
  private demoSkip() {
    const s = this.s
    switch (s.phase) {
      case "consent":
        return this.consentAnswer(true)
      case "alone":
        return this.aloneAnswer(true)
      case "keep":
        return this.keepAnswer(false)
      case "profile":
        return this.profileSkip()
      case "intro":
      case "explain":
      case "teachIntro":
        return this.nextCard()
      case "choose": {
        const sc = this.current
        return sc ? this.choose(sc.answer, null, "typed", null) : undefined
      }
      case "confirm":
        return this.confirmTap(true)
      case "ask":
      case "pictures":
      case "reexplain": {
        const q = s.q
        if (!q || (s.phase === "reexplain" && this.scenarioActive)) return
        this.newScene()
        return this.evaluate(q.expected, typeof q.expected === "number" ? String(q.expected) : q.expected ? this.pack.ui.yes : this.pack.ui.no, "typed", null)
      }
    }
  }

  private consentAnswer(yes: boolean) {
    if (this.s.phase !== "consent") return
    this.patch({ consent: { voice: yes, keepAudio: false }, consentAt: new Date(this.env.now).toISOString() })
    if (!yes) return this.declined()
    // a recording is kept only with a yes to its own question, in her language
    if (this.keepsAudio && hasKeep(this.s.lang)) return this.runKeep()
    this.afterKeep()
  }

  /** DPDP: may the sound of her answers be kept, on this device, for the officer? */
  private runKeep() {
    if (!hasKeep(this.s.lang)) return this.afterKeep()
    const id = this.newScene()
    this.patch({ silences: 0, phase: "keep" })
    this.speak(KEEP_LINES[this.s.lang].ask, id, { to: "listen" })
  }

  private keepAnswer(yes: boolean) {
    if (this.s.phase !== "keep" || !hasKeep(this.s.lang) || !this.s.consent) return
    this.patch({ consent: { ...this.s.consent, keepAudio: yes && this.keepsAudio } })
    const id = this.newScene()
    this.speak(yes ? KEEP_LINES[this.s.lang].yes : KEEP_LINES[this.s.lang].no, id, hasAlone(this.s.lang) ? { to: "alone" } : { to: "intro" })
  }

  private afterKeep() {
    if (this.s.consent?.keepAudio) this.patch({ consent: { ...this.s.consent, keepAudio: false } })
    if (hasAlone(this.s.lang)) this.runAlone()
    else this.runIntro()
  }

  private declined() {
    const id = this.newScene()
    this.speak(this.pack.say.consentNo, id, hasAlone(this.s.lang) ? { to: "alone" } : { to: "intro" })
  }

  /** Before any amount is said out loud: is she on her own? */
  private runAlone() {
    if (!hasAlone(this.s.lang)) return this.runIntro()
    const id = this.newScene()
    this.patch({ silences: 0, phase: "alone" })
    this.speak(ALONE_LINES[this.s.lang].ask, id, { to: "listen" })
  }

  private aloneAnswer(yes: boolean) {
    if (this.s.phase !== "alone" || !hasAlone(this.s.lang)) return
    this.patch({ alone: yes })
    if (yes) return this.runIntro()
    const id = this.newScene()
    this.speak(ALONE_LINES[this.s.lang].no, id, { to: "intro" })
  }

  private runIntro() {
    const id = this.newScene()
    this.patch({ phase: "intro" })
    this.speak(SAKHI[this.s.lang].intro(this.name), id, { to: "life" })
  }

  // ---------------- borrower: her life (Jeevan Chitra) ----------------

  /** After the intro: her four questions, or straight to the loan when her profile is known; the two money questions in the other languages. */
  private herLife() {
    if (this.s.profile) return this.startCheck()
    if (hasProfile(this.s.lang)) return this.runProfile("work")
    this.showCard(0)
  }

  private atStep(step: ProfileStep) {
    return this.s.phase === "profile" && this.s.pdraft.step === step
  }

  private runProfile(step: ProfileStep, draft: Partial<ProfileDraft> = {}) {
    if (!hasProfile(this.s.lang)) return this.showCard(0)
    if (this.s.metrics.profileFrom === null) this.metric({ profileFrom: this.env.perf })
    const id = this.newScene()
    this.patch({ silences: 0, phase: "profile", pdraft: { ...this.s.pdraft, ...draft, step, done: undefined } })
    this.speak(this.profileLine(step), id, { to: "listen" })
  }

  private profileLine(step: ProfileStep) {
    const P = this.P
    switch (step) {
      case "work":
        return P.workAsk
      case "timing":
        return P.timingAsk
      case "amounts":
        return P.amountsAsk
      case "bad":
        return P.badAsk
      case "other":
        return P.otherAsk
      case "readback":
        return readBack(this.s.pdraft.p, this.s.lang as ProfileLang)
      case "fix":
        return P.fixAsk
    }
  }

  /** Fill in what she said or tapped, then go on. */
  private setDraft(p: Partial<Profile>, from: ProfileStep) {
    const d = this.s.pdraft
    this.patch({ pdraft: { ...d, p: { ...d.p, ...p } } })
    this.profileNext(from)
  }

  /** The step after this one, in order; while one part is being changed, back to the read-back. */
  private profileNext(from: ProfileStep) {
    const d = this.s.pdraft
    // one amount heard, or the good month tapped: the hard month is asked on its own
    if (from === "amounts" && d.p.good !== null && d.p.bad === null) return this.runProfile("bad")
    if (d.redo) return this.runProfile("readback", { redo: false })
    const order: ProfileStep[] = ["work", "timing", "amounts", "other", "readback"]
    this.runProfile(order[order.indexOf(from === "bad" ? "amounts" : from) + 1])
  }

  private profileAmount(v: number | null) {
    if (this.atStep("amounts")) return this.setDraft(v === null ? { good: null, bad: null } : { good: v }, "amounts")
    if (!this.atStep("bad")) return
    const g = this.s.pdraft.p.good
    // a "hard month" bigger than the good one was the good one
    this.setDraft(v !== null && g !== null && v > g ? { good: v, bad: g } : { bad: v }, "bad")
  }

  /** A season chip: its months join the hard months, or leave them. Nothing is said. */
  private toggleSeason(season: Season) {
    if (!this.atStep("timing") && !this.atStep("amounts") && !this.atStep("bad")) return
    const d = this.s.pdraft
    const months = SEASON_MONTHS[season]
    const on = months.every((m) => d.p.lowMonths.includes(m))
    const lowMonths = on ? d.p.lowMonths.filter((m) => !months.includes(m)) : [...new Set([...d.p.lowMonths, ...months])].sort((a, b) => a - b)
    this.patch({ pdraft: { ...d, p: { ...d.p, lowMonths } } })
  }

  /** She said one part is wrong: only that part is cleared and asked again, then the read-back. */
  private profileFix(part: Part) {
    const cleared: Record<Part, Partial<Profile>> = {
      work: { archetype: "other" },
      timing: { rhythm: null, lowMonths: [] },
      amounts: { good: null, bad: null },
      other: { other: { kinds: [], monthly: null } },
    }
    this.runProfile(part, { p: { ...this.s.pdraft.p, ...cleared[part] }, redo: true })
  }

  /** She said it's right: kept for her loan's explanation and for Sarathi, never for the lender. */
  private profileDone() {
    const p = this.s.pdraft.p
    const id = this.newScene()
    this.patch({ profile: p, pdraft: { ...this.s.pdraft, done: true } })
    this.do({ kind: "keepProfile", key: borrowerKey(this.s.loan.borrower), profile: p })
    this.metric({ profileMs: this.since(this.s.metrics.profileFrom) })
    this.speak(this.P.thanks, id, { to: "check" })
  }

  /** She'd rather not say: nothing is kept, and the loan is explained without her units. */
  private profileSkip() {
    if (this.s.phase !== "profile" || this.s.pdraft.done) return
    const id = this.newScene()
    this.patch({ pdraft: { step: "work", p: emptyProfile(), redo: false } })
    this.metric({ profileMs: this.since(this.s.metrics.profileFrom) })
    this.speak(this.L.skipped, id, { to: "card", i: 0 })
  }

  /** Not a word Samjha knows for this question: once, she is asked to say it again or tap; then it waits for a tap. */
  private profileUnclear() {
    const silences = this.s.silences + 1
    this.patch({ silences })
    if (silences < 2) this.prompt(this.P.unclear)
  }

  private profileAnswer(alts: string[], auto: boolean) {
    const d = this.s.pdraft
    const lang = this.s.lang
    if (!alts.length) {
      if (!auto) return
      const silences = this.s.silences + 1
      this.patch({ silences })
      // the pictures are on screen; after one gentle repeat, wait for a tap
      if (silences < 2) this.prompt(this.profileLine(d.step))
      return
    }
    const c = command(alts[0])
    if (c?.cmd === "switchLang" && c.lang) return this.setLang(c.lang)
    // "I don't know" her income is a skip; "I didn't understand" the question means ask it again
    const dontKnow = alts.some(saysDontKnow)
    const skip = dontKnow || alts.some((a) => SKIP_WORDS.some((w) => normText(a).includes(normText(w))))
    if (c?.cmd === "repeat" || c?.cmd === "example" || (c?.cmd === "notUnderstood" && !dontKnow)) return this.runProfile(d.step)
    const first = <T>(f: (a: string) => T | null): T | null => {
      for (const a of alts) {
        const v = f(a)
        if (v !== null) return v
      }
      return null
    }
    const months = first((a) => {
      const m = lowMonthsOf(a, lang)
      return m.length ? m : null
    })
    switch (d.step) {
      case "work": {
        const a = first(archetypeOf)
        if (a || skip) return this.setDraft({ archetype: a ?? "other" }, "work")
        break
      }
      case "timing": {
        const r = first((a) => rhythmOf(a, lang))
        if (r || months) return this.setDraft({ rhythm: r ?? d.p.rhythm, lowMonths: months ?? d.p.lowMonths }, "timing")
        if (skip) return this.profileNext("timing")
        break
      }
      case "amounts": {
        const hit = first((a) => {
          const x = amountsOf(a, lang)
          return x.good !== null ? x : null
        })
        const lowMonths = months ? [...new Set([...d.p.lowMonths, ...months])].sort((a, b) => a - b) : d.p.lowMonths
        if (hit) return this.setDraft({ good: hit.good, bad: hit.bad, lowMonths }, "amounts")
        if (skip) return this.setDraft({ good: null, bad: null }, "amounts")
        break
      }
      case "bad": {
        const n = first((a) => amountsOf(a, lang).good)
        if (n !== null) return this.profileAmount(n)
        if (alts.some(saysNothing)) return this.profileAmount(0)
        if (alts.some(saysSame)) return this.profileAmount(d.p.good)
        if (skip) return this.profileAmount(null)
        break
      }
      case "other": {
        const o = first((a) => {
          const x = obligationsOf(a, lang)
          return x.none || x.monthly !== null || x.kinds.length ? x : null
        })
        if (o?.none) return this.setDraft({ other: { kinds: [], monthly: 0 } }, "other")
        const kinds = [...new Set([...d.p.other.kinds, ...(o?.kinds ?? [])])]
        if (o && o.monthly !== null) return this.setDraft({ other: { kinds, monthly: o.monthly } }, "other")
        // she named a chit fund or a loan, or said yes, but no amount: ask how much
        if (o || alts.map(yesNo).find((v) => v !== null) === true) {
          this.patch({ pdraft: { ...d, p: { ...d.p, other: { kinds, monthly: null } } } })
          return this.prompt(this.P.otherHowMuch)
        }
        if (skip) return this.setDraft({ other: { kinds: [], monthly: null } }, "other")
        break
      }
      case "readback": {
        const yn = alts.map(yesNo).find((v) => v !== null) ?? null
        const part = first((a) => partOf(a, lang))
        if (yn === false || (part && yn !== true)) return part ? this.profileFix(part) : this.runProfile("fix")
        if (yn === true || c?.cmd === "next" || alts.some(saysRight)) return this.profileDone()
        return this.prompt(this.pack.say.yesNoOnly)
      }
      case "fix": {
        const part = first((a) => partOf(a, lang))
        if (part) return this.profileFix(part)
        // she couldn't say which part: all four again
        return this.runProfile("work", { p: emptyProfile(), redo: false })
      }
    }
    this.profileUnclear()
  }

  private showCard(i: number, preface?: string) {
    const id = this.newScene()
    const f = FACTS[i]
    // the hint (how to go on) with the first card she sees, whichever it is
    const first = !this.s.disclosed.length
    if (this.s.metrics.checkFrom === null) this.metric({ checkFrom: this.env.perf })
    this.patch({ phase: "explain", explainIndex: i, disclosed: this.s.disclosed.includes(f) ? this.s.disclosed : [...this.s.disclosed, f] })
    this.speak([preface, this.cardLine(f), first ? this.pack.say.hint : ""].filter(Boolean).join(" "), id, { to: "listen" })
  }

  /**
    After her life's questions: the situations, or the five cards. With situations, the cards for the
    facts the first one tests come first, then what the situations are, then the situation; each
    later situation's new cards come just before it, and any card no situation needed at the end.
  */
  private startCheck() {
    if (!this.scenarioMode) return this.showCard(0)
    this.patch({ mode: "scenario" })
    this.newScenario(true)
  }

  /** Before the first situation: what the situations are, and how to answer them. */
  private scenarioIntro() {
    const id = this.newScene()
    if (this.s.metrics.checkFrom === null) this.metric({ checkFrom: this.env.perf })
    this.patch({ phase: "teachIntro", mode: "scenario" })
    this.speak(this.SL.intro, id, { to: "tell" })
  }

  /**
    The spoken explanation of a card: the language pack's line, in money she can picture. The
    monthly card adds her units (profile-lines.ts), or the instalment as a day's money; the total card says the loan's
    cost in rupees, and if the APR printed on the paper doesn't match, that the officer must check
    it before she signs. She never hears the percentage itself.
  */
  private cardLine(f: FactId) {
    const t = this.s.t
    if (f === "total") return this.fx[f].explain + (aprGap(t.printedApr, t.apr) ? " " + this.L.aprGap : "")
    if (f === "monthly") {
      // her units first: one instalment as days of her own work's money
      const p = this.s.profile
      const units = p && hasProfile(this.s.lang) ? unitLine(t, p, this.s.lang) : ""
      // her units, or (without them) the instalment as a day's money: one picture, not two
      return [this.fx[f].explain, units || perDayLineOf(this.s)].filter(Boolean).join(" ")
    }
    if (f === "lateFee" && this.scenarioMode) {
      // the situations ask what to do when paying is hard: the grace days and telling the officer early are told first
      return [this.fx[f].explain, t.grace > 0 ? this.SL.graceCard(t.grace) : "", this.SL.callCard].filter(Boolean).join(" ")
    }
    return this.fx[f].explain
  }

  private nextCard() {
    if (this.s.phase === "intro") return this.herLife()
    if (this.s.phase !== "explain") return
    const q = this.s.scen.cards
    if (q) {
      // just in time: the facts the next situation tests, or (at the end) any not told yet
      if (q.list.length) {
        this.patch({ scen: { ...this.s.scen, cards: { ...q, list: q.list.slice(1) } } })
        return this.showCard(FACTS.indexOf(q.list[0]))
      }
      this.patch({ scen: { ...this.s.scen, cards: null } })
      return q.then === "scenario" ? this.tellScenario(false) : q.then === "intro" ? this.scenarioIntro() : this.finish()
    }
    if (this.s.explainIndex < FACTS.length - 1) this.showCard(this.s.explainIndex + 1)
    else this.teachIntro()
  }

  /** Back to the card before: in order with the five cards; with situations, the card she heard before this one. */
  private prevCard() {
    if (this.s.phase !== "explain") return
    const q = this.s.scen.cards
    if (!q) return this.s.explainIndex > 0 ? this.showCard(this.s.explainIndex - 1) : undefined
    const here = FACTS[this.s.explainIndex]
    const at = this.s.disclosed.indexOf(here)
    if (at <= 0) return
    // this card comes again after the one before it
    this.patch({ scen: { ...this.s.scen, cards: { ...q, list: [here, ...q.list] } } })
    this.showCard(FACTS.indexOf(this.s.disclosed[at - 1]))
  }

  private repeatCard() {
    if (this.s.phase !== "explain") return
    this.metric({ repeats: this.s.metrics.repeats + 1 })
    this.noteRevisit(FACTS[this.s.explainIndex])
    this.showCard(this.s.explainIndex)
  }

  private teachIntro() {
    // all five cards told, and she has situations after all: the check starts with them
    if (this.scenarioMode) return this.startCheck()
    const id = this.newScene()
    if (this.s.metrics.checkFrom === null) this.metric({ checkFrom: this.env.perf })
    this.patch({ phase: "teachIntro", mode: "recall" })
    // on the call (the two-screen demo) there is no button to hold: Sakhi listens after each question
    this.speak(this.pack.say.teachIntro(this.s.fiveOnly ? "hands" : this.answerMode), id, { to: "ask", qIndex: 0 })
  }

  // ---------------- borrower: teach-back ----------------

  private noteRevisit(f: FactId) {
    if (!this.s.revisit.includes(f)) this.patch({ revisit: [...this.s.revisit, f] })
  }

  private ask(qIndex: number, prev?: Question, preface?: string) {
    // the money-in-hand choice again, the other way round
    if (prev?.life) return this.askLife(prev, preface)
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

  /**
    With situations, once they are done and before her seal: the money in hand, asked as a choice
    from her life (life.ts). Only when the loan has a fee, and once.
  */
  private get lifeDue() {
    const f = this.s.facts.inHand
    return this.scenarioActive && isLifeLang(this.s.lang) && this.s.t.processingFee > 0 && f.tries === 0 && !f.unsure && f.status !== "help"
  }
  private askLife(prev?: Question, preface?: string) {
    const qSeq = this.s.qSeq + 1
    this.patch({ qSeq })
    this.askQ(lifeQuestion(this.s.t, this.env.rnd, prev, `inHand-${qSeq}`), preface)
  }

  private askQ(q: Question, preface?: string) {
    const id = this.newScene()
    this.patch({ silences: 0, phase: this.answerMode === "tap" || this.s.pictureFirst ? "pictures" : "ask", q, hearFails: 0, heardValue: null, heardText: "", lastOk: null, askedAt: this.env.perf })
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
    this.patch({ hearFails: fails, metrics: { ...this.s.metrics, micFails: this.s.metrics.micFails + 1 } })
    if (fails >= 2) return this.pictures("mic")
    this.prompt(line)
  }

  /** Hands-free and she said nothing: one gentle prompt, then the pictures (or the buttons). */
  private silence() {
    const phase = this.s.phase
    const silences = this.s.silences + 1
    this.patch({ silences })
    if (phase === "choose") {
      // the three tiles are on screen: one gentle prompt, then they wait for her
      if (silences < 2) this.prompt(this.SL.sayChoice)
      return
    }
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
    // a situation's number: where the fact stands is decided when the check ends, not per question
    if (q.scenario) return this.scenarioNumber(q, value, grade, attempt, { ...rec, status: ok ? "passed" : "pending" }, clip)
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
      const line =
        q.life && isLifeLang(s.lang)
          ? lifeRight(s.lang, s.t)
          : grade === "approx" && typeof value === "number"
            ? SAKHI[s.lang].approx(value, q.expected as number)
            : p.say.correct[Math.floor(this.env.rnd() * p.say.correct.length)]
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
    const sc = this.current
    if (q.scenario && sc) return numberHelp(sc, q, t, this.s.lang as ScenarioLang)
    if (q.fact === "total") return totalSteps(this.s.lang, t.emi, t.months).join(" ")
    return this.fx[q.fact].re({ n: q.n, month: q.month })
  }

  private example() {
    const ph = this.s.phase
    // a situation: the same one, with the sums done for her
    if (ph === "choose") return this.tellScenario(true)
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
      this.speak((q.scenario ? this.simpler(q) : exampleOf(this.s, q.fact)) + " " + this.questionText(q), id, { to: "listen" })
    }
  }

  /** She asks for the officer: noted, never counted as wrong, and she moves on. */
  private needHelp() {
    if (this.s.phase === "choose") {
      // asked while choosing: the card her situation's choice is about
      const card = this.choiceCard
      const prev = this.s.facts[card]
      const id = this.newScene()
      this.patch({ facts: { ...this.s.facts, [card]: { ...prev, status: "help", askedOfficer: true } }, phase: "reexplain", lastOk: false })
      return this.speak(SAKHI[this.s.lang].officerNoted, id, { to: "nextQuestion" })
    }
    const q = this.s.q
    if (!q || !["ask", "pictures", "confirm", "reexplain"].includes(this.s.phase)) return
    const prev = this.s.facts[q.fact]
    const id = this.newScene()
    this.patch({ facts: { ...this.s.facts, [q.fact]: { ...prev, status: "help", askedOfficer: true } }, phase: "reexplain", lastOk: false })
    this.speak(SAKHI[this.s.lang].officerNoted, id, { to: "nextQuestion" })
  }

  private nextQuestion() {
    // the situations stop once one needs the officer: more of them would only tire her
    if (this.scenarioActive) return this.finish()
    if (this.s.qIndex + 1 < this.s.order.length) this.ask(this.s.qIndex + 1)
    else this.finish()
  }

  private finish() {
    const scenario = this.s.mode === "scenario"
    const all = scenario ? this.scenarioSealable() : FACTS.every((f) => this.s.facts[f].status === "passed")
    // every fact on her paper is told before her seal: a card each for those no situation needed.
    // On the way to the officer they wait: help comes first, and they are told before any seal after it.
    const rest = FACTS.filter((f) => !this.s.disclosed.includes(f))
    if (all && rest.length) {
      this.patch({ scen: { ...this.s.scen, cards: { list: rest.slice(1), then: "finish" } } })
      return this.showCard(FACTS.indexOf(rest[0]), this.SL.rest)
    }
    if (all && this.lifeDue) return this.askLife()
    if (this.s.metrics.checkMs === null && this.s.metrics.checkFrom !== null) this.metric({ checkMs: this.since(this.s.metrics.checkFrom) })
    const id = this.newScene()
    if (!all) {
      if (scenario) {
        // what she tried and didn't get right is the officer's to explain; a fact never asked was explained, and stays so
        const facts = { ...this.s.facts }
        for (const f of FACTS) if (facts[f].tries > 0 && facts[f].status !== "passed") facts[f] = { ...facts[f], status: "help" }
        // and every fact she missed, even one shown later: not enough was right to seal, so the officer goes over each
        for (const f of Object.keys(this.s.scen.cover.misses) as CoverFact[]) facts[CARD_OF[f]] = { ...facts[CARD_OF[f]], status: "help" }
        this.patch({ facts })
      }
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
    const tally = tallyOf(this.s)
    if (tally) this.do({ kind: "tally", item: tally })
    this.do({ kind: "keep", record, hash })
    this.post("sealed")
    this.speak(this.doneLine + " " + EXTRA[this.s.lang].askPrompt, scene, { to: "listen" })
  }

  private synced(id: string, reply: SignedReply | "refused" | null) {
    if (this.s.sessionId !== id) return
    if (reply === "refused") return this.patch({ sync: "refused" })
    if (reply?.signed && reply.signature) this.patch({ sync: "sent", signed: { signature: reply.signature, signedAt: reply.signedAt ?? this.env.now, voucher: reply.voucher } })
    else this.patch({ sync: reply ? "sent" : "queued" })
  }

  /** "Ask Samjha": answer from her own loan's numbers only. */
  private askSamjha(textOrIntent: string | Intent) {
    const chip = (INTENTS as string[]).includes(textOrIntent)
    if (!chip && this.sarathiOn && asksToPay(textOrIntent)) return this.sarathiStart()
    if (!chip && this.env.agent && String(textOrIntent).trim()) {
      // her own words: Sakhi's agent answers from her loan's numbers; the fixed answer is the fallback
      const seq = this.s.agentSeq + 1
      this.patch({ sarathi: null, agentSeq: seq, answer: { intent: null, text: "…", pending: true } })
      this.newScene()
      this.do({ kind: "agent", seq, question: String(textOrIntent), lang: this.s.lang, loan: this.s.loan, history: this.s.agentChat.slice(-6) })
      return
    }
    const intent = chip ? (textOrIntent as Intent) : matchIntent(textOrIntent)
    const text = answerFor(intent, this.s.lang, this.s.t)
    this.patch({ sarathi: null, answer: { intent, text }, asked: intent && !this.s.asked.includes(intent) ? [...this.s.asked, intent] : this.s.asked })
    const id = this.newScene()
    this.speak(text, id)
    if (intent && this.s.phase === "sealed") this.post("sealed")
  }

  /** a question while Sakhi explains or checks: the agent answers, then the check goes on from where it was */
  private askMidway(text: string) {
    const seq = this.s.agentSeq + 1
    this.patch({ agentSeq: seq, answer: { intent: null, text: "…", pending: true } })
    this.newScene()
    this.do({ kind: "agent", seq, question: text, lang: this.s.lang, loan: this.s.loan, history: this.s.agentChat.slice(-6) })
  }

  /** the agent answered (or failed: then the fixed answer for what she asked) */
  private agentReply(seq: number, q: string, reply: string | null, model?: string) {
    if (seq !== this.s.agentSeq) return
    const intent = reply ? null : matchIntent(q)
    const text = reply ?? answerFor(intent, this.s.lang, this.s.t)
    const agentChat = reply ? [...this.s.agentChat, { role: "user" as const, content: q }, { role: "assistant" as const, content: reply }].slice(-8) : this.s.agentChat
    this.patch({ answer: { intent, text, model: reply ? model : undefined }, agentChat, asked: intent && !this.s.asked.includes(intent) ? [...this.s.asked, intent] : this.s.asked })
    const id = this.newScene()
    // in the middle of the check: answer, then the same question again (or carry on explaining)
    const cur = this.s.q
    if ((this.s.phase === "ask" || this.s.phase === "pictures" || this.s.phase === "reexplain") && cur) return this.speak(text + " " + this.questionText(cur), id, { to: "asked" })
    this.speak(text, id)
  }

  // ---------------- Sarathi: "paisa de doon?" ----------------

  /** after the seal, in a language that has Sarathi's lines */
  private get sarathiOn() {
    return this.s.phase === "sealed" && hasScenarios(this.s.lang)
  }

  private sarathiStart() {
    if (!this.sarathiOn) return
    const due = this.s.loan.dueDay ? daysToDueDay(this.s.loan.dueDay, this.env.now) : null
    this.patch({ sarathi: { draft: emptyDraft(due), step: "cash", decision: null, line: null, other: null, told: null }, answer: null })
    this.sarathiAsk(this.SL.sarathi.start + " ")
  }

  /** The next number, or, with all of them, the answer: a red day goes on to the other lender. */
  private sarathiAsk(preface = "") {
    const sa = this.s.sarathi
    if (!sa) return
    const id = this.newScene()
    const next = sarathiNext(sa.draft)
    this.patch({ silences: 0 })
    if (next) {
      this.patch({ sarathi: { ...sa, step: next, decision: null, line: null } })
      return this.speak(preface + this.SL.sarathi.ask[next], id, { to: "listen" })
    }
    const d = decide(this.s.t, snapOf(sa.draft)!)
    // what she'd like explained again (needs.ts): Sarathi says those rules again whenever it answers
    const weak = againOf(needsOf(this.s.facts, this.s.asked))
    const line = sarathiLine(d, this.s.t, this.s.lang as ScenarioLang, weak)
    if (d.light === "red") {
      this.patch({ sarathi: { ...sa, step: "handoff", decision: d, line, other: null, told: null } })
      return this.speak(`${preface}${line} ${this.SL.sarathi.handoffAsk}`, id, { to: "listen" })
    }
    this.patch({ sarathi: { ...sa, step: "result", decision: d, line } })
    this.speak(preface + line, id)
  }

  /** The number being asked: from a tile, or heard. What was understood is said back before the next question. */
  private sarathiSet(v: number) {
    const sa = this.s.sarathi
    if (!sa || !SARATHI_KEY[sa.step as NumberStep]) return
    const step = sa.step as NumberStep
    // a number she can't mean: the same question again, never a light
    if (!(Number.isFinite(v) && v >= 0) || v > (SARATHI_MOST_DAYS[step] ?? Infinity)) return this.prompt(this.SL.sarathi.ask[step])
    const days = step === "inDays" || step === "due"
    this.patch({ sarathi: { ...sa, draft: { ...sa.draft, [SARATHI_KEY[step]]: Math.round(v) } } })
    const said = days ? whenText(v, this.s.lang as ScenarioLang) : v === 0 ? this.SL.sarathi.ui.none : rupees(v)
    this.sarathiAsk(`${said}${this.SL.stop} `)
  }

  /** "Is that money sure to come?": said back, then the next question or the answer. */
  private sarathiSure(sure: boolean) {
    const sa = this.s.sarathi
    if (!sa || sa.step !== "sure") return
    this.patch({ sarathi: { ...sa, draft: { ...sa.draft, sure } } })
    this.sarathiAsk(`${sure ? this.SL.sarathi.ui.sure : this.SL.sarathi.ui.notSure}${this.SL.stop} `)
  }

  /** She tapped one of her numbers to change it: ask just that one again. */
  private sarathiFix(step: SarathiStep) {
    const sa = this.s.sarathi
    if (!sa || !SARATHI_KEY[step as NumberStep]) return
    const draft: Draft = { ...sa.draft, [SARATHI_KEY[step as NumberStep]]: null, ...(step === "incoming" ? { incomingDaysAway: null, sure: null } : {}) }
    // what was asked before this one stays; the rest are asked again only if still missing
    this.patch({ sarathi: { ...sa, draft, other: null } })
    const id = this.newScene()
    this.patch({ sarathi: { ...this.s.sarathi!, step, decision: null, line: null } })
    this.speak(this.SL.sarathi.ask[step], id, { to: "listen" })
  }

  /** Red, and she brings up a loan someone is offering: ask what it would take back extra. */
  private sarathiCompare() {
    const sa = this.s.sarathi
    if (!sa || sa.decision?.light !== "red" || (sa.step !== "handoff" && sa.step !== "done")) return
    this.patch({ sarathi: { ...sa, step: "other" } })
    this.speak(this.SL.sarathi.otherAsk, this.newScene(), { to: "listen" })
  }

  /** Her figure next to her late fee, as hers; then her yes or no for the officer, unless she gave it. */
  private sarathiOther(v: number | null) {
    const sa = this.s.sarathi
    if (!sa || sa.step !== "other") return
    const next = sa.told === null ? "handoff" : "done"
    this.patch({ sarathi: { ...sa, other: v, step: next } })
    const id = this.newScene()
    const compared = v !== null && v > 0 ? otherLine(this.s.t.lateFee, v, this.s.lang as ScenarioLang) : ""
    if (next === "handoff") return this.speak(`${compared ? compared + " " : ""}${this.SL.sarathi.handoffAsk}`, id, { to: "listen" })
    if (compared) this.speak(compared, id)
  }

  private sarathiHandoff(yes: boolean) {
    const sa = this.s.sarathi
    if (!sa || sa.step !== "handoff") return
    this.patch({ sarathi: { ...sa, step: "done", told: yes } })
    if (yes) this.do({ kind: "support", request: { loanId: this.s.loan.id, lang: this.s.lang, reason: "sarathi", sessionId: this.s.sessionId } })
    const id = this.newScene()
    this.speak(yes ? this.SL.sarathi.handoffYes : this.SL.sarathi.handoffNo, id)
  }

  private sarathiAnswer(alts: string[], auto: boolean) {
    const sa = this.s.sarathi
    if (!sa) return
    const S = this.SL.sarathi
    const asking = sa.step in S.ask ? S.ask[sa.step as SarathiStep] : sa.step === "other" ? S.otherAsk : sa.step === "handoff" ? S.handoffAsk : null
    if (!alts.length) {
      if (!auto || !asking) return
      const silences = this.s.silences + 1
      this.patch({ silences })
      // the tiles are on screen; after one gentle repeat, wait for a tap
      if (silences < 2) this.prompt(asking)
      return
    }
    const c = command(alts[0])
    if (c?.cmd === "repeat" && asking) return this.prompt(asking)
    const text = alts.join(" ")
    const no = alts.some((a) => saysNothing(a) || yesNo(a) === false)
    switch (sa.step) {
      case "cash":
      case "must":
      case "incoming": {
        const hit = pickFromAlternatives(alts, this.s.lang, [])
        if (hit) return this.sarathiSet(hit.value)
        // "paisa nahi hai", "kuch nahi": nothing
        if (no) return this.sarathiSet(0)
        if (asksToPay(text)) return this.sarathiStart()
        return this.prompt(asking!)
      }
      case "inDays":
      case "due": {
        for (const a of alts) {
          const d = daysOf(a, this.s.lang)
          if (d !== null) return this.sarathiSet(d)
        }
        return this.prompt(asking!)
      }
      case "sure": {
        const sure = alts.map(sureOf).find((v) => v !== null) ?? null
        if (sure !== null) return this.sarathiSure(sure)
        if (asksToPay(text)) return this.sarathiStart()
        return this.prompt(asking!)
      }
      case "other": {
        const hit = pickFromAlternatives(alts, this.s.lang, [])
        if (hit && hit.value > 0) return this.sarathiOther(hit.value)
        if (no) return this.sarathiOther(null)
        return this.prompt(S.otherAsk)
      }
      case "handoff": {
        const yn = alts.map(yesNo).find((v) => v !== null) ?? null
        if (yn !== null) return this.sarathiHandoff(yn)
        return this.prompt(this.pack.say.yesNoOnly)
      }
      default:
        // the answer has been given: "paisa de doon?" again starts over, anything else is Ask Samjha's
        return this.askSamjha(text)
    }
  }

  /** Officer explained in person; give the phone back for just the facts that are left. */
  private officerRetry() {
    // after the situations: only what she tried and missed, or asked the officer about; what she was never asked was explained
    const left = factsForOfficer(this.s)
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

  // ---------------- borrower: the scenario check ----------------

  /** The facts required for her before the check can end early (coverage.ts). */
  private get required(): CoverFact[] {
    return requiredFacts(this.s.t, this.s.profile)
  }

  /**
    After a situation: two right in a row end the check once every required fact is shown; three at
    most; three misses on one fact go back to the officer. Otherwise the next situation.
  */
  private scenarioNext() {
    const c = this.s.scen.cover
    if (c.asked > 0 && nextMove(c, this.required) === "finish") return this.finish()
    this.newScenario()
  }

  /**
    A new situation, planned by the coverage engine: the light and number that show the most required
    facts she hasn't shown (a missed one first), a light other than the last one's, a trouble she
    hasn't had, the session's dice breaking ties. The cards for the facts it tests come first, if
    she hasn't heard them yet.
  */
  private newScenario(first = false) {
    const s = this.s
    // switched to a language without situations while one was coming: the five questions instead
    if (!hasScenarios(s.lang)) return this.toRecall()
    const prev = this.current
    const required = this.required
    const plan = planNext(s.scen.cover, required, s.t, s.profile, this.env.rnd, prev?.light)
    const qSeq = s.qSeq + 1
    const sc = makeScenario(s.t, s.profile, this.env.rnd, { id: `sc-${qSeq}`, fact: plan.fact, want: plan.light, late: plan.late, required, shocks: s.scen.list.map((x) => x.shock), light: prev?.light })
    const cards = FACTS.filter((f) => !s.disclosed.includes(f) && [...sc.tests.choice, ...sc.tests.number].some((c) => CARD_OF[c] === f))
    this.patch({ qSeq, q: null, scen: { ...s.scen, list: [...s.scen.list, sc], cards: cards.length ? { list: cards.slice(1), then: first ? "intro" : "scenario" } : null } })
    if (cards.length) return this.showCard(FACTS.indexOf(cards[0]))
    if (first) return this.scenarioIntro()
    this.tellScenario(false)
  }

  /**
    The loan's terms changed after this situation was made from them: nothing graded on the old terms
    counts, and every fact is told again from the new ones. Never a situation on stale terms.
  */
  private restartOnNewTerms() {
    const facts = { ...this.s.facts }
    for (const f of FACTS) facts[f] = { ...facts[f], status: "pending" }
    const id = this.newScene()
    this.patch({ facts, disclosed: [], scen: { list: [], results: [], cover: emptyCoverage(), cards: null }, q: null, phase: "teachIntro", mode: "scenario" })
    this.speak(this.SL.changed, id, { to: "check" })
  }

  /** The card her current situation's choice is about: the instalment (pay now), or the late-fee card (wait, tell the officer). */
  private get choiceCard(): FactId {
    const sc = this.current
    return sc ? CARD_OF[sc.tests.choice[0]] : "lateFee"
  }

  /** One situation's result, for the lender: what it tested and showed (in the facts' own order), never the story or her work. */
  private resultOf(sc: Scenario, choiceOk: boolean, numberOk: boolean | null, ms: number): ScenarioPayload {
    const inOrder = (fs: CoverFact[]) => COVER_FACTS.filter((f) => fs.includes(f))
    return {
      light: sc.light,
      fact: sc.fact,
      choiceOk,
      numberOk,
      ok: choiceOk && numberOk === true,
      ms,
      tests: inOrder([...sc.tests.choice, ...sc.tests.number]),
      shown: inOrder(shownBy(sc.tests, choiceOk, numberOk)),
      rule: sc.expect.rule,
      v: sc.template.version,
      review: REVIEW_STATUS[this.s.lang as ScenarioLang] ?? "drafted",
    }
  }

  /** The situation and its three options (simpler: with the sums done for her); then she chooses. */
  private tellScenario(simpler: boolean, preface?: string) {
    const sc = this.current
    if (!sc) return
    if (isStale(sc, this.s.t)) return this.restartOnNewTerms()
    if (simpler) this.metric({ repeats: this.s.metrics.repeats + 1 })
    const id = this.newScene()
    this.patch({ phase: "choose", silences: 0, hearFails: 0, lastOk: null, heardValue: null, heardText: "", askedAt: this.env.perf })
    const lang = this.s.lang as ScenarioLang
    const story = simpler ? simplerStory(sc, this.s.t, lang) : storyOf(sc, this.s.t, lang)
    this.speak((preface ? preface + " " : "") + story, id, { to: "asked" })
  }

  /**
    Her choice of the three. Right: the number comes next, in the same breath. Wrong: she hears
    the right one and why, and the next situation asks the same number. What to do when the
    instalment is hard to pay is the late-fee card's lesson (grace days, telling the officer
    early), so her choice is an answer on that fact.
  */
  private choose(i: number, heard: string | null, via: Via, clip: string | null) {
    const s = this.s
    const sc = this.current
    if (s.phase !== "choose" || !sc || !(i >= 0 && i <= 2)) return
    if (isStale(sc, s.t)) return this.restartOnNewTerms()
    const ok = i === sc.answer
    const card = this.choiceCard
    const prev = s.facts[card]
    const attempt: Attempt = { q: `${sc.id}:choice`, heard: heard ?? this.SL.ui.tile[sc.options[i]], value: null, ok, grade: ok ? "exact" : "incorrect", via, at: this.env.now - s.started, ms: Math.round(this.env.perf - s.askedAt) }
    // a right choice alone passes nothing (one in three is a guess): its card passes with a right number after it
    const rec: FactRecord = { ...prev, tries: prev.tries + 1, attempts: [...prev.attempts, attempt], status: ok ? prev.status : "pending" }
    const clips = clip ? { ...s.clips, [clipKey(card, rec.attempts.length - 1)]: clip } : s.clips
    this.patch({ facts: { ...s.facts, [card]: rec }, clips })
    if (ok) return this.askQ(scenarioQuestion(sc, s.t, this.env.rnd, `${sc.id}:${sc.fact}`), this.SL.right)
    const L = this.SL
    const id = this.newScene()
    const sc2 = this.s.scen
    this.patch({ scen: { ...sc2, results: [...sc2.results, this.resultOf(sc, false, null, attempt.ms)], cover: addResult(sc2.cover, sc.tests, false, null) }, phase: "reexplain", lastOk: false })
    this.speak([this.pack.say.wrong, L.rightWas(L.ordinal[sc.answer], L.action[sc.options[sc.answer]]), whyLine(sc, s.t, s.lang as ScenarioLang)].join(" "), id, { to: "scenario" })
  }

  /** A situation's number, graded: she hears she's right (or the exact amount, if close), or the right amount. */
  private scenarioNumber(q: Question, value: number | boolean, grade: Grade, attempt: Attempt, rec: FactRecord, clip: string | null) {
    const s = this.s
    const sc = this.current
    if (!sc) return
    if (isStale(sc, s.t)) return this.restartOnNewTerms()
    const ok = understood(grade)
    const choiceMs = FACTS.flatMap((f) => s.facts[f].attempts).find((a) => a.q === `${sc.id}:choice`)?.ms ?? 0
    const clips = clip ? { ...s.clips, [clipKey(q.fact, rec.attempts.length - 1)]: clip } : s.clips
    const result = this.resultOf(sc, true, ok, choiceMs + attempt.ms)
    const id = this.newScene()
    // the choice and its number together: both right, and the choice's card passes too
    const card = this.choiceCard
    const facts = ok && card !== q.fact ? { ...s.facts, [q.fact]: rec, [card]: { ...s.facts[card], status: "passed" as const } } : { ...s.facts, [q.fact]: rec }
    this.patch({ facts, clips, scen: { ...s.scen, results: [...s.scen.results, result], cover: addResult(s.scen.cover, sc.tests, true, ok) }, lastOk: ok, phase: ok ? "correct" : "reexplain" })
    const p = this.pack
    if (ok) {
      const line = grade === "approx" && typeof value === "number" ? SAKHI[s.lang].approx(value, q.expected as number) : p.say.correct[Math.floor(this.env.rnd() * p.say.correct.length)]
      return this.speak(line, id, { to: "scenario" })
    }
    this.speak(p.say.wrong + " " + numberWhy(sc, q, s.t, s.lang as ScenarioLang), id, { to: "scenario" })
  }

  private chooseHeard(alts: string[], via: Via, clip: string | null) {
    const sc = this.current
    if (!sc) return
    if (!alts.length) return this.chooseNotHeard()
    const c = command(alts[0])
    if (c?.cmd === "switchLang" && c.lang) return this.setLang(c.lang)
    if (c?.cmd === "repeat") return this.tellScenario(false)
    if (c?.cmd === "example") return this.tellScenario(true)
    // "I didn't understand" and "I don't know" alike: the sums done for her, once
    if (c?.cmd === "notUnderstood") return this.chooseUnsure()
    for (const a of alts) {
      const i = choiceOf(a, this.s.lang, sc.options)
      if (i !== null) return this.choose(i, a, via, clip)
    }
    this.chooseNotHeard()
  }

  /** Her choice couldn't be made out: the microphone's trouble, never hers. Twice, and the tiles wait for her tap. */
  private chooseNotHeard() {
    const card = this.choiceCard
    const prev = this.s.facts[card]
    const fails = this.s.hearFails + 1
    this.patch({ hearFails: fails, metrics: { ...this.s.metrics, micFails: this.s.metrics.micFails + 1 }, facts: { ...this.s.facts, [card]: { ...prev, unclear: (prev.unclear ?? 0) + 1 } } })
    const id = this.newScene()
    this.speak(this.SL.sayChoice, id, fails >= 2 ? undefined : { to: "listen" })
  }

  /** "I didn't understand" the situation: told again with the sums done for her, once; the second time, the officer explains. Never a wrong answer. */
  private chooseUnsure() {
    const s = this.s
    const card = this.choiceCard
    const prev = s.facts[card]
    const unsure = (prev.unsure ?? 0) + 1
    const checks = { ...s.checks, notSure: s.checks.notSure + 1 }
    if (unsure >= 2) {
      const id = this.newScene()
      this.patch({ checks, facts: { ...s.facts, [card]: { ...prev, unsure, status: "help" } }, phase: "reexplain", lastOk: false })
      return this.speak(SAKHI[s.lang].officerNoted, id, { to: "nextQuestion" })
    }
    this.patch({ checks, facts: { ...s.facts, [card]: { ...prev, unsure } } })
    this.tellScenario(true, this.L.notSure)
  }

  /** The situations can't go on (a language without them): the five questions, for what isn't right yet, each a fresh round. */
  private toRecall() {
    const left = FACTS.filter((f) => this.s.facts[f].status !== "passed")
    const roundStart = { ...this.s.roundStart }
    for (const f of left) roundStart[f] = this.s.facts[f].tries
    this.patch({ mode: "recall", order: shuffle(left, this.env.rnd), roundStart, q: null })
    if (!left.length) return this.finish()
    this.ask(0)
  }

  /**
    Sealed by the situations: two right (the last two, or two of three with the miss put right),
    every number she was asked right in the end, nothing left for the officer. After the
    officer's help: what was left, now right.
  */
  private scenarioSealable() {
    const f = this.s.facts
    const tried = FACTS.filter((x) => f[x].tries > 0)
    if (!tried.length || FACTS.some((x) => f[x].status === "help") || !tried.every((x) => f[x].status === "passed")) return false
    // every fact she missed she later showed (coverage.ts), and two situations right at least
    return this.s.retry || (sealable(this.s.scen.cover) && this.s.scen.results.filter((r) => r.ok).length >= STREAK)
  }

  // ---------------- the microphone ----------------

  /** Hands-free: once Samjha has finished speaking, listen on our own. */
  private autoListen() {
    if (!this.s.handsFree || this.s.phase === "officer") return
    // someone is with her: the mic listens only when she presses it
    if (this.s.consent?.voice === false || this.s.alone === false || this.s.voiceIssue || !this.env.canListen) return
    this.do({ kind: "listen", scene: this.s.scene })
  }

  /** A press on the mic when nothing is listening. */
  private micDown(issue: VoiceIssue | null) {
    const officer = this.s.phase === "officer"
    if (!this.env.canListen) {
      // voice can't work in this browser: say why, and let her answer with pictures instead
      this.patch({ voiceIssue: issue, showKeyboard: true })
      if (!officer && (this.s.phase === "ask" || (this.s.phase === "reexplain" && !this.scenarioActive))) this.pictures()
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
      if (this.s.phase === "ask" || this.s.phase === "confirm" || (this.s.phase === "reexplain" && !this.scenarioActive)) this.pictures()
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
      case "alone": {
        if (quiet) return auto ? this.silence() : undefined
        const yn = alts.map(yesNo).find((v) => v !== null)
        if (typeof yn === "boolean") return this.aloneAnswer(yn)
        return this.prompt(this.pack.say.yesNoOnly)
      }
      case "keep": {
        if (quiet) return auto ? this.silence() : undefined
        const yn = alts.map(yesNo).find((v) => v !== null)
        if (typeof yn === "boolean") return this.keepAnswer(yn)
        return this.prompt(this.pack.say.yesNoOnly)
      }
      case "profile":
        return this.profileAnswer(alts, auto)
      case "intro":
      case "explain": {
        if (quiet) return auto && this.s.phase === "explain" ? this.nextCard() : undefined
        const c = command(alts[0])
        if (!c && this.env.agent && isQuestion(alts[0])) return this.askMidway(alts[0])
        if (c?.cmd === "switchLang" && c.lang) return this.setLang(c.lang)
        if (c?.cmd === "next") return this.nextCard()
        if (c && this.s.phase === "explain") this.noteRevisit(FACTS[this.s.explainIndex])
        if (c?.cmd === "example" && this.s.phase === "explain") return this.example()
        if (c) return this.s.phase === "intro" ? this.herLife() : this.repeatCard()
        return auto ? this.nextCard() : undefined
      }
      case "choose":
        if (quiet && auto) return this.silence()
        return this.chooseHeard(alts, via, clip)
      case "reexplain":
        // a situation's answer was given and is being explained: the next one comes on its own
        if (this.scenarioActive) return
        if (quiet && auto) return this.silence()
        return this.answer(alts, via, clip)
      case "ask":
      case "pictures":
        if (quiet && auto) return this.silence()
        return this.answer(alts, via, clip)
      case "confirm":
        if (quiet && auto) return this.silence()
        return this.confirmBySpeech(alts, via, clip)
      case "sealed":
        if (this.s.sarathi) return this.sarathiAnswer(alts, auto)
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
    // her own question in the middle of the check: Sakhi's agent answers, then asks again. Never graded.
    if (!c && this.env.agent && isQuestion(alts[0])) return this.askMidway(alts[0])
    if (q.life && isLifeLang(this.s.lang)) return this.answerLife(q, alts, via, clip)
    if (q.kind === "number") {
      let hit = pickFromAlternatives(alts, this.s.lang, q.exclude)
      // "nothing extra" is an amount here: no fee inside the grace days, no charge after the window
      if (!hit && q.scenario && (q.fact === "lateFee" || q.fact === "earlyPayoff")) {
        const none = alts.find((a) => saysNothing(a) || yesNo(a) === false)
        if (none) hit = { value: 0, text: none }
      }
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

  /**
    Full or a little less: her words, or an amount. Both at once (the end of the question said
    back) is asked again, never taken as her answer.
  */
  private answerLife(q: Question, alts: string[], via: Via, clip: string | null) {
    const t = this.s.t
    const lang = this.s.lang as Parameters<typeof lifeWord>[0]
    const hit = pickFromAlternatives(alts, lang, q.exclude)
    for (const a of alts) {
      const w = lifeWord(lang, a)
      if (!w) continue
      const clash = w === "both" || (hit && (w === "less") === (hit.value === t.amount))
      if (clash) return this.notHeard(this.pack.say.louder)
      return this.evaluate(w === "less" ? t.inHand : t.amount, a, via, clip)
    }
    if (!hit) return this.notHeard(this.pack.say.louder)
    if (understood(this.gradeOf(q, hit.value)) || via === "typed") return this.evaluate(hit.value, hit.text, via, clip)
    return this.confirm(hit.value, hit.text, via, clip)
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
