/*
  Natural voice through our own server (which holds the Sarvam AI key):
  - speakCloud(): Sarvam Bulbul speaks the sentence; the server caches every sentence it has
    made, so the explanations cost nothing after the first borrower
  - listenCloud(): her answer is recorded on the phone, cut at the first pause by a small
    silence detector, and written down by Sarvam Saaras as words and as digits (never hinted
    with her loan's numbers: those are the answers)
  If the server can't be reached (GitHub Pages) or the key is missing, cloudReady() is false and speech.ts
  uses the phone's voice and the browser's recogniser instead.
  A dropped sentence is tried again after 15 s. "No credits left" (402) is not tried again: her next
  answer would go to a service that can't write it down, and she'd be asked to say it again. It stays
  off until the officer checks again, after topping up.
*/
import { useSyncExternalStore } from "react"
import type { Lang } from "@/lib/numbers"

export type CloudState = { checked: boolean; server: boolean; voice: boolean; voices: string[]; failed: boolean; creditsOut: boolean; agent?: string | null }

let state: CloudState = { checked: false, server: false, voice: false, voices: ["priya", "kavya", "neha", "ritu"], failed: false, creditsOut: false }
const subs = new Set<() => void>()
const set = (p: Partial<CloudState>) => {
  state = { ...state, ...p }
  subs.forEach((f) => f())
}
export const cloudStore = {
  get: () => state,
  subscribe: (fn: () => void) => {
    subs.add(fn)
    return () => subs.delete(fn)
  },
}
export const useCloud = () => useSyncExternalStore(cloudStore.subscribe, cloudStore.get, cloudStore.get)

/** True inside the Android app (Capacitor), where the page itself is not served by a Samjha server. */
export const isNativeApp = () => !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()

const SERVER_KEY = "samjha.server"
/** The Samjha server the Android app talks to, e.g. http://192.168.1.20:8080 ("" on the web: same site). */
export function serverAddress(): string {
  try {
    return localStorage.getItem(SERVER_KEY) ?? ""
  } catch {
    return ""
  }
}
const apiFor = (base: string) => (base ? base.replace(/\/+$/, "") + "/api" : "/api")

/** Where the API lives. A live binding: setServer() changes it for every module that imports it. */
export let API = apiFor(isNativeApp() ? serverAddress() : "")

/** Point the app at a Samjha server (Android app only), then check it. */
export function setServer(address: string) {
  let a = address.trim()
  if (a && !/^https?:\/\//i.test(a)) a = "http://" + a
  try {
    localStorage.setItem(SERVER_KEY, a)
  } catch {
    /* private mode: kept for this session only */
  }
  API = apiFor(a)
  return recheckCloud()
}

/** The officer checks again (say, after topping up Sarvam's credits): forget earlier failures. */
export function recheckCloud() {
  set({ checked: false, failed: false, creditsOut: false })
  return checkCloud()
}

export async function checkCloud(): Promise<CloudState> {
  if (isNativeApp() && !serverAddress()) {
    set({ checked: true, server: false, voice: false })
    return state
  }
  try {
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), 3000)
    const r = await fetch(`${API}/health`, { cache: "no-store", signal: ctl.signal })
    clearTimeout(t)
    const j = r.ok ? await r.json() : null
    set({ checked: true, server: !!j?.ok, voice: !!j?.voice, voices: j?.voices?.length ? j.voices : state.voices, agent: j?.agent ?? null })
  } catch {
    set({ checked: true, server: false, voice: false })
  }
  return state
}

/** The natural voice is usable right now (server reachable, key set, not failed this session). */
export const cloudReady = () => state.server && state.voice && !state.failed && !state.creditsOut
/** One sentence failed (a slow network, a dropped Wi-Fi): use the phone's voice, and try the natural voice again shortly. */
let retry: ReturnType<typeof setTimeout> | null = null
export const markCloudFailed = () => {
  set({ failed: true })
  if (retry) return
  retry = setTimeout(() => {
    retry = null
    void checkCloud().then((s) => {
      if (s.server && s.voice) set({ failed: false })
    })
  }, 15000)
}

// ---------------------------------------------------------------- speaking

const audioCache = new Map<string, Promise<string | null>>()
let current: HTMLAudioElement | null = null

function fetchAudio(text: string, lang: Lang, speaker: string, pace: number): Promise<string | null> {
  const key = JSON.stringify([text, lang, speaker, pace])
  let p = audioCache.get(key)
  if (!p) {
    // a slow network must not leave her in silence: after 10 s this sentence goes to the phone's own voice
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), 10000)
    p = fetch(`${API}/tts`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, lang, speaker, pace }), signal: ctl.signal })
      .then(async (r) => {
        if (r.status === 402) set({ creditsOut: true })
        return r.ok ? URL.createObjectURL(await r.blob()) : null
      })
      .catch(() => null)
      .finally(() => clearTimeout(t))
    audioCache.set(key, p)
    p.then((u) => {
      if (!u) audioCache.delete(key)
    })
  }
  return p
}

/** Start fetching a sentence we're about to say, so there's no gap between sentences. */
export function prefetchCloud(text: string, lang: Lang, speaker: string, pace: number) {
  void fetchAudio(text, lang, speaker, pace)
}

/** Speak one sentence. Resolves true when it finished, false if the voice failed (fall back). */
export async function speakCloud(text: string, lang: Lang, speaker: string, pace: number, alive: () => boolean): Promise<boolean> {
  const url = await fetchAudio(text, lang, speaker, pace)
  if (!url) return false
  if (!alive()) return true
  return new Promise((resolve) => {
    const a = new Audio(url)
    current = a
    let done = false
    const finish = (ok: boolean) => {
      if (done) return
      done = true
      if (current === a) current = null
      resolve(ok)
    }
    a.onended = () => finish(true)
    a.onerror = () => finish(false)
    a.onpause = () => finish(true) // stopped by hush()
    a.play().catch(() => finish(false))
  })
}

export function stopCloudAudio() {
  if (current) {
    current.pause()
    current = null
  }
}

// ---------------------------------------------------------------- listening

export type CloudHeard = { alts: string[]; confidence: number; error?: string }

let stream: MediaStream | null = null
async function micStream(): Promise<MediaStream | null> {
  if (stream && stream.getAudioTracks().some((t) => t.readyState === "live")) return stream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    return stream
  } catch {
    return null
  }
}

function pickMime() {
  const opts = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"]
  return opts.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported?.(m)) ?? ""
}

export type CloudListenHooks = {
  onLevel: (level: number) => void
  onState: (s: "listening" | "thinking" | "idle") => void
  setActive: (a: { stop: () => void; abort: () => void } | null) => void
}

/**
  Record until she stops talking (or, while the button is held, until it's released), then
  ask the server for the words. keepGoing() true = held: ignore pauses.
*/
export async function listenCloud(lang: Lang, keepGoing: () => boolean, hooks: CloudListenHooks, maxMs = 20000): Promise<CloudHeard> {
  const s = await micStream()
  if (!s) return { alts: [], confidence: 0, error: "not-allowed" }
  if (typeof MediaRecorder === "undefined") return { alts: [], confidence: 0, error: "unsupported" }
  const mime = pickMime()
  const rec = new MediaRecorder(s, mime ? { mimeType: mime } : undefined)
  const chunks: Blob[] = []
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  const ctx = new Ctx()
  const src = ctx.createMediaStreamSource(s)
  const an = ctx.createAnalyser()
  an.fftSize = 1024
  src.connect(an)
  const buf = new Uint8Array(an.fftSize)

  let aborted = false
  let stopWanted = false
  let spoke = false
  let lastVoice = 0
  const t0 = performance.now()
  // adapt to the room: the first quarter second sets the noise floor
  let floor = 0.01
  let calibrating = true

  return new Promise<CloudHeard>((resolve) => {
    let timer = 0
    const finishRecording = () => {
      clearInterval(timer)
      if (rec.state !== "inactive") rec.stop()
    }
    hooks.setActive({
      stop: () => {
        stopWanted = true
      },
      abort: () => {
        aborted = true
        stopWanted = true
      },
    })
    rec.onstop = async () => {
      hooks.onLevel(0)
      src.disconnect()
      void ctx.close()
      hooks.setActive(null)
      if (aborted) {
        hooks.onState("idle")
        return resolve({ alts: [], confidence: 0, error: "aborted" })
      }
      if (!spoke) {
        hooks.onState("idle")
        return resolve({ alts: [], confidence: 0, error: "no-speech" })
      }
      hooks.onState("thinking")
      try {
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" })
        const q = new URLSearchParams({ lang })
        const r = await fetch(`${API}/stt?${q}`, { method: "POST", headers: { "content-type": blob.type || "audio/webm" }, body: blob })
        hooks.onState("idle")
        if (r.status === 402) set({ creditsOut: true })
        if (!r.ok) return resolve({ alts: [], confidence: 0, error: "network" })
        const j = await r.json()
        // her words as words first (Samjha's grammar reads them), Sarvam's digits as the backup
        const alts = (Array.isArray(j.alternatives) ? j.alternatives : [j.transcript]).map((t: unknown) => String(t || "").trim()).filter(Boolean)
        resolve(alts.length ? { alts, confidence: 0.9 } : { alts: [], confidence: 0, error: "no-speech" })
      } catch {
        hooks.onState("idle")
        resolve({ alts: [], confidence: 0, error: "network" })
      }
    }
    rec.start(250)
    hooks.onState("listening")
    timer = window.setInterval(() => {
      an.getByteTimeDomainData(buf)
      let sum = 0
      for (const v of buf) sum += ((v - 128) / 128) ** 2
      const rms = Math.sqrt(sum / buf.length)
      const now = performance.now()
      if (calibrating) {
        floor = Math.max(floor, rms)
        if (now - t0 > 250) calibrating = false
      }
      const threshold = Math.max(0.02, floor * 2.2)
      hooks.onLevel(Math.min(1, rms * 6))
      if (rms > threshold) {
        spoke = true
        lastVoice = now
      }
      const held = keepGoing()
      if (stopWanted) return finishRecording()
      if (!held && spoke && now - lastVoice > 1100) return finishRecording() // she paused: done
      if (!held && !spoke && now - t0 > 7000) return finishRecording() // nothing said
      if (now - t0 > maxMs) return finishRecording()
    }, 60)
  })
}
