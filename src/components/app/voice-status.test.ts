import { describe, expect, it } from "vitest"
import type { CloudState } from "@/voice/cloud"
import { voiceStatus } from "./voice-status"

const working: CloudState = { checked: true, server: true, voice: true, voices: ["priya"], failed: false, creditsOut: false }

describe("the officer's voice panel", () => {
  it("says the natural voice is on when the server has the key and Sarvam hasn't refused or failed", () => {
    expect(voiceStatus(working, true, false)).toEqual({ ready: true, text: expect.stringMatching(/Natural voice on/) })
  })

  it("with no Sarvam credits left, says so and does not show the natural voice as on", () => {
    const s = voiceStatus({ ...working, creditsOut: true }, true, true)
    expect(s.ready).toBe(false)
    expect(s.text).toMatch(/no credits left/)
  })

  it("a sentence that didn't come back is not shown as on", () => {
    expect(voiceStatus({ ...working, failed: true }, true, false)).toEqual({ ready: false, text: expect.stringMatching(/didn't answer/) })
  })

  it("the phone's voice, when the officer picks it", () => {
    expect(voiceStatus(working, false, true)).toEqual({ ready: false, text: "Using the phone's own voice." })
  })

  it("the Android app with no server tells the officer to check the address", () => {
    expect(voiceStatus({ ...working, server: false, voice: false }, true, true).text).toMatch(/Can't reach the Samjha server/)
  })
})
