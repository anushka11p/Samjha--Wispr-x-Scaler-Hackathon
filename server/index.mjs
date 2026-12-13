/*
  Samjha's small server. One file, no dependencies, Node 22.

  - serves the built app (dist/)
  - /api/tts and /api/stt: Sarvam AI's natural Indian voices, with the key kept here and never
    sent to the browser; every spoken sentence is cached on disk, so a repeat costs nothing
  - /api/sessions: stores each session, and SIGNS each completed record with the lender's key,
    so her QR copy can show "verified by lender"
  - /api/stats, /api/lookup, /api/export.csv: the lender dashboard
  - /api/live: the officer's console and her kiosk, linked by a short code (live.mjs)
  No SARVAM_API_KEY? Everything still starts; the app says "key not set" and uses the phone's
  own voice and Chrome's speech recognition instead.
*/
import { askAgent, agentProvider, startCall, callRoute, callStatus, callEvents } from "./agent.mjs"
import http from "node:http"
import fs from "node:fs"
import path from "node:path"
import crypto from "node:crypto"
import zlib from "node:zlib"
import { fileURLToPath } from "node:url"
import { canonical } from "./canonical.mjs"
import { sampleOverrides, sampleScenarioSessions, sampleSessions, sampleSupport, sampleTally } from "./samples.mjs"
import { applyStatus, claimKiosk, createLive, explained, keyOk, limited, LIMIT_WINDOW, liveForKiosk, liveForOfficer, newCode, normalizeOverride, pruneLive } from "./live.mjs"
import { changed, newRecord, opens, view } from "./learning.mjs"
import { findPhone, isCallId, issuePhone, newDigits, PHONE_TRIES, redeemPhone } from "./phone-line.mjs"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const DIST = process.env.DIST_DIR || path.join(HERE, "..", "dist")
const DATA = process.env.DATA_DIR || path.join(HERE, "..", "data")
const PORT = Number(process.env.PORT || 8080)
const KEY = (process.env.SARVAM_API_KEY || "").trim()
const SARVAM = "https://api.sarvam.ai"
const TTS_MODEL = process.env.SARVAM_TTS_MODEL || "bulbul:v3"
const STT_MODEL = process.env.SARVAM_STT_MODEL || "saaras:v4"
export const VOICES = ["priya", "kavya", "neha", "ritu", "simran", "shreya"] // first = default
const LANG_CODE = { hi: "hi-IN", mr: "mr-IN", ta: "ta-IN", kn: "kn-IN", bn: "bn-IN", te: "te-IN", gu: "gu-IN", pa: "pa-IN", ml: "ml-IN", or: "od-IN", en: "en-IN" }

fs.mkdirSync(path.join(DATA, "tts-cache"), { recursive: true })

// ---------------------------------------------------------------- signing key (the lender's)
function signingKey() {
  if (process.env.LENDER_SIGNING_KEY) return process.env.LENDER_SIGNING_KEY
  const f = path.join(DATA, "signing.key")
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString("hex"), { mode: 0o600 })
  return fs.readFileSync(f, "utf8").trim()
}
const SIGN_KEY = signingKey()
const sign = (hash) => crypto.createHmac("sha256", SIGN_KEY).update(hash).digest("hex")
const sha256 = (s) => crypto.createHash("sha256").update(s).digest("hex")

// ---------------------------------------------------------------- sessions store
const STORE = path.join(DATA, "sessions.json")
let sessions = []
try {
  sessions = JSON.parse(fs.readFileSync(STORE, "utf8"))
} catch {
  sessions = []
}
if (!sessions.length && process.env.SEED_SAMPLES !== "0") sessions = [...sampleSessions(), ...sampleScenarioSessions()]
else sessions = refreshSamples(sessions)
/**
  Samples stored by an older version (before the situation check, or before time was measured)
  are made again; her real sessions stay as they were. Samples deleted on purpose don't come back.
*/
export function refreshSamples(list) {
  if (!list.some((x) => x.sample)) return list
  const old = !list.some((x) => x.sample && x.mode === "scenario") || list.some((x) => x.sample && !x.metrics)
  return old ? [...list.filter((x) => !x.sample), ...sampleSessions(), ...sampleScenarioSessions()] : list
}

function save() {
  const tmp = STORE + ".tmp"
  fs.writeFileSync(tmp, JSON.stringify(sessions))
  fs.renameSync(tmp, STORE)
}

// the support queue (Sarathi, with her yes) and the running totals by kind of work
const SUPPORT_STORE = path.join(DATA, "support.json")
const TALLY_STORE = path.join(DATA, "tally.json")
const readStore = (f, empty) => {
  try {
    return JSON.parse(fs.readFileSync(f, "utf8"))
  } catch {
    return empty
  }
}
const writeStore = (f, v) => {
  fs.writeFileSync(f + ".tmp", JSON.stringify(v))
  fs.renameSync(f + ".tmp", f)
}
let support = readStore(SUPPORT_STORE, [])
/** real: what phones sent; sample: the demo's, cleared with the sample sessions */
let tally = readStore(TALLY_STORE, { real: {}, sample: {} })
if (!support.length && sessions.some((x) => x.sample)) support = sampleSupport()
if (!Object.keys(tally.sample).length && sessions.some((x) => x.sample)) tally.sample = sampleTally()
// the officer's overrides: a typed reason each, shown on the dashboard as a flag
const OVERRIDE_STORE = path.join(DATA, "overrides.json")
let overrides = readStore(OVERRIDE_STORE, null)
if (overrides === null) overrides = sessions.some((x) => x.sample) ? sampleOverrides() : []
// live sessions (console and kiosk): memory only, forgotten two hours after the last news
const live = new Map()
// what she'd like explained again (server/learning.mjs): hers, its own file, read only with her key
const LEARNING_STORE = path.join(DATA, "learning.json")
let learning = readStore(LEARNING_STORE, {})

/*
  Data retention: RETENTION_DAYS=N deletes real sessions that ended more than N days ago, at start
  and every six hours. Unset or 0 keeps everything (the lender's own retention policy applies).
  Sample sessions are never touched: they hold no one's data.
*/
const RETENTION_DAYS = Number(process.env.RETENTION_DAYS) || 0
export function expired(list, days, now = Date.now()) {
  if (!(days > 0)) return []
  const cutoff = now - days * 86400000
  return list.filter((s) => !s.sample && (s.ended || s.started || 0) < cutoff)
}
function prune() {
  const old = new Set(expired(sessions, RETENTION_DAYS).map((s) => s.id))
  if (!old.size) return
  sessions = sessions.filter((s) => !old.has(s.id))
  console.log(`[retention] removed ${old.size} session(s) older than ${RETENTION_DAYS} days`)
}
prune()
save()
if (RETENTION_DAYS > 0) setInterval(() => (prune(), save()), 6 * 3600000).unref()

// ---------------------------------------------------------------- helpers
function json(res, code, body) {
  const s = JSON.stringify(body)
  res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" })
  res.end(s)
}
function readBody(req, limit = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on("data", (c) => {
      size += c.length
      if (size > limit) {
        reject(new Error("too large"))
        req.destroy()
      } else chunks.push(c)
    })
    req.on("end", () => resolve(Buffer.concat(chunks)))
    req.on("error", reject)
  })
}
async function readJson(req) {
  return JSON.parse((await readBody(req, 2 * 1024 * 1024)).toString("utf8") || "{}")
}

// ---------------------------------------------------------------- Sarvam: text-to-speech
async function tts(req, res) {
  if (!KEY) return json(res, 503, { error: "key_not_set", message: "SARVAM_API_KEY is not set on the server" })
  const { text = "", lang = "hi", speaker = VOICES[0], pace = 0.9 } = await readJson(req)
  const clean = String(text).slice(0, 2400)
  if (!clean.trim()) return json(res, 400, { error: "empty" })
  const voice = VOICES.includes(speaker) ? speaker : VOICES[0]
  const p = Math.min(1.6, Math.max(0.6, Number(pace) || 0.95))
  const id = sha256(JSON.stringify([TTS_MODEL, voice, lang, p, clean]))
  const file = path.join(DATA, "tts-cache", id + ".mp3")
  if (fs.existsSync(file)) {
    res.writeHead(200, { "content-type": "audio/mpeg", "x-samjha-cache": "hit", "cache-control": "public, max-age=31536000, immutable" })
    return fs.createReadStream(file).pipe(res)
  }
  const r = await fetch(`${SARVAM}/text-to-speech`, {
    method: "POST",
    headers: { "api-subscription-key": KEY, "content-type": "application/json" },
    body: JSON.stringify({
      text: clean,
      language_code: LANG_CODE[lang] || "hi-IN",
      model: TTS_MODEL,
      speaker: voice,
      pace: p,
      output_audio_codec: "mp3",
      speech_sample_rate: 24000,
      enable_preprocessing: true,
    }),
  })
  if (!r.ok) {
    const detail = await r.text()
    console.error("[tts]", r.status, detail.slice(0, 300))
    return json(res, r.status === 402 ? 402 : 502, { error: r.status === 402 ? "credits_exhausted" : "tts_failed", status: r.status })
  }
  const body = await r.json()
  const audio = Buffer.concat((body.audios || []).map((a) => Buffer.from(a, "base64")))
  fs.writeFileSync(file, audio)
  res.writeHead(200, { "content-type": "audio/mpeg", "x-samjha-cache": "miss", "cache-control": "public, max-age=31536000, immutable" })
  res.end(audio)
}

/** Sarvam's voice for a real phone call: 8 kHz WAV, the phone line's own rate (24 kHz MP3 plays as silence on calls). */
async function synth(text, lang = "hi") {
  if (!KEY) return null
  const clean = String(text).slice(0, 2400)
  const voice = VOICES[0], p = 1
  const id = sha256(JSON.stringify([TTS_MODEL, voice, lang, p, "call-wav-8k", clean]))
  const file = path.join(DATA, "tts-cache", id + ".wav")
  if (fs.existsSync(file)) return fs.readFileSync(file)
  const r = await fetch(`${SARVAM}/text-to-speech`, {
    method: "POST",
    headers: { "api-subscription-key": KEY, "content-type": "application/json" },
    body: JSON.stringify({ text: clean, language_code: LANG_CODE[lang] || "hi-IN", model: TTS_MODEL, speaker: voice, pace: p, output_audio_codec: "wav", speech_sample_rate: 8000, enable_preprocessing: true }),
  })
  if (!r.ok) return null
  const body = await r.json()
  const audio = Buffer.concat((body.audios || []).map((a) => Buffer.from(a, "base64")))
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, audio)
  return audio
}

// ---------------------------------------------------------------- Sarvam: speech-to-text
/*
  Her answer is written down twice, at the same time:
    - "verbatim": her words as words ("अडीच हजार"), which Samjha's own number grammar reads.
    - "transcribe": Sarvam turns numbers into digits ("2500"), used only when the words hold no number.
  Words come first because Sarvam's own digit conversion got Marathi "अडीच हजार" wrong (25,000)
  in our test of 72 spoken answers. We never send "keyterms": those hints would be the loan's
  own numbers, i.e. the right answers, and in that test they made the model hear other loan
  figures in what she said. The recogniser must not be told what she is supposed to say.
*/
async function sarvamStt(audio, type, ext, lang, mode) {
  const form = new FormData()
  form.append("file", new Blob([audio], { type }), `answer.${ext}`)
  form.append("model", STT_MODEL)
  form.append("language_code", LANG_CODE[lang] || "unknown")
  if (STT_MODEL === "saaras:v4") form.append("mode", mode)
  const r = await fetch(`${SARVAM}/speech-to-text`, { method: "POST", headers: { "api-subscription-key": KEY }, body: form })
  if (!r.ok) {
    const detail = await r.text()
    console.error(`[stt ${mode}]`, r.status, detail.slice(0, 300))
    return { ok: false, status: r.status }
  }
  const body = await r.json()
  return { ok: true, transcript: String(body.transcript || "").trim(), language: body.language_code || null }
}

async function stt(req, res, url) {
  if (!KEY) return json(res, 503, { error: "key_not_set" })
  const lang = url.searchParams.get("lang") || "hi"
  const audio = await readBody(req)
  if (audio.length < 1200) return json(res, 200, { transcript: "", alternatives: [] })
  const type = (req.headers["content-type"] || "audio/webm").split(";")[0]
  const ext = type.includes("ogg") ? "ogg" : type.includes("mp4") ? "m4a" : type.includes("wav") ? "wav" : "webm"
  const [words, digits] = await Promise.all([
    sarvamStt(audio, type, ext, lang, "verbatim"),
    sarvamStt(audio, type, ext, lang, "transcribe"),
  ])
  if (!words.ok && !digits.ok) {
    const credits = words.status === 402 || digits.status === 402
    return json(res, credits ? 402 : 502, { error: credits ? "credits_exhausted" : "stt_failed", status: words.status })
  }
  const alternatives = [...new Set([words, digits].filter((x) => x.ok && x.transcript).map((x) => x.transcript))]
  json(res, 200, { transcript: alternatives[0] || "", alternatives, language: words.language || digits.language || null })
}

// ---------------------------------------------------------------- sessions, signing, rewards
const voucher = (seed) => "RC20-" + sha256(seed + SIGN_KEY).slice(0, 8).toUpperCase().replace(/(.{4})/, "$1-")

/** A session as the server keeps it: known fields only, no transcript. Exported for tests. */
export function normalizeSession(s) {
  const entry = {
    id: String(s.id),
    loanId: String(s.loanId),
    lender: String(s.lender || ""),
    officer: String(s.officer || ""),
    branch: String(s.branch || ""),
    borrower: String(s.borrower || ""),
    lang: String(s.lang || ""),
    voice: String(s.voice || "browser"),
    consentVoice: !!s.consentVoice,
    keepAudio: !!s.keepAudio,
    consentAt: typeof s.consentAt === "string" ? s.consentAt.slice(0, 30) : null,
    kfs: typeof s.kfs === "string" ? s.kfs.slice(0, 64) : "",
    // sealed: all five said back. handback: the officer has facts to explain. incomplete: stopped partway
    outcome: s.outcome === "sealed" ? "sealed" : s.outcome === "incomplete" ? "incomplete" : "handback",
    started: Number(s.started) || Date.now(),
    ended: Number(s.ended) || Date.now(),
    facts: Array.isArray(s.facts) ? s.facts.slice(0, 5).map(cleanFact) : [],
    checks: cleanChecks(s.checks),
    // the check she did: the five questions, or situations from her life (scenarios.ts)
    mode: s.mode === "scenario" ? "scenario" : "recall",
    scenarios: s.mode === "scenario" && Array.isArray(s.scenarios) ? s.scenarios.slice(0, 3).map(cleanScenario) : [],
    // time and effort, measured apart: counts and durations, each copied by name
    metrics: cleanMetrics(s.metrics),
    received: Date.now(),
    sample: false,
  }
  // a session is never "completed" while a fact is unresolved. In the scenario check a fact she was
  // never asked was explained, not failed: every fact she was asked must be right, and there must be one
  const counted = entry.facts.filter((f) => countsIn(entry, f))
  if (entry.outcome === "sealed" && (counted.some((f) => !f.passed) || (entry.mode === "scenario" && !counted.length))) entry.outcome = "handback"
  entry.flags = flagsOf(entry)
  entry.needsReview = entry.outcome !== "sealed" || entry.flags.length > 0
  return entry
}

/** The same session sent again (after the officer's help, or from the outbox) replaces the old one. */
export const upsertSession = (list, entry) => [...list.filter((x) => x.id !== entry.id), entry]

async function addSession(req, res) {
  const s = await readJson(req)
  if (!s || typeof s !== "object" || !s.id || !s.loanId) return json(res, 400, { error: "bad_session" })
  const out = { id: String(s.id), signed: false }
  const entry = normalizeSession(s)
  if (s.record && s.hash && entry.outcome === "sealed") {
    const recomputed = sha256(canonical(s.record))
    if (recomputed !== s.hash) return json(res, 422, { error: "hash_mismatch", message: "The record does not match its code" })
    entry.record = s.record
    entry.hash = s.hash
    entry.signature = sign(s.hash)
    entry.signedAt = Date.now()
    entry.voucher = voucher(s.hash)
    Object.assign(out, { signed: true, signature: entry.signature, signedAt: entry.signedAt, voucher: entry.voucher })
  }
  sessions = upsertSession(sessions, entry)
  save()
  json(res, 200, out)
}

function verify(res, url) {
  const hash = url.searchParams.get("hash") || ""
  const s = sessions.find((x) => x.hash === hash)
  if (!s) return json(res, 200, { found: false })
  const ok = s.signature === sign(hash)
  json(res, 200, { found: true, valid: ok, signedAt: s.signedAt, loanId: s.loanId, lender: s.lender, officer: s.officer, voucher: s.voucher })
}

const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0)
const FACT_SET = new Set(["inHand", "monthly", "total", "lateFee", "earlyPayoff"])
const factOr = (f) => (FACT_SET.has(f) ? f : "")

/**
  The checks that catch a "yes" without understanding, none of which costs her a question. Copied
  by name: nothing about her money is kept, not even an affordability level an older app may still
  send (domains.ts). trap is her first answer to the yes-or-no question whose answer was "no".
  Exported for tests.
*/
export function cleanChecks(c) {
  if (!c || typeof c !== "object") return null
  return {
    trap: c.trap && factOr(c.trap.fact) ? { fact: c.trap.fact, agreed: !!c.trap.agreed } : null,
    notSure: Math.min(50, num(c.notSure)),
    aprGap: c.aprGap && num(c.aprGap.printed) > 0 && num(c.aprGap.computed) > 0 ? { printed: num(c.aprGap.printed), computed: num(c.aprGap.computed) } : null,
    officerAway: !!c.officerAway,
  }
}

/** Why a session needs a person to look, beyond unresolved facts. */
export function flagsOf(s) {
  const c = s.checks
  if (!c) return []
  const out = []
  if (c.trap?.agreed) out.push("agreed-to-wrong")
  if (c.aprGap) out.push("apr-mismatch")
  return out
}
/** A fact counts toward the outcome and the dashboard if she was asked it: in the scenario check, some are only explained. */
export const countsIn = (s, f) => s.mode !== "scenario" || f.tries > 0
/** The facts she was asked (all five, outside the scenario check). */
const askedFacts = (s) => s.facts.filter((f) => countsIn(s, f))

const LIGHTS = ["green", "amber", "red"]
/** One situation, known fields only: never the story, the trouble or her kind of work. */
/** The facts a situation can test, the rules behind its number, and the review states of its lines (coverage.ts, scenarios.ts, scenario-lines.ts). */
export const COVER_FACTS = ["instalment", "lateFee", "grace", "contact", "total", "earlyPayoff"]
export const RULES = ["inGrace", "afterGrace", "instalment", "total", "payoffCharged", "payoffFree"]
export const REVIEWS = ["team", "drafted", "reviewed"]

function cleanScenario(x) {
  const tests = Array.isArray(x?.tests) ? COVER_FACTS.filter((f) => x.tests.includes(f)) : []
  return {
    light: LIGHTS.includes(x?.light) ? x.light : "red",
    fact: factOr(x?.fact),
    choiceOk: !!x?.choiceOk,
    numberOk: typeof x?.numberOk === "boolean" ? x.numberOk : null,
    ok: !!x?.ok,
    ms: num(x?.ms),
    tests,
    // shown only among what it tested
    shown: Array.isArray(x?.shown) ? tests.filter((f) => x.shown.includes(f)) : [],
    rule: RULES.includes(x?.rule) ? x.rule : null,
    v: Number.isInteger(x?.v) && x.v > 0 ? x.v : 0,
    // a review state it doesn't know is read as not reviewed
    review: REVIEWS.includes(x?.review) ? x.review : "drafted",
  }
}

/** A whole number in range, or unknown: a duration over an hour or a count over a thousand can't be right. */
const whole = (x, most) => (typeof x === "number" && Number.isInteger(x) && x >= 0 && x <= most ? x : null)
const HOUR = 3_600_000
function cleanMetrics(m) {
  return { profileMs: whole(m?.profileMs, HOUR), checkMs: whole(m?.checkMs, HOUR), repeats: whole(m?.repeats, 1000), micFails: whole(m?.micFails, 1000) }
}

/** Only known fields, as numbers and flags: no transcript ever reaches the dashboard. */
function cleanFact(f) {
  const grades = Array.isArray(f?.grades) ? f.grades.filter((g) => ["exact", "approx", "incorrect"].includes(g)).slice(0, 10) : []
  return {
    f: String(f?.f || ""),
    tries: num(f?.tries),
    firstTry: !!f?.firstTry,
    passed: !!f?.passed,
    grade: f?.grade === "approx" ? "approx" : f?.grade === "exact" ? "exact" : f?.passed ? "exact" : null,
    grades,
    disclosed: f?.disclosed !== false,
    unclear: num(f?.unclear),
    askedOfficer: !!f?.askedOfficer,
    helped: !!f?.helped,
    ms: Array.isArray(f?.ms) ? f.ms.slice(0, 10).map(num) : [],
    via: Array.isArray(f?.via) ? f.via.slice(0, 10).map(String) : [],
  }
}


function lookup(res, url) {
  const q = (url.searchParams.get("loan") || "").trim().toLowerCase()
  if (!q) return json(res, 400, { error: "loan id needed" })
  const hits = sessions
    .filter((s) => s.loanId.toLowerCase() === q)
    .sort((a, b) => b.ended - a.ended)
    .map((s) => ({ ...s, signatureValid: s.hash ? s.signature === sign(s.hash) : null }))
  json(res, 200, { sessions: hits })
}

const FACT_IDS = ["inHand", "monthly", "total", "lateFee", "earlyPayoff"]
// what each question checks: recall of an amount, or the meaning of a term (mirrors CHECK in src/lib/kfs.ts)
export const CHECK = { inHand: "recall", monthly: "recall", total: "meaning", lateFee: "recall", earlyPayoff: "meaning" }
const unclearOf = (s) => s.facts.reduce((a, f) => a + (f.unclear || 0), 0)
/** Speech couldn't make out her answer twice or more: a recognition problem, not hers. */
const speechIssue = (s) => unclearOf(s) >= 2
const gradeOf = (f) => (f.passed ? f.grade || "exact" : null)

// ---------------------------------------------------------------- support queue
/*
  Sarathi's red day, with her yes: a person from the lender calls her before the due date. A SUPPORT
  queue, never collections: it holds who, in what language and why, and never an amount she said.
*/
export const SUPPORT_REASONS = ["sarathi", "twoLate", "noMoney"]
export function normalizeSupport(b, now = Date.now()) {
  if (!b || typeof b !== "object" || !SUPPORT_REASONS.includes(b.reason)) return null
  const loanId = typeof b.loanId === "string" ? b.loanId.trim().slice(0, 40) : ""
  if (!loanId) return null
  const sessionId = typeof b.sessionId === "string" ? b.sessionId.slice(0, 64) : ""
  const lang = typeof b.lang === "string" && /^[a-z]{2}$/.test(b.lang) ? b.lang : "hi"
  return { id: sha256(`${loanId}|${sessionId}|${b.reason}`).slice(0, 16), loanId, sessionId, lang, reason: b.reason, at: now, status: "open" }
}
/** The same ask sent again (from the phone's outbox) is the same entry. */
export const addSupport = (list, e) => (list.some((x) => x.id === e.id) ? list : [...list, e])

// ---------------------------------------------------------------- by kind of work
/*
  Running totals only: the phone sends her kind of work and whether the session sealed, in batches,
  with no loan, no session and no time; the server keeps two numbers per kind and nothing else.
*/
const addCounts = (acc, k, v) => ({ ...acc, [k]: { sessions: (acc[k]?.sessions ?? 0) + (v?.sessions ?? 0), sealed: (acc[k]?.sealed ?? 0) + (v?.sealed ?? 0) } })
/** No count is shown for a group smaller than this (src/lib/domains.ts says the same). */
export const MIN_COHORT = 5
export const ARCHETYPES = ["dairy", "vendor", "tailoring", "dailyWage", "farming", "kirana", "salaried", "other"]
export function addTally(t, item) {
  if (!item || !ARCHETYPES.includes(item.archetype)) return t
  const c = t[item.archetype] ?? { sessions: 0, sealed: 0 }
  return { ...t, [item.archetype]: { sessions: c.sessions + 1, sealed: c.sealed + (item.sealed ? 1 : 0) } }
}

export function stats(all, includeSamples = true, extra = {}) {
  const list = includeSamples ? all : all.filter((s) => !s.sample)
  const n = list.length
  const sealed = list.filter((s) => s.outcome === "sealed")
  const handback = list.filter((s) => s.outcome === "handback")
  const incomplete = list.filter((s) => s.outcome === "incomplete")
  const perFact = FACT_IDS.map((f) => {
    const rows = list.flatMap((s) => s.facts.filter((x) => x.f === f && countsIn(s, x)))
    const first = rows.filter((r) => r.firstTry).length
    const help = rows.filter((r) => !r.passed).length
    const approx = rows.filter((r) => gradeOf(r) === "approx").length
    const clarified = rows.filter((r) => r.tries > 1 || r.helped || r.askedOfficer).length
    const unclear = rows.reduce((a, r) => a + (r.unclear || 0), 0)
    const k = rows.length || 1
    return { fact: f, check: CHECK[f], asked: rows.length, firstTry: first / k, needsOfficer: help / k, approx: approx / k, clarified: clarified / k, unclearPer: unclear / k, open: help }
  })
  // understanding, split: did she remember the amounts, and did she understand what the terms mean
  const understanding = {}
  for (const c of ["recall", "meaning"]) {
    const rows = list.flatMap((s) => s.facts.filter((f) => CHECK[f.f] === c && countsIn(s, f)))
    understanding[c] = { asked: rows.length, firstTry: rows.length ? rows.filter((f) => f.firstTry).length / rows.length : 0, understood: rows.length ? rows.filter((f) => f.passed).length / rows.length : 0 }
  }
  const confusing = [...perFact].sort((a, b) => a.firstTry - b.firstTry)[0] || null
  // is she really following, or saying yes? only sessions that ran the checks count
  const withChecks = list.filter((s) => s.checks)
  const rate = (rows, pred) => (rows.length ? rows.filter(pred).length / rows.length : 0)
  const traps = withChecks.filter((s) => s.checks.trap)
  const honesty = {
    sessions: withChecks.length,
    trapAsked: traps.length,
    trapCaught: rate(traps, (s) => !s.checks.trap.agreed),
    notSure: withChecks.reduce((a, s) => a + s.checks.notSure, 0),
    officerAway: rate(withChecks, (s) => s.checks.officerAway),
    aprMismatch: withChecks.filter((s) => s.checks.aprGap).length,
  }
  const flagged = list.filter(coaching)
  // the officer stopped the check, with a reason: a flag next to the coaching flag
  const overrideList = (extra.overrides ?? []).filter((x) => includeSamples || !x.sample).sort((a, b) => b.at - a.at)
  // officer coaching: what to explain better and the audit flags. No time, no pass rate, no
  // first-try rate: a faster officer is not a better one, and handing a hard case back is the job
  const officers = {}
  const officerRow = (name, branch) => {
    const o = (officers[name || "—"] ||= { officer: name || "—", branch, sessions: 0, facts: 0, flags: 0, overrides: 0, gaps: {} })
    if (!o.branch && branch) o.branch = branch
    return o
  }
  for (const x of overrideList) officerRow(x.officer, x.branch).overrides++
  for (const s of list) {
    const o = officerRow(s.officer, s.branch)
    o.sessions++
    for (const f of askedFacts(s)) {
      o.facts++
      if (!f.firstTry) o.gaps[f.f] = (o.gaps[f.f] || 0) + 1
    }
    if (coaching(s)) o.flags++
  }
  const board = Object.values(officers)
    .map(({ gaps, ...o }) => {
      const top = Object.entries(gaps).sort((a, b) => b[1] - a[1])[0]
      return { ...o, focus: top ? top[0] : null }
    })
    .sort((a, b) => a.officer.localeCompare(b.officer))
  // where disclosure needs work, by branch: the facts that needed a second explanation, as a share
  // of the branch's sessions. A branch with fewer than MIN_COHORT sessions is held back
  const byBranch = {}
  for (const s of list) {
    if (!s.branch) continue
    const b = (byBranch[s.branch] ||= { branch: s.branch, sessions: 0, clarified: {} })
    b.sessions++
    for (const f of askedFacts(s)) if (f.tries > 1 || f.helped || f.askedOfficer) b.clarified[f.f] = (b.clarified[f.f] || 0) + 1
  }
  const branchRows = Object.values(byBranch).sort((a, b) => a.branch.localeCompare(b.branch))
  const branches = branchRows
    .filter((b) => b.sessions >= MIN_COHORT)
    .map((b) => ({
      branch: b.branch,
      sessions: b.sessions,
      clarify: FACT_IDS.filter((f) => b.clarified[f])
        .map((f) => ({ fact: f, share: b.clarified[f] / b.sessions }))
        .sort((x, y) => y.share - x.share),
    }))
  const langs = {}
  const byLang = {}
  for (const s of list) {
    langs[s.lang] = (langs[s.lang] || 0) + 1
    const L = (byLang[s.lang] ||= { lang: s.lang, sessions: 0, sealed: 0, facts: 0, firstTry: 0, unclear: 0, speech: 0, approx: 0, unresolved: 0 })
    L.sessions++
    if (s.outcome === "sealed") L.sealed++
    if (speechIssue(s)) L.speech++
    L.unclear += unclearOf(s)
    for (const f of askedFacts(s)) {
      L.facts++
      if (f.firstTry) L.firstTry++
      if (gradeOf(f) === "approx") L.approx++
      if (!f.passed && s.outcome !== "sealed") L.unresolved++
    }
  }
  const languages = Object.values(byLang)
    .map((L) => ({ lang: L.lang, sessions: L.sessions, sealedRate: L.sealed / L.sessions, firstTry: L.facts ? L.firstTry / L.facts : 0, approx: L.facts ? L.approx / L.facts : 0, unclearPerSession: L.unclear / L.sessions, speechIssues: L.speech, unresolved: L.unresolved }))
    .sort((a, b) => b.sessions - a.sessions)
  // the situations, by Sarathi's light: did she choose right, and then the number
  const scen = list.filter((s) => s.mode === "scenario")
  const howWent = (rows) => {
    const numbered = rows.filter((x) => x.choiceOk && x.numberOk !== null)
    return { asked: rows.length, choiceRight: rows.length ? rows.filter((x) => x.choiceOk).length / rows.length : 0, numberRight: numbered.length ? numbered.filter((x) => x.numberOk).length / numbered.length : 0 }
  }
  const byLight = Object.fromEntries(LIGHTS.map((l) => [l, howWent(scen.flatMap((s) => s.scenarios.filter((x) => x.light === l)))]))
  // which situations exposed misunderstanding: by the rule from her paper that each one tested
  const byRule = Object.fromEntries(RULES.map((r) => [r, howWent(scen.flatMap((s) => s.scenarios.filter((x) => x.rule === r)))]))
  // time and effort, measured apart: medians of the sessions that measured each, never an average
  // a few long sessions can drag, and never by officer. Targets, not claims (README)
  const median = (xs) => {
    const v = [...xs].sort((a, b) => a - b)
    const m = v.length >> 1
    return v.length ? (v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2) : null
  }
  const measured = (k) => list.map((s) => s.metrics?.[k]).filter((x) => typeof x === "number")
  const perSession = (k) => {
    const xs = measured(k)
    return { perSession: xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null, n: xs.length }
  }
  const elapsed = list.map((s) => s.ended - s.started).filter((ms) => ms > 0 && ms < HOUR)
  const time = {
    profile: { ms: median(measured("profileMs")), n: measured("profileMs").length },
    check: { ms: median(measured("checkMs")), n: measured("checkMs").length },
    elapsed: { ms: median(elapsed), n: elapsed.length },
    repeats: perSession("repeats"),
    micFails: perSession("micFails"),
  }
  const minutesOf = (mode) => {
    // older sessions carry no mode: they were the five questions
    const m = list.filter((s) => (s.mode === "scenario" ? "scenario" : "recall") === mode).map((s) => (s.ended - s.started) / 60000).filter((x) => x > 0 && x < 60)
    return m.length ? m.reduce((a, b) => a + b, 0) / m.length : 0
  }
  const sup = (extra.support ?? []).filter((x) => includeSamples || !x.sample)
  const counts = Object.entries(extra.tally ?? {}).reduce((acc, [k, v]) => addCounts(acc, k, v), {})
  const totals = includeSamples ? Object.entries(extra.sampleTally ?? {}).reduce((acc, [k, v]) => addCounts(acc, k, v), counts) : counts
  const byKind = Object.entries(totals)
    .map(([archetype, c]) => ({ archetype, sessions: c.sessions, sealedRate: c.sessions ? c.sealed / c.sessions : 0 }))
    .sort((a, b) => b.sessions - a.sessions)
  return {
    support: {
      open: sup.filter((x) => x.status === "open").length,
      done: sup.filter((x) => x.status === "done").length,
      byReason: Object.fromEntries(SUPPORT_REASONS.map((r) => [r, sup.filter((x) => x.reason === r).length])),
    },
    scenario: { sessions: scen.length, byLight, byRule },
    time,
    branches,
    branchesHidden: branchRows.length - branches.length,
    minutesByMode: { recall: minutesOf("recall"), scenario: minutesOf("scenario") },
    // a kind of work with fewer than MIN_COHORT sessions is held back: a group of one is a person
    byArchetype: byKind.filter((r) => r.sessions >= MIN_COHORT),
    byArchetypeHidden: byKind.filter((r) => r.sessions < MIN_COHORT).length,
    sessions: n,
    samples: all.filter((s) => s.sample).length,
    sealed: sealed.length,
    sealedRate: n ? sealed.length / n : 0,
    // P12: the five counts the lender watches
    completed: sealed.length,
    needingHelp: handback.length,
    incomplete: incomplete.length,
    unresolvedGaps: list.filter((s) => s.outcome !== "sealed").reduce((a, s) => a + askedFacts(s).filter((f) => !f.passed).length, 0),
    speechIssues: list.filter(speechIssue).length,
    vouchers: sealed.filter((s) => s.voucher).length,
    perFact,
    understanding,
    honesty,
    confusing,
    flagged: flagged.map((s) => ({ id: s.id, loanId: s.loanId, officer: s.officer, medianMs: medianMs(s) })),
    overrides: overrideList.slice(0, 50),
    officers: board,
    langs,
    languages,
    recent: [...list]
      .sort((a, b) => b.ended - a.ended)
      .slice(0, 12)
      .map((s) => ({
        id: s.id,
        loanId: s.loanId,
        borrower: s.borrower,
        officer: s.officer,
        outcome: s.outcome,
        lang: s.lang,
        ended: s.ended,
        sample: s.sample,
        signed: !!s.signature,
        consent: s.consentVoice ? (s.keepAudio ? "voice+audio" : "voice") : "no voice",
        disclosed: s.facts.filter((f) => f.disclosed !== false).length,
        exact: s.facts.filter((f) => gradeOf(f) === "exact").length,
        approx: s.facts.filter((f) => gradeOf(f) === "approx").length,
        open: askedFacts(s).filter((f) => !f.passed).length,
        helped: s.facts.filter((f) => f.helped || f.askedOfficer).length,
        unclear: unclearOf(s),
        needsReview: s.outcome !== "sealed" || askedFacts(s).some((f) => !f.passed) || flagsOf(s).length > 0,
        flags: flagsOf(s),
        qr: s.outcome === "sealed" && !!s.hash,
      })),
  }
}
function medianMs(s) {
  const ms = s.facts.flatMap((f) => f.ms || []).sort((a, b) => a - b)
  return ms.length ? ms[Math.floor(ms.length / 2)] : null
}
/** Coaching shows up as instant, perfect answers: everything she was asked (all five, or the situations' facts) first try, median under 1.5 s. */
function coaching(s) {
  const m = medianMs(s)
  const facts = askedFacts(s)
  const all = s.mode === "scenario" ? facts.length >= 2 : facts.length === 5
  return all && facts.every((f) => f.firstTry) && m !== null && m < 1500
}

/** Blank where it wasn't measured: an older app, a skipped profile, a check that stopped partway. */
const secondsAndCounts = (m) => [m?.profileMs, m?.checkMs].map((ms) => (typeof ms === "number" ? Math.round(ms / 1000) : "")).concat([m?.repeats, m?.micFails].map((n) => (typeof n === "number" ? n : "")))

function csv(res) {
  const rows = [
    ["session", "loan_id", "borrower", "officer", "branch", "language", "started", "outcome", "needs_review", "minutes", "consent_voice", "keep_audio", "consent_at", "kfs", "facts_disclosed", "exact", "approx", "unresolved", "officer_helped", "unclear_answers", "first_try_facts", "signed", "voucher", "sample", "profile_seconds", "check_seconds", "repeats", "mic_failures"],
  ]
  for (const s of sessions)
    rows.push([
      s.id, s.loanId, s.borrower, s.officer, s.branch, s.lang, new Date(s.started).toISOString(), s.outcome,
      s.outcome !== "sealed" || askedFacts(s).some((f) => !f.passed) ? "yes" : "no",
      ((s.ended - s.started) / 60000).toFixed(1),
      s.consentVoice ? "yes" : "no", s.keepAudio ? "yes" : "no", s.consentAt || "", s.kfs || (s.record?.kfs ?? ""),
      s.facts.filter((f) => f.disclosed !== false).length,
      s.facts.filter((f) => gradeOf(f) === "exact").length,
      s.facts.filter((f) => gradeOf(f) === "approx").length,
      askedFacts(s).filter((f) => !f.passed).length,
      s.facts.filter((f) => f.helped || f.askedOfficer).length,
      unclearOf(s),
      s.facts.filter((f) => f.firstTry).length, s.signature ? "yes" : "no", s.voucher || "", s.sample ? "yes" : "no",
      ...secondsAndCounts(s.metrics),
    ])
  const body = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n")
  res.writeHead(200, { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="samjha-sessions.csv"' })
  res.end(body)
}

// ---------------------------------------------------------------- static files
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png",
  ".jpg": "image/jpeg", ".woff2": "font/woff2", ".woff": "font/woff", ".ico": "image/x-icon", ".mp3": "audio/mpeg", ".txt": "text/plain",
}
const gzCache = new Map()
function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname)
  if (p === "/") p = "/index.html"
  let file = path.normalize(path.join(DIST, p))
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, "index.html")
  if (!fs.existsSync(file)) {
    res.writeHead(503, { "content-type": "text/plain" })
    return res.end("The app isn't built yet. Run: npm run build")
  }
  const ext = path.extname(file)
  const type = TYPES[ext] || "application/octet-stream"
  const fresh = ["/index.html", "/sw.js", "/manifest.webmanifest"].includes(path.relative(DIST, file).replace(/^/, "/"))
  const headers = { "content-type": type, "cache-control": file.includes(`${path.sep}assets${path.sep}`) ? "public, max-age=31536000, immutable" : fresh ? "no-cache" : "public, max-age=3600" }
  const gzip = /\b(gzip)\b/.test(req.headers["accept-encoding"] || "") && /text|javascript|json|svg|manifest/.test(type)
  if (gzip) {
    let buf = gzCache.get(file)
    if (!buf) gzCache.set(file, (buf = zlib.gzipSync(fs.readFileSync(file))))
    res.writeHead(200, { ...headers, "content-encoding": "gzip", vary: "accept-encoding" })
    return res.end(buf)
  }
  res.writeHead(200, headers)
  fs.createReadStream(file).pipe(res)
}

// the Android app (Capacitor) serves its pages from these; more can be added with APP_ORIGINS=a,b
const APP_ORIGINS = new Set(["http://localhost", "https://localhost", "capacitor://localhost", ...(process.env.APP_ORIGINS || "").split(",").map((o) => o.trim()).filter(Boolean)])

/**
  The dashboard, lookup and CSV show borrowers' names and results. Set DASHBOARD_KEY and only
  callers that send it (header x-dashboard-key, or ?key= for the CSV download) can read them.
  Without it (the public demo) they are open, and hold only sample or demo sessions.
*/
const DASHBOARD_KEY = process.env.DASHBOARD_KEY || ""
function dashboardAllowed(req, url) {
  if (!DASHBOARD_KEY) return true
  const given = String(req.headers["x-dashboard-key"] || url.searchParams.get("key") || "")
  const a = Buffer.from(given)
  const b = Buffer.from(DASHBOARD_KEY)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

// ---------------------------------------------------------------- routes
/*
  The console and the kiosk. No login: the six-character code is the link, and it holds only the
  loan to explain, for two hours, in memory. The console starts the session and gets its own key;
  her screen opens the code once and gets its own key (server/live.mjs). The console sees status only.
*/
const liveFails = new Map()
const liveMakes = new Map()
/** The caller's address; behind a proxy you trust (TRUST_PROXY=1), the first forwarded one. */
const addressOf = (req) => (process.env.TRUST_PROXY ? String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim() : "") || req.socket.remoteAddress || "?"

async function liveRoute(req, res, code, action) {
  pruneLive(live)
  const ip = addressOf(req)
  const now = Date.now()
  if (!code) {
    if (req.method !== "POST") return json(res, 405, { error: "method" })
    if (limited(liveMakes, ip, now)) return json(res, 429, { error: "too_many" })
    limited(liveMakes, ip, now, true)
    const l = createLive(await readJson(req), newCode(new Set(live.keys())))
    if (!l) return json(res, 400, { error: "bad_loan" })
    live.set(l.code, l)
    return json(res, 200, { code: l.code, officerKey: l.officerKey })
  }
  const l = live.get(code)
  const route = `${req.method} ${action ?? ""}`
  // Opening a code is the one step a guess can take: a code that isn't open, or that another
  // screen has, counts against the address, and twenty in ten minutes stop it opening any code.
  if (route === "POST claim") {
    if (limited(liveFails, ip, now)) return json(res, 429, { error: "too_many" })
    const c = l ? claimKiosk(l, req.headers["x-kiosk-key"], now) : null
    if (!c) {
      limited(liveFails, ip, now, true)
      return json(res, l ? 409 : 404, { error: l ? "claimed" : "no_session" })
    }
    live.set(code, c.l)
    return json(res, 200, { ...liveForKiosk(c.l), kioskKey: c.key })
  }
  // Everything else needs one side's own key. Without it the code looks closed: these say nothing
  // about which codes are open, so they aren't counted, and a session already open keeps working.
  const officer = !!l && keyOk(l.officerKey, req.headers["x-officer-key"])
  const kiosk = !!l && keyOk(l.kioskKey, req.headers["x-kiosk-key"])
  const closed = () => json(res, 404, { error: "no_session" })
  switch (route) {
    case "GET ":
      return kiosk ? json(res, 200, liveForKiosk(l)) : closed()
    case "GET status":
      return officer ? json(res, 200, liveForOfficer(l)) : closed()
    case "POST status":
      if (!kiosk) return closed()
      live.set(code, applyStatus(l, await readJson(req)))
      return json(res, 200, { ok: true, status: live.get(code).status })
    case "POST explained":
      if (!officer) return closed()
      live.set(code, explained(l))
      return json(res, 200, liveForOfficer(live.get(code)))
    case "POST phone": {
      // six digits for her callback, before any screen has opened the code (phone-line.mjs)
      if (!officer) return closed()
      const p = issuePhone(l, newDigits(new Set([...live.values()].flatMap((x) => (x.phone ? [x.phone.digits] : [])))), now)
      if (!p) return json(res, 409, { error: "opened" })
      live.set(code, p)
      return json(res, 200, { digits: p.phone.digits, expires: p.phone.expires })
    }
    case "POST override": {
      if (!officer) return closed()
      const o = normalizeOverride(l, await readJson(req))
      if (!o) return json(res, 400, { error: "reason_needed" })
      live.set(code, o.stopped)
      overrides = [...overrides, o.flag]
      writeStore(OVERRIDE_STORE, overrides)
      return json(res, 200, liveForOfficer(o.stopped))
    }
    default:
      return json(res, 405, { error: "method" })
  }
}

/*
  The callback types the six digits her officer gave her (phone-line.mjs): POST /api/phone/redeem
  with the call's id. Opened, the call becomes the session's one screen and gets its key. A wrong
  try, or digits already spent or expired, counts against the call (three end it) and the address
  (twenty in ten minutes stop it trying).
*/
const phoneFails = new Map()
const callMisses = new Map()
async function phoneRoute(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "method" })
  pruneLive(live)
  const ip = addressOf(req)
  const now = Date.now()
  const b = await readJson(req)
  if (!isCallId(b?.callId)) return json(res, 400, { error: "bad_call" })
  const misses = callMisses.get(b.callId)
  if (limited(phoneFails, ip, now) || (misses && now - misses.since < LIMIT_WINDOW && misses.n >= PHONE_TRIES)) return json(res, 429, { result: "locked" })
  const l = findPhone(live.values(), b.digits)
  const r = l ? redeemPhone(l, b.digits, b.callId, now) : { result: "none" }
  if (r.result !== "ok") {
    limited(phoneFails, ip, now, true)
    callMisses.set(b.callId, { n: (misses && now - misses.since < LIMIT_WINDOW ? misses.n : 0) + 1, since: misses && now - misses.since < LIMIT_WINDOW ? misses.since : now })
    if (callMisses.size > 5000) for (const [k, v] of callMisses) if (now - v.since >= LIMIT_WINDOW) callMisses.delete(k)
    return json(res, r.result === "none" ? 404 : r.result === "used" ? 409 : 410, { result: r.result })
  }
  live.set(r.l.code, r.l)
  return json(res, 200, { result: "ok", code: r.l.code, key: r.key, lang: r.l.lang })
}

/*
  Her store of what to explain again (server/learning.mjs): POST /api/me keeps it (her yes) and
  answers her phone's id and key; GET, PUT and DELETE /api/me/ID need that key (x-me-key), and
  without it answer as if there were no record. No route lists records, and none of the lender's
  routes reads this store. New records are limited per address, like new live codes.
*/
const learnMakes = new Map()
async function learningRoute(req, res, id) {
  if (!id) {
    if (req.method !== "POST") return json(res, 405, { error: "method" })
    const ip = addressOf(req)
    const now = Date.now()
    if (limited(learnMakes, ip, now)) return json(res, 429, { error: "too_many" })
    limited(learnMakes, ip, now, true)
    const made = newRecord(await readJson(req), now)
    if (!made) return json(res, 400, { error: "bad_needs" })
    learning = { ...learning, [made.record.id]: made.record }
    writeStore(LEARNING_STORE, learning)
    return json(res, 200, { id: made.record.id, key: made.key })
  }
  const r = Object.hasOwn(learning, id) ? learning[id] : undefined
  if (!opens(r, req.headers["x-me-key"])) return json(res, 404, { error: "none" })
  switch (req.method) {
    case "GET":
      return json(res, 200, view(r))
    case "PUT": {
      const c = changed(r, await readJson(req))
      if (!c) return json(res, 400, { error: "bad_needs" })
      learning = { ...learning, [id]: c }
      writeStore(LEARNING_STORE, learning)
      return json(res, 200, view(c))
    }
    case "DELETE": {
      const { [id]: _gone, ...rest } = learning
      learning = rest
      writeStore(LEARNING_STORE, learning)
      return json(res, 200, { ok: true })
    }
    default:
      return json(res, 405, { error: "method" })
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost")
  try {
    // the Android app's pages come from inside the app (http://localhost), so its calls are cross-origin
    const origin = req.headers.origin
    if (origin && APP_ORIGINS.has(origin) && url.pathname.startsWith("/api/")) {
      res.setHeader("access-control-allow-origin", origin)
      res.setHeader("vary", "origin")
      if (req.method === "OPTIONS") {
        res.writeHead(204, { "access-control-allow-methods": "GET, POST, PUT, DELETE", "access-control-allow-headers": "content-type, x-officer-key, x-kiosk-key, x-me-key", "access-control-max-age": "86400" })
        return res.end()
      }
    }
    if (url.pathname.startsWith("/api/")) {
      const route = `${req.method} ${url.pathname}`
      // one line per call (no content: never what she said), so you can see a phone reach the server
      const t0 = Date.now()
      if (!process.env.VITEST) res.on("finish", () => console.log(`  ${new Date().toISOString().slice(11, 19)}  ${route}  ${res.statusCode}  ${Date.now() - t0}ms  ${origin ? "app" : "web"} ${req.socket.remoteAddress ?? ""}`))
      // the officer's console and her kiosk: /api/live, /api/live/CODE, /api/live/CODE/claim|status|explained|override|phone
      const lv = url.pathname.match(/^\/api\/live(?:\/([A-Z0-9]{6}))?(?:\/(claim|status|explained|override|phone))?$/)
      if (lv) return await liveRoute(req, res, lv[1], lv[2])
      // Sakhi's agent: her own questions, answered by a small language model from her loan's numbers
      if (route === "POST /api/agent") {
        try {
          const b = await readJson(req)
          const r = await askAgent({ question: b.question, lang: b.lang, loan: b.loan, history: b.history })
          return json(res, r.ok ? 200 : r.error === "no_model_key" ? 503 : 422, r)
        } catch (e) {
          console.error("[agent]", e.message)
          return json(res, 502, { ok: false, error: "agent_failed" })
        }
      }
      // real phone calls: start one, and Twilio's webhooks for what Sakhi says on it
      if (route === "GET /api/call/status") return json(res, 200, callStatus())
      if (route === "POST /api/call/start") {
        const r = await startCall(await readJson(req))
        return json(res, r.status, r.body)
      }
      if (url.pathname === "/api/call/log") return json(res, 200, { events: callEvents() })
      if (url.pathname.startsWith("/api/call/")) return await callRoute(req, res, url, synth)
      // a callback after her missed call types the six digits her officer gave her
      if (url.pathname === "/api/phone/redeem") return await phoneRoute(req, res)
      // her store of what to explain again: /api/me, /api/me/ID
      const me = url.pathname.match(/^\/api\/me(?:\/([0-9a-f]{24}))?$/)
      if (me) return await learningRoute(req, res, me[1])
      switch (route) {
        case "GET /api/health":
          return json(res, 200, { ok: true, voice: !!KEY, tts: KEY ? TTS_MODEL : null, stt: KEY ? STT_MODEL : null, voices: VOICES, signing: true, sessions: sessions.length, agent: agentProvider(), call: callStatus().twilio })
        case "POST /api/tts":
          return await tts(req, res)
        case "POST /api/stt":
          return await stt(req, res, url)
        case "POST /api/sessions":
          return await addSession(req, res)
        case "GET /api/verify":
          return verify(res, url)
        case "GET /api/lookup":
          if (!dashboardAllowed(req, url)) return json(res, 401, { error: "dashboard_key" })
          return lookup(res, url)
        case "GET /api/stats":
          if (!dashboardAllowed(req, url)) return json(res, 401, { error: "dashboard_key" })
          return json(res, 200, stats(sessions, url.searchParams.get("samples") !== "0", { support, tally: tally.real, sampleTally: tally.sample, overrides }))
        case "POST /api/support": {
          const e = normalizeSupport(await readJson(req))
          if (!e) return json(res, 400, { error: "bad_support" })
          support = addSupport(support, e)
          writeStore(SUPPORT_STORE, support)
          return json(res, 200, { ok: true, id: e.id })
        }
        case "GET /api/support":
          if (!dashboardAllowed(req, url)) return json(res, 401, { error: "dashboard_key" })
          return json(res, 200, { items: [...support].sort((a, b) => b.at - a.at).slice(0, 100) })
        case "POST /api/support/done": {
          if (!dashboardAllowed(req, url)) return json(res, 401, { error: "dashboard_key" })
          const { id } = (await readJson(req)) || {}
          support = support.map((x) => (x.id === id ? { ...x, status: "done", doneAt: Date.now() } : x))
          writeStore(SUPPORT_STORE, support)
          return json(res, 200, { ok: true })
        }
        case "POST /api/tally": {
          const body = await readJson(req)
          const items = Array.isArray(body?.items) ? body.items.slice(0, 20) : []
          tally = { ...tally, real: items.reduce(addTally, tally.real) }
          writeStore(TALLY_STORE, tally)
          return json(res, 200, { ok: true })
        }
        case "GET /api/export.csv":
          if (!dashboardAllowed(req, url)) return json(res, 401, { error: "dashboard_key" })
          return csv(res)
        case "POST /api/demo/clear-samples":
          if (!dashboardAllowed(req, url)) return json(res, 401, { error: "dashboard_key" })
          sessions = sessions.filter((s) => !s.sample)
          save()
          overrides = overrides.filter((x) => !x.sample)
          writeStore(OVERRIDE_STORE, overrides)
          support = support.filter((x) => !x.sample)
          writeStore(SUPPORT_STORE, support)
          tally = { ...tally, sample: {} }
          writeStore(TALLY_STORE, tally)
          return json(res, 200, { ok: true, sessions: sessions.length })
        case "POST /api/demo/reseed":
          if (!dashboardAllowed(req, url)) return json(res, 401, { error: "dashboard_key" })
          sessions = [...sessions.filter((s) => !s.sample), ...sampleSessions(), ...sampleScenarioSessions()]
          save()
          overrides = [...overrides.filter((x) => !x.sample), ...sampleOverrides()]
          writeStore(OVERRIDE_STORE, overrides)
          support = [...support.filter((x) => !x.sample), ...sampleSupport()]
          writeStore(SUPPORT_STORE, support)
          tally = { ...tally, sample: sampleTally() }
          writeStore(TALLY_STORE, tally)
          return json(res, 200, { ok: true, sessions: sessions.length })
        default:
          return json(res, 404, { error: "not_found" })
      }
    }
    if (req.method !== "GET" && req.method !== "HEAD") return json(res, 405, { error: "method" })
    serveStatic(req, res, url)
  } catch (e) {
    console.error("[server]", e)
    if (!res.headersSent) json(res, 500, { error: "server_error" })
    else res.end()
  }
})

export { server }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(PORT, () => {
    console.log("")
    console.log(`  Samjha is running: open http://localhost:${process.env.PUBLIC_PORT || PORT} in Chrome and allow the microphone.`)
    console.log(KEY ? `  Natural voice: ON (Sarvam ${TTS_MODEL} + ${STT_MODEL})` : "  Natural voice: key not set (add SARVAM_API_KEY to .env). Using the phone's voice for now.")
    console.log("")
  })
}
