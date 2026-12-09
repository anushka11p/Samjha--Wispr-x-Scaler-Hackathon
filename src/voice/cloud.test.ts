/*
  When Sarvam has no credits left, the server answers 402. That is not a dropped network: trying
  again every 15 s would send her next answer to a voice service that can't write it down, and she
  would be asked to say it again, and again. So a 402 switches the natural voice off until the
  officer checks again (after topping up).
*/
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.stubGlobal("window", globalThis)
const tts = vi.hoisted(() => ({ reply: "402" as "402" | "down" | "ok" }))
vi.stubGlobal(
  "fetch",
  vi.fn(async (url: string) => {
    if (url.endsWith("/health")) return new Response(JSON.stringify({ ok: true, voice: true, voices: ["priya"] }), { status: 200 })
    if (tts.reply === "down") throw new TypeError("network down")
    if (tts.reply === "402") return new Response(JSON.stringify({ error: "credits_exhausted" }), { status: 402 })
    return new Response(new Blob(["mp3"]), { status: 200 })
  }),
)

const cloud = await import("./cloud")
const flush = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve()
}

describe("the natural voice when Sarvam's credits run out", () => {
  beforeEach(async () => {
    vi.useFakeTimers()
    await cloud.recheckCloud()
  })
  afterEach(() => vi.useRealTimers())

  it("a 402 switches it off and keeps it off: no retry every 15 s", async () => {
    tts.reply = "402"
    expect(cloud.cloudReady()).toBe(true)
    expect(await cloud.speakCloud("नमस्ते", "hi", "priya", 0.9, () => true)).toBe(false)
    cloud.markCloudFailed() // what speech.ts does when a sentence fails
    expect(cloud.cloudReady()).toBe(false)
    expect(cloud.cloudStore.get().creditsOut).toBe(true)
    await vi.advanceTimersByTimeAsync(16_000)
    await flush()
    expect(cloud.cloudReady()).toBe(false)
  })

  it("the officer checking again (after topping up) turns it back on", async () => {
    tts.reply = "402"
    await cloud.speakCloud("नमस्ते", "hi", "priya", 0.9, () => true)
    expect(cloud.cloudReady()).toBe(false)
    tts.reply = "ok"
    await cloud.recheckCloud()
    expect(cloud.cloudReady()).toBe(true)
    expect(cloud.cloudStore.get().creditsOut).toBe(false)
  })

  it("a dropped network is still tried again after 15 s", async () => {
    tts.reply = "down"
    expect(await cloud.speakCloud("फिर", "hi", "priya", 0.9, () => true)).toBe(false)
    cloud.markCloudFailed()
    expect(cloud.cloudReady()).toBe(false)
    await vi.advanceTimersByTimeAsync(16_000)
    await flush()
    expect(cloud.cloudReady()).toBe(true)
  })
})
