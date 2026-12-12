/*
  The voice layer. Samjha speaks and listens through Sarvam AI on our own server (cloud.ts;
  the server holds the key). If the server or the key is missing, the browser's own tools take over:
  - speechSynthesis for Samjha's voice, sentence by sentence (Chrome cuts long utterances)
  - SpeechRecognition for hers, hands-free or push-to-talk, with several alternatives per utterance.
    In Chrome this is Google's speech service.
  Either way, everything after the text (numbers, right or wrong, the record) happens on the phone,
  by fixed rules.
  - an optional mic meter + recorder so the officer can replay her own answers
  Every failure has a way out: no voice → captions, no recogniser → pictures or typing.
*/
import { useSyncExternalStore } from "react"
import { PACKS } from "@/lib/i18n"
import { hindiWords, kannadaWords, marathiWords, type Lang } from "@/lib/numbers"
import { detectIssue, issueFromError, type VoiceIssue } from "./support"
import { TextToSpeech } from "@capacitor-community/text-to-speech"
import { cloudReady, isNativeApp, listenCloud, markCloudFailed, prefetchCloud, speakCloud, stopCloudAudio } from "./cloud"

/** Which voice Samjha uses: Sarvam's natural voice (when the server has a key) or the phone's own. */
export type VoicePrefs = { engine: "natural" | "phone"; speaker: string }
/** Priya: the clearest numbers in Hindi, Marathi and Tamil in our test (Neha dropped ₹29,400). */
export const DEFAULT_SPEAKER = "priya"
let prefs: VoicePrefs = { engine: "natural", speaker: DEFAULT_SPEAKER }
export function setVoicePrefs(p: Partial<VoicePrefs>) {
  prefs = { ...prefs, ...p }
}
export const usingNaturalVoice = () => prefs.engine === "natural" && cloudReady()

export type VoiceState = {
  speaking: boolean
  caption: string
  listening: boolean
  /** her answer is recorded and on its way to be turned into words */
  thinking: boolean
  interim: string
  level: number
}

let snap: VoiceState = { speaking: false, caption: "", listening: false, thinking: false, interim: "", level: 0 }
const subs = new Set<() => void>()
const set = (p: Partial<VoiceState>) => {
  snap = { ...snap, ...p }
  subs.forEach((f) => f())
}
export const voiceStore = {
  get: () => snap,
  subscribe: (fn: () => void) => {
    subs.add(fn)
    return () => subs.delete(fn)
  },
}
export const useVoice = () => useSyncExternalStore(voiceStore.subscribe, voiceStore.get, voiceStore.get)

// ---------------- speaking ----------------

/** The currency and percent words each voice reads after a number. */
const MONEY: Record<Lang, { cur: string; pct: string }> = {
  hi: { cur: "रुपये", pct: "प्रतिशत" },
  mr: { cur: "रुपये", pct: "टक्के" },
  ta: { cur: "ரூபாய்", pct: "சதவீதம்" },
  kn: { cur: "ರೂಪಾಯಿ", pct: "ಶೇಕಡಾ" },
  bn: { cur: "টাকা", pct: "শতাংশ" },
  te: { cur: "రూపాయలు", pct: "శాతం" },
  gu: { cur: "રૂપિયા", pct: "ટકા" },
  pa: { cur: "ਰੁਪਏ", pct: "ਪ੍ਰਤੀਸ਼ਤ" },
  ml: { cur: "രൂപ", pct: "ശതമാനം" },
  or: { cur: "ଟଙ୍କା", pct: "ପ୍ରତିଶତ" },
  en: { cur: "rupees", pct: "percent" },
}
/** Hindi, Marathi and Kannada amounts are spoken as words; the others as "2,860 টাকা", which Sarvam reads as an amount (a bare 2860 it reads digit by digit). */
const inWords: Partial<Record<Lang, (n: number) => string>> = { hi: hindiWords, mr: marathiWords, kn: kannadaWords }

/** Turn ₹29,400 into words the voice will actually say well: "उनतीस हज़ार चार सौ रुपये". */
export function speakable(text: string, lang: Lang) {
  const m = MONEY[lang]
  let out = text.replace(/(₹\s?)?(\d[\d,]*)(\.\d+)?(\s?%)?/g, (_m, cur: string | undefined, num: string, dec: string | undefined, pct: string | undefined) => {
    const n = Number(num.replace(/,/g, "") + (dec ?? ""))
    if (!Number.isFinite(n)) return _m
    const whole = Number.isInteger(n)
    if (pct) return lang === "hi" ? `${whole ? hindiWords(n) : n} ${m.pct}` : `${n} ${m.pct}`
    const words = whole ? inWords[lang] : undefined
    const w = words ? words(n) : whole && n >= 1000 ? n.toLocaleString("en-IN") : String(n)
    return cur ? `${w} ${m.cur}` : w
  })
  if (lang === "mr") out = out.replace(/रुपये चे/g, "रुपयांचे").replace(/रुपये चा/g, "रुपयांचा")
  return out.replace(/'/g, "")
}

const synth = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null
let voices: SpeechSynthesisVoice[] = []
const loadVoices = () => {
  if (synth) voices = synth.getVoices()
}
if (synth) {
  loadVoices()
  synth.addEventListener?.("voiceschanged", loadVoices)
}

export function voiceFor(lang: Lang): SpeechSynthesisVoice | null {
  const bcp = PACKS[lang].bcp.toLowerCase()
  const base = bcp.slice(0, 2)
  const cands = voices.filter((v) => v.lang.toLowerCase().replace("_", "-").startsWith(base))
  // Marathi is written in Devanagari: a Hindi voice reads it closely enough when no Marathi voice is installed.
  if (!cands.length && lang === "mr") return voiceFor("hi")
  if (!cands.length) return null
  const score = (v: SpeechSynthesisVoice) => {
    const n = v.name.toLowerCase()
    let s = 0
    if (v.lang.toLowerCase().replace("_", "-") === bcp) s += 4
    if (n.includes("google")) s += 3
    if (/natural|neural|enhanced|premium/.test(n)) s += 2
    if (/lekha|swara|kalpana|neerja|veena|heera|vani|female/.test(n)) s += 1
    return s
  }
  return cands.sort((a, b) => score(b) - score(a))[0]
}

/** Can this device speak the language aloud? (If we can't tell yet, assume yes.) */
export function canSpeak(lang: Lang) {
  if (!synth) return isNativeApp()
  return voices.length === 0 || voiceFor(lang) !== null
}

const splitSentences = (t: string) =>
  t
    .split(/(?<=[।.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean)

let gen = 0
let rateMul = 1

/** Speak a little faster (demos, or a borrower who wants it): 1 = the calm default. */
export function setVoiceRate(mult: number) {
  rateMul = Math.max(0.7, Math.min(1.5, mult))
}

/** The Android app's WebView has no speechSynthesis: Android's own text-to-speech speaks instead. */
async function speakNative(text: string, lang: Lang, estimate: number, my: number): Promise<void> {
  const opts = { text, lang: PACKS[lang].bcp, rate: (lang === "en" ? 0.95 : 0.9) * rateMul, pitch: 1.04, category: "playback" }
  let timer: ReturnType<typeof setTimeout> | undefined
  // a voice engine that never answers must not freeze the conversation: give up after the same limit as the browser voice
  const limit = new Promise<"late">((r) => (timer = setTimeout(() => r("late"), estimate * 2.2 + 4000)))
  try {
    // once more after a hiccup (Google's voice can fail a line while it fetches the language pack)
    const spoken = TextToSpeech.speak(opts).catch(() => new Promise((r) => setTimeout(r, 400)).then(() => (my === gen ? TextToSpeech.speak(opts) : undefined)))
    if ((await Promise.race([spoken, limit])) === "late" && my === gen) void TextToSpeech.stop().catch(() => {})
  } catch {
    // no voice installed for this language (or stopped by hush): show the caption for as long as it would take to say
    await new Promise((r) => setTimeout(r, Math.min(9000, estimate)))
  } finally {
    clearTimeout(timer)
  }
}

function speakOne(display: string, lang: Lang, my: number): Promise<void> {
  const text = speakable(display, lang)
  const estimate = Math.max(1400, (text.length * 85) / rateMul)
  if (!synth && isNativeApp()) return speakNative(text, lang, estimate, my)
  const voice = voiceFor(lang)
  // No synthesiser, or this device has voices but none for the language: show the caption for as long as it would take to say.
  if (!synth || (voices.length > 0 && !voice)) return new Promise((r) => setTimeout(r, Math.min(9000, estimate)))
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text)
    u.lang = voice?.lang ?? PACKS[lang].bcp
    if (voice) u.voice = voice
    u.rate = (lang === "en" ? 0.95 : 0.9) * rateMul
    u.pitch = 1.04
    let done = false
    const finish = () => {
      if (done) return
      done = true
      clearTimeout(timer)
      resolve()
    }
    const timer = setTimeout(() => {
      if (my === gen) synth.cancel()
      finish()
    }, estimate * 2.2 + 2500)
    u.onend = finish
    u.onerror = finish
    synth.speak(u)
    // Chrome sometimes leaves the queue paused after a cancel
    if (synth.paused) synth.resume()
  })
}

/** Speak a paragraph sentence by sentence. A newer say() or hush() cancels the rest. */
export async function say(text: string, lang: Lang): Promise<boolean> {
  const my = ++gen
  if (synth?.speaking || synth?.pending) {
    synth.cancel()
    await new Promise((r) => setTimeout(r, 60))
  }
  set({ speaking: true })
  const parts = splitSentences(text)
  const pace = 0.9 * rateMul // a touch slower than normal speech: these are numbers she has to remember
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]
    if (my !== gen) return false
    set({ caption: part })
    if (usingNaturalVoice()) {
      // fetch the next sentence while this one plays, so there's no gap
      if (parts[i + 1]) prefetchCloud(speakable(parts[i + 1], lang), lang, prefs.speaker, pace)
      const ok = await speakCloud(speakable(part, lang), lang, prefs.speaker, pace, () => my === gen)
      if (ok) continue
      // stopped while it loaded (she cut in, or the officer did): not a failure, and nothing more is said
      if (my !== gen) return false
      markCloudFailed() // the natural voice failed: finish on the phone's voice, and stay there
    }
    await speakOne(part, lang, my)
  }
  if (my !== gen) return false
  set({ speaking: false })
  return true
}

export function hush() {
  gen++
  synth?.cancel()
  if (isNativeApp()) void TextToSpeech.stop().catch(() => {})
  stopCloudAudio()
  set({ speaking: false })
}

export function setCaption(caption: string) {
  set({ caption })
}

// ---------------- listening ----------------

type Alt = { transcript: string; confidence: number }
type SR = {
  lang: string
  interimResults: boolean
  continuous: boolean
  maxAlternatives: number
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<Alt> & { isFinal: boolean }> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
  onaudiostart: (() => void) | null
  onspeechstart: (() => void) | null
}
type SRCtor = new () => SR
const SRClass: SRCtor | null =
  typeof window !== "undefined" ? ((window as unknown as { SpeechRecognition?: SRCtor; webkitSpeechRecognition?: SRCtor }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: SRCtor }).webkitSpeechRecognition ?? null) : null

/** Set when the speech service itself turned out to be unreachable (Brave and friends). */
let serviceIssue: VoiceIssue | null = null

/** Why voice can't work in this browser right now, or null if it can. */
export function voiceIssue(): VoiceIssue | null {
  if (usingNaturalVoice()) return null // Sarvam listens through our server: works in any browser with a mic
  if (serviceIssue) return serviceIssue
  return detectIssue({
    hasSR: SRClass !== null,
    secure: typeof window === "undefined" || window.isSecureContext,
    brave: typeof navigator !== "undefined" && "brave" in navigator,
  })
}

export const canListen = () => voiceIssue() === null

export type Heard = { alts: string[]; confidence: number; error?: string }

const STOP_TAIL_MS = 320 // keep the mic open briefly after release so the last word isn't clipped
const STOP_WATCHDOG_MS = 4000 // if the recogniser never reports back after stop(), give up cleanly
const FATAL = new Set(["not-allowed", "service-not-allowed", "audio-capture", "language-not-supported", "bad-grammar", "network"])

let session = 0
let active: { stop: () => void; abort: () => void } | null = null
let pulse = 0

/**
 * Start listening. Resolves once the recogniser has really finished (after stopListening(), a pause, or an error).
 * `keepGoing` is asked whenever the browser ends a segment on its own (Chrome does that at every pause):
 * while it returns true (finger still on the button) a fresh segment starts and the words are joined.
 */
export type ListenOpts = { prefer?: "cloud" | "browser" }

export function listen(lang: Lang, keepGoing: () => boolean = () => false, opts: ListenOpts = {}): Promise<Heard> {
  const browserOk = SRClass !== null && detectIssue({ hasSR: true, secure: typeof window === "undefined" || window.isSecureContext, brave: typeof navigator !== "undefined" && "brave" in navigator }) === null && !serviceIssue
  if (usingNaturalVoice() && !(opts.prefer === "browser" && browserOk)) return listenNatural(lang, keepGoing)
  return listenBrowser(lang, keepGoing)
}

async function listenNatural(lang: Lang, keepGoing: () => boolean): Promise<Heard> {
  active?.abort()
  ++session
  set({ listening: true, thinking: false, interim: "" })
  const heard = await listenCloud(lang, keepGoing, {
    onLevel: (level) => set({ level }),
    onState: (st) => set({ listening: st === "listening", thinking: st === "thinking" }),
    setActive: (a) => {
      active = a
    },
  })
  set({ listening: false, thinking: false })
  if (heard.error === "network") {
    // the speech service didn't answer: say nothing went wrong with her, and use the browser next time
    markCloudFailed()
    return { alts: [], confidence: 0, error: "no-speech" }
  }
  return heard
}

function listenBrowser(lang: Lang, keepGoing: () => boolean): Promise<Heard> {
  const Ctor = SRClass
  if (!Ctor) return Promise.resolve({ alts: [], confidence: 0, error: "unsupported" })
  active?.abort()
  const token = ++session

  const banked: Alt[][] = []
  let finals: Alt[][] = []
  let interim = ""
  let error: string | undefined
  let stopWanted = false
  let ended = false
  let started = false
  let startedAt = 0
  let restarts = 0
  let rec: SR | null = null
  let tail = 0
  let watchdog = 0

  return new Promise((resolve) => {
    const mine = () => token === session

    const finish = (aborted = false) => {
      if (ended) return
      ended = true
      clearTimeout(tail)
      clearTimeout(watchdog)
      if (mine()) {
        active = null
        set({ listening: false })
        stopFakeMeter()
      }
      const all = [...banked, ...finals]
      const top = all.map((a) => a[0]?.transcript ?? "").join(" ").trim()
      const alts: string[] = []
      if (top) alts.push(top)
      if (all.length === 1) for (const a of all[0].slice(1)) if (a.transcript.trim()) alts.push(a.transcript.trim())
      if (!alts.length && interim.trim()) alts.push(interim.trim()) // some phones only ever send interim text
      const confidence = all.length ? Math.min(...all.map((f) => f[0]?.confidence ?? 0)) : 0
      // a dead speech service won't come back on the next press: remember it so the UI stops offering the mic
      if (!alts.length && issueFromError(error) === "service") serviceIssue = "service"
      resolve({ alts, confidence, error: alts.length ? undefined : aborted ? "aborted" : error ?? "no-speech" })
    }

    const scheduleStop = () => {
      clearTimeout(tail)
      tail = window.setTimeout(() => {
        try {
          rec?.stop()
        } catch {
          /* already stopped */
        }
        clearTimeout(watchdog)
        watchdog = window.setTimeout(() => {
          try {
            rec?.abort()
          } catch {
            /* already stopped */
          }
          finish()
        }, STOP_WATCHDOG_MS)
      }, STOP_TAIL_MS)
    }

    const requestStop = () => {
      if (ended) return
      stopWanted = true
      if (started) scheduleStop()
      else {
        // released before the recogniser woke up: stop as soon as it does, but never hang forever
        clearTimeout(watchdog)
        watchdog = window.setTimeout(() => {
          try {
            rec?.abort()
          } catch {
            /* already stopped */
          }
          finish()
        }, 8000)
      }
    }

    const begin = () => {
      const r = new Ctor()
      rec = r
      started = false
      startedAt = performance.now()
      finals = []
      r.lang = PACKS[lang].bcp
      r.interimResults = true
      r.continuous = false
      r.maxAlternatives = 4

      const markStarted = () => {
        if (rec !== r || started) return
        started = true
        startedAt = performance.now()
        if (stopWanted) {
          clearTimeout(watchdog)
          scheduleStop()
        }
      }
      r.onaudiostart = markStarted
      r.onstart = () => {
        // browsers that never fire audiostart: treat "started" as ready shortly after
        window.setTimeout(markStarted, 500)
      }
      r.onresult = (e) => {
        if (rec !== r) return
        const fin: Alt[][] = []
        let live = ""
        for (let i = 0; i < e.results.length; i++) {
          const res = e.results[i]
          const list = Array.from({ length: res.length }, (_, k) => res[k])
          if (res.isFinal) fin.push(list)
          else live += list[0]?.transcript ?? ""
        }
        finals = fin
        interim = [...banked.map((a) => a[0]?.transcript ?? ""), ...fin.map((f) => f[0]?.transcript ?? ""), live].join(" ").replace(/\s+/g, " ").trim()
        pulse = 1
        if (mine()) set({ interim })
      }
      r.onerror = (e) => {
        if (rec === r) error = e.error
      }
      r.onend = () => {
        if (rec !== r || ended) return
        banked.push(...finals)
        finals = []
        const ranMs = performance.now() - startedAt
        const fatal = error !== undefined && FATAL.has(error)
        if (!stopWanted && mine() && keepGoing() && !fatal && started && ranMs > 250 && restarts < 8) {
          restarts++
          error = undefined
          try {
            begin() // Chrome ended the segment at a pause while the button is still held: carry on
            return
          } catch {
            /* fall through and finish */
          }
        }
        finish()
      }
      r.start()
    }

    active = {
      stop: requestStop,
      abort: () => {
        stopWanted = true
        try {
          rec?.abort()
        } catch {
          /* already stopped */
        }
        finish(true)
      },
    }
    set({ listening: true, interim: "" })
    startFakeMeter()
    try {
      begin()
    } catch {
      finish()
    }
  })
}

export function stopListening() {
  active?.stop()
}
export function abortListening() {
  active?.abort()
}

// a gentle synthetic level when we can't read the mic directly (most phones)
let fakeRaf = 0
function startFakeMeter() {
  if (mic.metering) return
  cancelAnimationFrame(fakeRaf)
  const t0 = performance.now()
  const tick = () => {
    const t = (performance.now() - t0) / 1000
    pulse *= 0.92
    set({ level: Math.min(1, 0.18 + 0.12 * Math.sin(t * 7) + pulse * 0.55) })
    fakeRaf = requestAnimationFrame(tick)
  }
  fakeRaf = requestAnimationFrame(tick)
}
function stopFakeMeter() {
  cancelAnimationFrame(fakeRaf)
  if (!mic.metering) set({ level: 0 })
}

// ---------------- the microphone itself (desktop): real level + answer clips ----------------

export const mic = {
  stream: null as MediaStream | null,
  ctx: null as AudioContext | null,
  analyser: null as AnalyserNode | null,
  recorder: null as MediaRecorder | null,
  chunks: [] as Blob[],
  metering: false,
  raf: 0,

  async open(): Promise<boolean> {
    if (this.stream) return true
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      this.ctx = new AudioContext()
      const src = this.ctx.createMediaStreamSource(this.stream)
      this.analyser = this.ctx.createAnalyser()
      this.analyser.fftSize = 512
      src.connect(this.analyser)
      return true
    } catch {
      this.stream = null
      return false
    }
  },

  startMeter() {
    if (!this.analyser) return
    this.metering = true
    const buf = new Uint8Array(this.analyser.fftSize)
    const tick = () => {
      if (!this.analyser || !this.metering) return
      this.analyser.getByteTimeDomainData(buf)
      let sum = 0
      for (const v of buf) sum += ((v - 128) / 128) ** 2
      const rms = Math.sqrt(sum / buf.length)
      set({ level: Math.min(1, snap.level * 0.6 + Math.min(1, rms * 5.5) * 0.4) })
      this.raf = requestAnimationFrame(tick)
    }
    void this.ctx?.resume()
    this.raf = requestAnimationFrame(tick)
  },

  stopMeter() {
    this.metering = false
    cancelAnimationFrame(this.raf)
    set({ level: 0 })
  },

  startClip() {
    if (!this.stream || typeof MediaRecorder === "undefined") return
    try {
      this.chunks = []
      this.recorder = new MediaRecorder(this.stream)
      this.recorder.ondataavailable = (e) => e.data.size && this.chunks.push(e.data)
      this.recorder.start()
    } catch {
      this.recorder = null
    }
  },

  stopClip(): Promise<string | null> {
    const r = this.recorder
    if (!r || r.state === "inactive") return Promise.resolve(null)
    return new Promise((resolve) => {
      r.onstop = () => resolve(this.chunks.length ? URL.createObjectURL(new Blob(this.chunks, { type: r.mimeType })) : null)
      r.stop()
    })
  },

  close() {
    this.stopMeter()
    this.stream?.getTracks().forEach((t) => t.stop())
    void this.ctx?.close()
    this.stream = null
    this.ctx = null
    this.analyser = null
  },
}
