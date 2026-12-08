/*
  Samjha's small server. One file, no dependencies, Node 22.

  - serves the built app (dist/)
  - /api/tts and /api/stt: Sarvam AI's natural Indian voices, with the key kept here and never
    sent to the browser; every spoken sentence is cached on disk, so a repeat costs nothing
  - /api/sessions: stores each session, and SIGNS each completed record with the lender's key,
    so her QR copy can show "verified by lender"
  - /api/stats, /api/lookup, /api/export.csv: the lender dashboard
  No SARVAM_API_KEY? Everything still starts; the app says "key not set" and uses the phone's
  own voice and Chrome's speech recognition instead.
*/
import http from "node:http"
import fs from "node:fs"
import path from "node:path"
import crypto from "node:crypto"
import zlib from "node:zlib"
import { fileURLToPath } from "node:url"
import { canonical } from "./canonical.mjs"
import { sampleSessions } from "./samples.mjs"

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
if (!sessions.length && process.env.SEED_SAMPLES !== "0") sessions = sampleSessions()
function save() {
  const tmp = STORE + ".tmp"
  fs.writeFileSync(tmp, JSON.stringify(sessions))
  fs.renameSync(tmp, STORE)
}
save()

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

async function addSession(req, res) {
  const s = await readJson(req)
  if (!s || typeof s !== "object" || !s.id || !s.loanId) return json(res, 400, { error: "bad_session" })
  const out = { id: String(s.id), signed: false }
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
    outcome: s.outcome === "sealed" ? "sealed" : "handback",
    started: Number(s.started) || Date.now(),
    ended: Number(s.ended) || Date.now(),
    facts: Array.isArray(s.facts) ? s.facts.slice(0, 5) : [],
    asked: Array.isArray(s.asked) ? s.asked.slice(0, 20) : [],
    received: Date.now(),
    sample: false,
  }
  if (s.record && s.hash) {
    const recomputed = sha256(canonical(s.record))
    if (recomputed !== s.hash) return json(res, 422, { error: "hash_mismatch", message: "The record does not match its code" })
    entry.record = s.record
    entry.hash = s.hash
    entry.signature = sign(s.hash)
    entry.signedAt = Date.now()
    entry.voucher = voucher(s.hash)
    Object.assign(out, { signed: true, signature: entry.signature, signedAt: entry.signedAt, voucher: entry.voucher })
  }
  sessions = sessions.filter((x) => x.id !== entry.id)
  sessions.push(entry)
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
export function stats(all, includeSamples = true) {
  const list = includeSamples ? all : all.filter((s) => !s.sample)
  const n = list.length
  const sealed = list.filter((s) => s.outcome === "sealed")
  const minutes = list.map((s) => (s.ended - s.started) / 60000).filter((m) => m > 0 && m < 60)
  const perFact = FACT_IDS.map((f) => {
    const rows = list.map((s) => s.facts.find((x) => x.f === f)).filter(Boolean)
    const first = rows.filter((r) => r.firstTry).length
    const help = rows.filter((r) => !r.passed).length
    return { fact: f, asked: rows.length, firstTry: rows.length ? first / rows.length : 0, needsOfficer: rows.length ? help / rows.length : 0 }
  })
  const confusing = [...perFact].sort((a, b) => a.firstTry - b.firstTry)[0] || null
  const flagged = list.filter(coaching)
  const officers = {}
  for (const s of list) {
    const o = (officers[s.officer || "—"] ||= { officer: s.officer || "—", branch: s.branch, sessions: 0, sealed: 0, firstTry: 0, facts: 0, flags: 0, minutes: 0 })
    o.sessions++
    if (s.outcome === "sealed") o.sealed++
    for (const f of s.facts) {
      o.facts++
      if (f.firstTry) o.firstTry++
    }
    if (coaching(s)) o.flags++
    o.minutes += Math.max(0, (s.ended - s.started) / 60000)
  }
  const board = Object.values(officers)
    .map((o) => {
      const sealedRate = o.sessions ? o.sealed / o.sessions : 0
      const first = o.facts ? o.firstTry / o.facts : 0
      const clean = o.sessions ? 1 - o.flags / o.sessions : 1
      return { ...o, avgMinutes: o.sessions ? o.minutes / o.sessions : 0, score: Math.round(100 * (0.4 * sealedRate + 0.3 * first + 0.3 * clean)) }
    })
    .sort((a, b) => b.score - a.score)
  const langs = {}
  for (const s of list) langs[s.lang] = (langs[s.lang] || 0) + 1
  return {
    sessions: n,
    samples: all.filter((s) => s.sample).length,
    sealed: sealed.length,
    sealedRate: n ? sealed.length / n : 0,
    avgMinutes: minutes.length ? minutes.reduce((a, b) => a + b, 0) / minutes.length : 0,
    vouchers: sealed.filter((s) => s.voucher).length,
    perFact,
    confusing,
    flagged: flagged.map((s) => ({ id: s.id, loanId: s.loanId, officer: s.officer, medianMs: medianMs(s) })),
    officers: board,
    langs,
    recent: [...list].sort((a, b) => b.ended - a.ended).slice(0, 8).map((s) => ({ id: s.id, loanId: s.loanId, borrower: s.borrower, officer: s.officer, outcome: s.outcome, lang: s.lang, ended: s.ended, sample: s.sample, signed: !!s.signature })),
  }
}
function medianMs(s) {
  const ms = s.facts.flatMap((f) => f.ms || []).sort((a, b) => a - b)
  return ms.length ? ms[Math.floor(ms.length / 2)] : null
}
/** Coaching shows up as instant, perfect answers: all five first try with a median under 1.5 s. */
function coaching(s) {
  const m = medianMs(s)
  return s.facts.length === 5 && s.facts.every((f) => f.firstTry) && m !== null && m < 1500
}

function csv(res) {
  const rows = [["session", "loan_id", "borrower", "officer", "branch", "language", "outcome", "minutes", "first_try_facts", "signed", "voucher", "sample"]]
  for (const s of sessions)
    rows.push([s.id, s.loanId, s.borrower, s.officer, s.branch, s.lang, s.outcome, ((s.ended - s.started) / 60000).toFixed(1), s.facts.filter((f) => f.firstTry).length, s.signature ? "yes" : "no", s.voucher || "", s.sample ? "yes" : "no"])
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

// ---------------------------------------------------------------- routes
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost")
  try {
    // the Android app's pages come from inside the app (http://localhost), so its calls are cross-origin
    const origin = req.headers.origin
    if (origin && APP_ORIGINS.has(origin) && url.pathname.startsWith("/api/")) {
      res.setHeader("access-control-allow-origin", origin)
      res.setHeader("vary", "origin")
      if (req.method === "OPTIONS") {
        res.writeHead(204, { "access-control-allow-methods": "GET, POST", "access-control-allow-headers": "content-type", "access-control-max-age": "86400" })
        return res.end()
      }
    }
    if (url.pathname.startsWith("/api/")) {
      const route = `${req.method} ${url.pathname}`
      // one line per call (no content: never what she said), so you can see a phone reach the server
      const t0 = Date.now()
      res.on("finish", () => console.log(`  ${new Date().toISOString().slice(11, 19)}  ${route}  ${res.statusCode}  ${Date.now() - t0}ms  ${origin ? "app" : "web"} ${req.socket.remoteAddress ?? ""}`))
      switch (route) {
        case "GET /api/health":
          return json(res, 200, { ok: true, voice: !!KEY, tts: KEY ? TTS_MODEL : null, stt: KEY ? STT_MODEL : null, voices: VOICES, signing: true, sessions: sessions.length })
        case "POST /api/tts":
          return await tts(req, res)
        case "POST /api/stt":
          return await stt(req, res, url)
        case "POST /api/sessions":
          return await addSession(req, res)
        case "GET /api/verify":
          return verify(res, url)
        case "GET /api/lookup":
          return lookup(res, url)
        case "GET /api/stats":
          return json(res, 200, stats(sessions, url.searchParams.get("samples") !== "0"))
        case "GET /api/export.csv":
          return csv(res)
        case "POST /api/demo/clear-samples":
          sessions = sessions.filter((s) => !s.sample)
          save()
          return json(res, 200, { ok: true, sessions: sessions.length })
        case "POST /api/demo/reseed":
          sessions = [...sessions.filter((s) => !s.sample), ...sampleSessions()]
          save()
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  server.listen(PORT, () => {
    console.log("")
    console.log(`  Samjha is running: open http://localhost:${process.env.PUBLIC_PORT || PORT} in Chrome and allow the microphone.`)
    console.log(KEY ? `  Natural voice: ON (Sarvam ${TTS_MODEL} + ${STT_MODEL})` : "  Natural voice: key not set (add SARVAM_API_KEY to .env). Using the phone's voice for now.")
    console.log("")
  })
}
