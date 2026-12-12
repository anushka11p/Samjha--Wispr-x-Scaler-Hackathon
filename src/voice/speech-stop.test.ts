/*
  Stopping Samjha while her natural voice is still loading (she taps the mic to answer, or the
  officer interrupts) is not Sarvam failing. Before, it was counted as a failure: the natural voice
  was switched off for the rest of the session, and the line was then said anyway in the phone's voice.
*/
import { beforeEach, describe, expect, it, vi } from "vitest"

const cloud = vi.hoisted(() => ({ resolve: null as ((ok: boolean) => void) | null, failed: 0 }))
vi.mock("./cloud", () => ({
  cloudReady: () => true,
  isNativeApp: () => false,
  listenCloud: async () => ({ alts: [], confidence: 0 }),
  markCloudFailed: () => void cloud.failed++,
  prefetchCloud: () => {},
  stopCloudAudio: () => cloud.resolve?.(false), // stopping the audio ends the pending line, unsaid
  speakCloud: () => new Promise<boolean>((r) => (cloud.resolve = r)),
}))

import { hush, say } from "./speech"

describe("stopping Samjha while her natural voice loads", () => {
  beforeEach(() => {
    cloud.resolve = null
    cloud.failed = 0
  })

  it("isn't a failure of the voice, and the line isn't said in the phone's voice instead", async () => {
    const t0 = Date.now()
    const done = say("नमस्ते।", "hi")
    await new Promise((r) => setTimeout(r, 10))
    hush()
    expect(await done).toBe(false)
    expect(cloud.failed).toBe(0)
    expect(Date.now() - t0).toBeLessThan(500) // the phone's voice would have taken over a second
  })

  it("a real failure still falls back to the phone's voice", async () => {
    const done = say("नमस्ते।", "hi")
    await new Promise((r) => setTimeout(r, 10))
    cloud.resolve?.(false)
    expect(await done).toBe(true)
    expect(cloud.failed).toBe(1)
  })
})
