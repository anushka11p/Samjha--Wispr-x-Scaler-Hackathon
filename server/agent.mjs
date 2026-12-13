/*
  Sakhi's own brain, for the questions no fixed rule can foresee ("agar main 10 din late doon
  toh kitna lagega?"). A small, fast language model answers from HER loan's numbers only.

  What it never does: decide whether she understood. Grading stays with the fixed rules
  (grade.ts), so the same words always get the same verdict. The agent only talks.

  Model: Claude Haiku 5.5 when ANTHROPIC_API_KEY is set; else Groq (GROQ_API_KEY, a small fast
  open model, GROQ_MODEL to change it); otherwise Sarvam's chat model with the Sarvam key the server already has. Plain fetch on
  purpose: the server runs with no node_modules in its Docker image.

  Real phone calls (Twilio): POST /api/call/start rings her number; Twilio then asks
  /api/call/voice and /api/call/turn what to say, and Sakhi talks with the same agent.
*/
import { pickAnswer } from "./numbers.mjs"
import { facts, LINES, asksBack, saysDontKnow, localNumber, grade } from "./callstory.mjs"
import crypto from "node:crypto"

const SARVAM = "https://api.sarvam.ai"
const LANG_NAME = { hi: "Hindi", mr: "Marathi", ta: "Tamil", kn: "Kannada", bn: "Bengali", te: "Telugu", gu: "Gujarati", pa: "Punjabi", ml: "Malayalam", or: "Odia", en: "English" }
const LANG_CODE = { hi: "hi-IN", mr: "mr-IN", ta: "ta-IN", kn: "kn-IN", bn: "bn-IN", te: "te-IN", gu: "gu-IN", pa: "pa-IN", ml: "ml-IN", or: "od-IN", en: "en-IN" }
const rs = (n) => "₹" + Math.round(Number(n) || 0).toLocaleString("en-IN")

const GROQ_MODEL = () => process.env.GROQ_MODEL || "qwen/qwen3.8-27b"
export const agentProvider = () => (process.env.ANTHROPIC_API_KEY ? "claude-haiku-5-5" : process.env.GROQ_API_KEY ? "groq:" + GROQ_MODEL() : process.env.SARVAM_API_KEY ? "sarvam-105b" : null)

/** Only known number fields cross into the prompt: no free text from the request reaches the system prompt. */
export function cleanLoan(l = {}) {
  const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)
  const amount = n(l.amount), fee = n(l.processingFee), emi = n(l.emi), months = n(l.months)
  const fc = l.foreclosure || {}
  return { amount, fee, inHand: amount - fee, emi, months, total: emi * months, lateFee: n(l.lateFee), foreclosurePct: n(fc.pct), foreclosureMonths: n(fc.withinMonths), graceDays: n(l.graceDays) }
}

export function systemPrompt(loan, lang) {
  const L = cleanLoan(loan)
  const per100 = Math.round(L.foreclosurePct * 100) / 100
  return `You are Sakhi, the voice of Samjha. You are talking, by voice, with a woman who is taking a small loan. Many borrowers cannot read, so everything you say is spoken aloud.

Her loan (these are the only facts you know about it):
- Loan amount: ${rs(L.amount)}. Processing fee ${rs(L.fee)} is cut first, so ${rs(L.inHand)} reaches her hand.
- Instalment: ${rs(L.emi)} every month for ${L.months} months.
- Total she pays back: ${rs(L.total)}, which is ${rs(L.total - L.inHand)} more than she receives.
- Late fee: ${rs(L.lateFee)} on each late instalment${L.graceDays ? `, after ${L.graceDays} days of grace` : ""}.
- Paying off early: ₹${per100} on every ₹100 still owed in the first ${L.foreclosureMonths} months, nothing after that.

Sums already worked out (use these, don't redo them):
- One instalment paid late: ${rs(L.emi)} + ${rs(L.lateFee)} late fee = ${rs(L.emi + L.lateFee)} that month. Two late: ${rs(2 * L.lateFee)} extra in all, so the whole loan costs ${rs(L.total + 2 * L.lateFee)}.
- The late fee is per late instalment, not per day.

How to answer:
- Reply in ${LANG_NAME[lang] || "Hindi"}, in its own script, the simple way people speak at home. Mixing in common English money words is fine.
- One to three short sentences. No lists, no markdown, no emoji: this is read aloud.
- Money in rupees, never percentages or "APR". Do the sums for her and say the result.
- Use only the facts above. If something is not in them (insurance, other loans, the lender's rules), say you don't know and that she should ask her loan officer.
- You are a woman: in Hindi and similar languages use feminine verb forms for yourself (मैं बता सकती हूँ, not सकता).
- Be warm and patient. Never pressure her to borrow more, never give investment advice, never say whether she "passed" or "understood".
- If she is worried she cannot pay, tell her to speak to her loan officer before the due date.`
}

async function viaClaude(system, messages) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 2000, output_config: { effort: "low" }, system, messages }),
  })
  if (!r.ok) throw new Error("claude " + r.status + " " + (await r.text()).slice(0, 200))
  const body = await r.json()
  if (body.stop_reason === "refusal") return ""
  return (body.content || []).filter((b) => b.type === "text").map((b) => b.text).join(" ").trim()
}

async function viaGroq(system, messages) {
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { authorization: "Bearer " + process.env.GROQ_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({ model: GROQ_MODEL(), max_tokens: 1500, temperature: 0.2, ...(GROQ_MODEL().includes("qwen") ? { reasoning_effort: "none" } : GROQ_MODEL().includes("gpt-oss") ? { reasoning_effort: "low" } : {}), messages: [{ role: "system", content: system }, ...messages] }),
  })
  if (!r.ok) throw new Error("groq " + r.status + " " + (await r.text()).slice(0, 200))
  const body = await r.json()
  return String(body.choices?.[0]?.message?.content || "").trim()
}

async function viaSarvam(system, messages) {
  const r = await fetch(`${SARVAM}/v1/chat/completions`, {
    method: "POST",
    headers: { "api-subscription-key": process.env.SARVAM_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({ model: "sarvam-105b", max_tokens: 3000, reasoning_effort: "low", messages: [{ role: "system", content: system }, ...messages] }),
  })
  if (!r.ok) throw new Error("sarvam chat " + r.status + " " + (await r.text()).slice(0, 200))
  const body = await r.json()
  return String(body.choices?.[0]?.message?.content || "").trim()
}

/** Clean model text for speech: no markdown, no stray thinking tags, a sane length. */
export function speakableReply(t) {
  return String(t || "")
    .replace(/<think>[\s\S]*?<\/think>/g, "")
    .replace(/[*_#`>]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 600)
}

/** history: [{ role: "user"|"assistant", content }] (last few turns), question: what she just said */
export async function askAgent({ question, lang = "hi", loan, history = [] }) {
  const provider = agentProvider()
  if (!provider) return { ok: false, error: "no_model_key" }
  const q = String(question || "").slice(0, 500).trim()
  if (!q) return { ok: false, error: "empty" }
  const past = (Array.isArray(history) ? history : [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-6)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 600) }))
  while (past.length && past[0].role !== "user") past.shift()
  const messages = [...past, { role: "user", content: q }]
  const system = systemPrompt(loan, LANG_NAME[lang] ? lang : "hi")
  const raw = provider.startsWith("claude") ? await viaClaude(system, messages) : provider.startsWith("groq") ? await viaGroq(system, messages) : await viaSarvam(system, messages)
  const answer = speakableReply(raw)
  return answer ? { ok: true, answer, model: provider } : { ok: false, error: "no_answer" }
}

/** her spoken answer as a number: digits are read by rule; number words ("उनतीस हज़ार चार सौ") the model writes as digits. The model never grades. */
export async function toNumber(text, lang = "hi") {
  // the app's own number reader first (उनतीस हज़ार चार सौ → 29400); the model only if it finds nothing
  const app = pickAnswer(String(text), lang === "en" ? "en" : "hi")
  if (app !== null) return app
  const local = localNumber(text)
  if (local !== null) return local
  const provider = agentProvider()
  if (!provider || !String(text).trim()) return null
  const system = "You convert a spoken answer into digits. Reply with only the number she said, as plain digits (e.g. 29400 or 12). If she said no number, reply NONE. Never correct or judge it."
  const messages = [{ role: "user", content: String(text).slice(0, 300) }]
  try {
    const raw = provider.startsWith("claude") ? await viaClaude(system, messages) : provider.startsWith("groq") ? await viaGroq(system, messages) : await viaSarvam(system, messages)
    const m = speakableReply(raw).replace(/,/g, "").match(/\d+(\.\d+)?/)
    return m ? Number(m[0]) : null
  } catch (e) {
    console.error("[call number]", e.message)
    return null
  }
}

// ---------------------------------------------------------------- real phone calls (Twilio)

const calls = new Map() // call id → { lang, loan, history, turns, started }
const clips = new Map() // clip id → mp3 buffer, for Twilio to <Play>
/** an env value without stray quotes or spaces from copy-paste */
const env = (k) => String(process.env[k] || "").trim().replace(/^["']|["']$/g, "").trim()
/** Twilio accepts the account's Auth Token, or an API key (SK…) with its secret */
const twilioAuth = () => {
  const key = env("TWILIO_API_KEY")
  return key.startsWith("SK") && env("TWILIO_API_SECRET") ? `${key}:${env("TWILIO_API_SECRET")}` : `${env("TWILIO_ACCOUNT_SID")}:${env("TWILIO_AUTH_TOKEN")}`
}
const twilioReady = () => !!(env("TWILIO_ACCOUNT_SID") && (env("TWILIO_AUTH_TOKEN") || (env("TWILIO_API_KEY") && env("TWILIO_API_SECRET"))) && env("TWILIO_FROM"))
export const publicUrl = () => (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || "").replace(/\/+$/, "")
export const callStatus = () => {
  const key = env("TWILIO_API_KEY"), sid = env("TWILIO_ACCOUNT_SID")
  // shapes only, never the values: enough to see a wrong paste
  const check = {
    login: key.startsWith("SK") && env("TWILIO_API_SECRET") ? "api_key" : "auth_token",
    accountSid: `${sid.slice(0, 2)}… ${sid.length} chars`,
    apiKey: key ? `${key.slice(0, 2)}… ${key.length} chars` : "not set",
    apiSecret: `${env("TWILIO_API_SECRET").length} chars`,
    authToken: `${env("TWILIO_AUTH_TOKEN").length} chars`,
    from: env("TWILIO_FROM") ? "set" : "not set",
  }
  return { twilio: twilioReady(), publicUrl: !!publicUrl(), agent: agentProvider(), check }
}

const esc = (s) => String(s).replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c])
const twiml = (inner) => `<?xml version="1.0" encoding="UTF-8"?><Response>${inner}</Response>`
const OPENING = {
  hi: "नमस्ते, मैं सखी हूँ, समझा से। आपके लोन के बारे में कुछ भी पूछिए।",
  en: "Hello, I'm Sakhi from Samjha. Ask me anything about your loan.",
}
const AGAIN = { hi: "और कुछ पूछना है?", en: "Anything else?" }
const BYE = { hi: "धन्यवाद। कोई भी सवाल हो तो अपने लोन अधिकारी से पूछिए। नमस्ते।", en: "Thank you. For anything else, ask your loan officer. Goodbye." }
const SORRY = { hi: "माफ़ कीजिए, मैं सुन नहीं पाई। फिर से बोलिए।", en: "Sorry, I didn't catch that. Please say it again." }
const line = (m, lang) => m[lang] || m.hi
const DONE = /^(no|nahi|nahin|नहीं|बस|धन्यवाद|thank you|thanks|bye|ok bye)\b/i

/** speak: Sarvam's voice (Bulbul) through <Play> when we can, else Twilio's own voice */
async function speakTwiml(text, lang, synth) {
  const base = publicUrl()
  if (synth && base) {
    try {
      const audio = await synth(text, lang)
      if (audio?.length) {
        const id = crypto.randomBytes(12).toString("hex")
        clips.set(id, audio)
        setTimeout(() => clips.delete(id), 10 * 60 * 1000).unref?.()
        return `<Play>${esc(base)}/api/call/clip/${id}.wav</Play>`
      }
    } catch (e) {
      console.error("[call tts]", e.message)
    }
  }
  return `<Say language="${LANG_CODE[lang] || "hi-IN"}" voice="Polly.Aditi">${esc(text)}</Say>`
}

/** the call's language and loan numbers travel in Twilio's links, so a restarted server still knows the call */
const pack = (call) => Buffer.from(JSON.stringify({ l: call.lang, n: call.loan, s: call.step || 0, a: call.tries || 0, k: call.right || 0 })).toString("base64url")
function unpack(d) {
  try {
    const o = JSON.parse(Buffer.from(String(d || ""), "base64url").toString("utf8"))
    if (!o || typeof o !== "object") return null
    return { lang: OPENING[o.l] ? o.l : "hi", loan: cleanLoan({ amount: o.n?.amount, processingFee: o.n?.fee, emi: o.n?.emi, months: o.n?.months, lateFee: o.n?.lateFee, foreclosure: { pct: o.n?.foreclosurePct, withinMonths: o.n?.foreclosureMonths }, graceDays: o.n?.graceDays }), history: [], turns: 0, started: Date.now(), step: Number(o.s) || 0, tries: Number(o.a) || 0, right: Number(o.k) || 0 }
  } catch {
    return null
  }
}

function gather(id, lang, inner, call) {
  // the link carries where the story is, so every turn (and a restarted server) knows it
  const action = `${publicUrl()}/api/call/turn?c=${id}&d=${pack(call)}`
  return `<Gather input="speech" language="${LANG_CODE[lang] || "hi-IN"}" speechTimeout="auto" timeout="8" action="${esc(action)}" method="POST">${inner}</Gather>`
}

async function readForm(req) {
  const chunks = []
  for await (const c of req) chunks.push(c)
  return Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString("utf8")))
}

function sendXml(res, xml) {
  res.writeHead(200, { "content-type": "text/xml; charset=utf-8" })
  res.end(xml)
}

/** POST /api/call/start { to, lang, loan } → Twilio rings her phone */
export async function startCall(body) {
  if (!twilioReady()) return { status: 503, body: { error: "twilio_not_set", message: "Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM on the server" } }
  if (!publicUrl()) return { status: 503, body: { error: "no_public_url", message: "Set PUBLIC_URL to an https address Twilio can reach" } }
  const to = String(body.to || "").replace(/[^\d+]/g, "")
  if (!/^\+\d{10,15}$/.test(to)) return { status: 400, body: { error: "bad_number", message: "Use the full number with country code, e.g. +919876543210" } }
  const allowed = env("CALL_ALLOWED_TO").split(",").map((s) => s.trim()).filter(Boolean)
  if (allowed.length && !allowed.includes(to)) return { status: 403, body: { error: "number_not_allowed" } }
  const lang = OPENING[body.lang] ? body.lang : "hi"
  const id = crypto.randomBytes(12).toString("hex")
  calls.set(id, { lang, loan: cleanLoan(body.loan), history: [], turns: 0, started: Date.now(), step: 0, tries: 0, right: 0 })
  setTimeout(() => calls.delete(id), 30 * 60 * 1000).unref?.()
  const sid = env("TWILIO_ACCOUNT_SID")
  const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls.json`, {
    method: "POST",
    headers: { authorization: "Basic " + Buffer.from(twilioAuth()).toString("base64"), "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: to, From: env("TWILIO_FROM").replace(/[^\d+]/g, ""), Url: `${publicUrl()}/api/call/voice?c=${id}&d=${pack(calls.get(id))}` }),
  })
  const reply = await r.json().catch(() => ({}))
  if (!r.ok) {
    calls.delete(id)
    console.error("[call start]", r.status, reply.message || "")
    return { status: 502, body: { error: "twilio_failed", message: reply.message || `Twilio said ${r.status}` } }
  }
  return { status: 200, body: { ok: true, callSid: reply.sid, status: reply.status } }
}

/** one answer in the check: graded by fixed rules, explained again once, her own questions to the agent */
async function storyTurn(id, call, said, synth) {
  const lang = call.lang
  const T = LINES[lang] || LINES.hi
  const F = facts(call.loan, lang)
  const f = F[call.step]
  const ask = async (pre) => gather(id, lang, await speakTwiml((pre ? pre + " " : "") + F[call.step].ask, lang, synth), call) + (await speakTwiml(line(BYE, lang), lang, synth))
  const next = async (pre) => {
    call.step++
    call.tries = 0
    if (call.step < 5) return ask(pre)
    // all five asked: the verdict, then her own questions
    const end = call.right === 5 ? T.allRight : T.some(call.right)
    return gather(id, lang, await speakTwiml(`${pre} ${end} ${T.free}`, lang, synth), call) + (await speakTwiml(line(BYE, lang), lang, synth))
  }
  if (!said) return ask(T.rupees)
  // her own question in the middle: the agent answers, then the same question again. Never graded.
  if (asksBack(said)) {
    let answer = T.officer
    try {
      const r = await askAgent({ question: said, lang, loan: call.loan, history: call.history })
      if (r.ok) answer = r.answer
    } catch (e) {
      console.error("[call agent]", e.message)
    }
    call.history.push({ role: "user", content: said }, { role: "assistant", content: answer })
    return ask(`${answer} ${T.back}`)
  }
  const n = saysDontKnow(said) ? null : await toNumber(said, lang)
  const ok = grade(f.expected, n, f.key)
  console.log("[call check]", f.key, JSON.stringify(said), "→", n, ok ? "right" : "not yet")
  if (ok) {
    call.right++
    return next(T.right[call.step % T.right.length])
  }
  if (n === null && !saysDontKnow(said) && call.tries < 1) {
    call.tries++
    return ask(T.rupees)
  }
  if (call.tries < 1) {
    call.tries++
    return ask(`${T.again} ${f.explain}`)
  }
  return next(T.officer)
}

/** the last call webhooks, for checking a demo call (what she said, what we did): no keys, no numbers */
const callLog = []
export const callEvents = () => callLog.slice(-30)
const note = (e) => { callLog.push({ t: new Date().toISOString().slice(11, 19), ...e }); if (callLog.length > 60) callLog.shift() }

/** Twilio's webhooks. A failure never ends the call with Twilio's "application error": she hears a sorry and the question again. */
export async function callRoute(req, res, url, synth) {
  const started = Date.now()
  try {
    await callRouteInner(req, res, url, synth)
    if (!url.pathname.includes("/clip/")) note({ path: url.pathname, ms: Date.now() - started, status: res.statusCode })
  } catch (e) {
    console.error("[call]", url.pathname, e.stack || e.message)
    note({ path: url.pathname, ms: Date.now() - started, error: String(e.message).slice(0, 200) })
    if (!res.headersSent) {
      const sorry = "<Say language=\"hi-IN\" voice=\"Polly.Aditi\">माफ़ कीजिए, एक गड़बड़ हुई। फिर से बोलिए।</Say>"
      let again = ""
      try { const call = unpack(url.searchParams.get("d")); if (call) again = gather(url.searchParams.get("c") || "", call.lang, sorry, call) } catch {}
      sendXml(res, twiml(again || sorry + "<Hangup/>"))
    }
  }
}

/** Twilio's webhooks. synth(text, lang) → mp3 Buffer (Sarvam), or null to use Twilio's voice. */
async function callRouteInner(req, res, url, synth) {
  const clip = url.pathname.match(/^\/api\/call\/clip\/([0-9a-f]{24})\.wav$/)
  if (clip) {
    const audio = clips.get(clip[1])
    if (!audio) return res.writeHead(404).end()
    res.writeHead(200, { "content-type": "audio/wav", "content-length": audio.length })
    return res.end(audio)
  }
  const id = url.searchParams.get("c") || ""
  let call = calls.get(id)
  if (!call) {
    // a restarted (or second) server: rebuild the call from its link
    call = unpack(url.searchParams.get("d"))
    if (!call) return sendXml(res, twiml(`<Say>Sorry, this call has ended.</Say><Hangup/>`))
    if (/^[0-9a-f]{24}$/.test(id)) calls.set(id, call)
  }
  const { lang } = call
  if (url.pathname === "/api/call/voice") {
    const T = LINES[lang] || LINES.hi
    const F = facts(call.loan, lang)
    call.step = 0; call.tries = 0; call.right = 0
    // the explanation plays first; listening starts with the first question
    const told = (await Promise.all([T.hello(call.loan), ...F.map((f) => f.explain)].map((p) => speakTwiml(p, lang, synth)))).join("")
    const first = await speakTwiml(T.nowAsk + " " + F[0].ask, lang, synth)
    return sendXml(res, twiml(told + gather(id, lang, first, call) + (await speakTwiml(line(BYE, lang), lang, synth))))
  }
  if (url.pathname === "/api/call/turn") {
    const form = await readForm(req)
    const said = String(form.SpeechResult || "").trim()
    note({ step: call.step || 0, said: said.slice(0, 80), confidence: form.Confidence })
    if ((call.step || 0) < 5) return sendXml(res, twiml(await storyTurn(id, call, said, synth)))
    if (!said) return sendXml(res, twiml(gather(id, lang, await speakTwiml(line(SORRY, lang), lang, synth), call) + (await speakTwiml(line(BYE, lang), lang, synth))))
    if (DONE.test(said) || call.turns >= 8) return sendXml(res, twiml((await speakTwiml(line(BYE, lang), lang, synth)) + "<Hangup/>"))
    let answer
    try {
      const r = await askAgent({ question: said, lang, loan: call.loan, history: call.history })
      answer = r.ok ? r.answer : line(SORRY, lang)
    } catch (e) {
      console.error("[call agent]", e.message)
      answer = lang === "en" ? "Sorry, I can't answer that right now. Please ask your loan officer." : "माफ़ कीजिए, अभी जवाब नहीं दे पा रही। अपने लोन अधिकारी से पूछिए।"
    }
    call.history.push({ role: "user", content: said }, { role: "assistant", content: answer })
    call.turns++
    const spoken = await speakTwiml(answer + " " + line(AGAIN, lang), lang, synth)
    return sendXml(res, twiml(gather(id, lang, spoken, call) + (await speakTwiml(line(BYE, lang), lang, synth))))
  }
  res.writeHead(404).end()
}
