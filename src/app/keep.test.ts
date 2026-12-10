/*
  DPDP: keeping a recording of her voice is its own question, never part of "may I listen?".
  Asked only when the officer has recording on and a microphone is open; a "no" keeps nothing and
  changes nothing else. In a language without the question (six of eleven), nothing is kept.
*/
import { describe, expect, it } from "vitest"
import { drive, fresh, heard, makeEnv, saidIn } from "./harness"
import { listenPlan, type Effect, type Env, type Event, type FlowState } from "./machine"
import { KEEP_LINES, NATIVE_REVIEW_KEEP, hasKeep } from "@/lib/keep"
import { DEMO_LOAN } from "@/lib/kfs"
import type { Lang } from "@/lib/numbers"
import { PACKS } from "@/lib/i18n"

const FIVE = ["hi", "mr", "ta", "kn", "en"] as const
const SIX_OTHERS = ["bn", "te", "gu", "pa", "ml", "or"] as const

function toConsent(o: { lang?: Lang; mic?: boolean; record?: boolean } = {}) {
  const env: Env = makeEnv({ canListen: true, micOpen: o.mic ?? true })
  const log: Effect[] = []
  const r = {
    log,
    s: fresh(env) as FlowState,
    go(ev: Event) {
      r.s = drive(r.s, ev, env, log)
      return r
    },
  }
  r.go({ type: "setLoan", loan: DEMO_LOAN }).go({ type: "setLang", lang: o.lang ?? "hi" })
  // recording is off by default; these tests are about the officer having turned it on, unless they say not
  r.go({ type: "setRecordAudio", on: o.record ?? true })
  return r.go({ type: "begin", profile: null }).go({ type: "officerStepsAway" }).go({ type: "borrowerStart" })
}

describe("keeping her voice: a question of its own", () => {
  it("recording is off until the officer turns it on: she isn't asked, nothing is kept, no microphone opens for it", () => {
    const env: Env = makeEnv({ canListen: true, micOpen: true })
    const log: Effect[] = []
    let s = fresh(env) as FlowState
    expect(s.recordAudio).toBe(false)
    for (const ev of [{ type: "setLoan", loan: DEMO_LOAN }, { type: "begin", profile: null }, { type: "officerStepsAway" }, { type: "borrowerStart" }, { type: "consent", yes: true }] as Event[]) s = drive(s, ev, env, log)
    expect(s.phase).toBe("alone")
    expect(s.consent?.keepAudio).toBe(false)
    expect(saidIn(log)).not.toContain(KEEP_LINES.hi.ask)
    expect(log.some((e) => e.kind === "openMic")).toBe(false)
  })

  it("after her yes to listening, in five languages; the first question no longer bundles it", () => {
    for (const lang of FIVE) {
      const r = toConsent({ lang })
      expect(saidIn(r.log)).toContain(PACKS[lang].say.consent(false))
      r.go({ type: "consent", yes: true })
      expect(r.s.phase).toBe("keep")
      expect(r.s.consent).toEqual({ voice: true, keepAudio: false })
      expect(saidIn(r.log)[saidIn(r.log).length - 1]).toBe(KEEP_LINES[lang].ask)
    }
  })

  it("her no keeps nothing, and the session goes on to the next question", () => {
    const r = toConsent().go({ type: "consent", yes: true }).go({ type: "keep", yes: false })
    expect(r.s.consent?.keepAudio).toBe(false)
    expect(saidIn(r.log)).toContain(KEEP_LINES.hi.no)
    expect(r.s.phase).toBe("alone")
    expect(listenPlan({ ...r.s, phase: "ask" }, true).record).toBe(false)
  })

  it("her yes keeps the sound of her answers", () => {
    const r = toConsent().go({ type: "consent", yes: true }).go({ type: "keep", yes: true })
    expect(r.s.consent?.keepAudio).toBe(true)
    expect(saidIn(r.log)).toContain(KEEP_LINES.hi.yes)
    expect(r.s.phase).toBe("alone")
    expect(listenPlan({ ...r.s, phase: "ask" }, true).record).toBe(true)
  })

  it("she can say it: हाँ / नहीं, and anything else asks for just yes or no", () => {
    expect(toConsent().go({ type: "consent", yes: true }).go(heard("हाँ, रखिए")).s.consent?.keepAudio).toBe(true)
    expect(toConsent().go({ type: "consent", yes: true }).go(heard("नहीं")).s.consent?.keepAudio).toBe(false)
    const r = toConsent().go({ type: "consent", yes: true }).go(heard("पता नहीं क्या"))
    expect(r.s.phase).toBe("keep")
    expect(saidIn(r.log)[saidIn(r.log).length - 1]).toBe(PACKS.hi.say.yesNoOnly)
  })

  it("not asked when recording is off or no microphone is open: nothing is kept", () => {
    for (const o of [{ record: false }, { mic: false }]) {
      const r = toConsent(o).go({ type: "consent", yes: true })
      expect(r.s.phase).toBe("alone")
      expect(r.s.consent?.keepAudio).toBe(false)
    }
  })

  it("in the six languages without the question, nothing is kept", () => {
    for (const lang of SIX_OTHERS) {
      const r = toConsent({ lang }).go({ type: "consent", yes: true })
      expect(r.s.phase).not.toBe("keep")
      expect(r.s.consent?.keepAudio).toBe(false)
    }
  })

  it("a no to listening: no recording question, nothing kept", () => {
    const r = toConsent().go({ type: "consent", yes: false })
    expect(saidIn(r.log)).not.toContain(KEEP_LINES.hi.ask)
    expect(r.s.consent?.keepAudio).toBe(false)
  })

  it("changing language on the question asks it again in the new one, or keeps nothing", () => {
    const r = toConsent().go({ type: "consent", yes: true }).go({ type: "setLang", lang: "ta" })
    expect(r.s.phase).toBe("keep")
    expect(saidIn(r.log)[saidIn(r.log).length - 1]).toBe(KEEP_LINES.ta.ask)
    const g = toConsent().go({ type: "consent", yes: true }).go({ type: "setLang", lang: "gu" })
    expect(g.s.phase).not.toBe("keep")
    expect(g.s.consent?.keepAudio).toBe(false)
  })

  it("lines: no amounts; Marathi, Tamil and Kannada need native review", () => {
    for (const lang of FIVE) for (const line of Object.values(KEEP_LINES[lang])) expect(line).not.toMatch(/₹|\d/)
    expect(FIVE.every(hasKeep)).toBe(true)
    expect(SIX_OTHERS.some(hasKeep)).toBe(false)
    expect([...NATIVE_REVIEW_KEEP].sort()).toEqual(["kn", "mr", "ta"])
  })
})
