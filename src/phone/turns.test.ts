/* Her turn on a simulated call: she can cut in while Samjha is still talking. */
import { describe, expect, it } from "vitest"
import { Turns } from "./turns"

const tick = () => new Promise((r) => setTimeout(r, 0))
/** waits until it's true, not a fixed time: a busy machine can run timers late */
async function until(ok: () => boolean, ms = 3000) {
  const end = Date.now() + ms
  while (!ok() && Date.now() < end) await new Promise((r) => setTimeout(r, 5))
}

/** A call that says its lines one by one, then waits for her, like runReminder over a line. */
function fakeCall(t: Turns<string>, lines: string[]) {
  const said: string[] = []
  const heard: string[] = []
  const run = (async () => {
    for (const l of lines) await t.say(async () => {
      said.push(l)
      await new Promise((r) => setTimeout(r, 30))
    })
    heard.push(await t.listen())
  })()
  return { said, heard, run }
}

describe("her turn on a simulated call", () => {
  it("an answer before her turn is refused; at her turn it goes through", async () => {
    const t = new Turns<string>(() => {})
    expect(t.answer("हाँ")).toBe(false)
    const c = fakeCall(t, ["नमस्ते"]) // not awaited: it waits for her
    await until(() => t.open)
    expect(t.open).toBe(true)
    expect(t.answer("हाँ")).toBe(true)
    await c.run
    expect(c.heard).toEqual(["हाँ"])
  })

  it("cutting in stops the voice and skips the lines left, straight to her turn", async () => {
    let stopped = 0
    const t = new Turns<string>(() => stopped++)
    const c = fakeCall(t, ["one", "two", "three"])
    await tick()
    expect(await t.cutIn()).toBe(true)
    expect(stopped).toBe(1)
    expect(c.said).toEqual(["one"])
    t.answer("1")
    await c.run
    expect(c.heard).toEqual(["1"])
  })

  it("after her answer, the next lines are said again", async () => {
    const t = new Turns<string>(() => {})
    const said: string[] = []
    const run = (async () => {
      await t.say(async () => void said.push("a"))
      await t.listen()
      await t.say(async () => void said.push("b"))
    })()
    await tick()
    await t.cutIn()
    t.answer("x")
    await run
    expect(said).toEqual(["a", "b"])
  })

  it("with no call waiting for her, cutting in gives up and leaves nothing skipped", async () => {
    const t = new Turns<string>(() => {}, async () => {})
    expect(await t.cutIn(200)).toBe(false)
    const said: string[] = []
    await t.say(async () => void said.push("later line"))
    expect(said).toEqual(["later line"])
  })

  it("reset drops a waiting turn and any skipping", async () => {
    const t = new Turns<string>(() => {})
    void t.listen()
    expect(t.open).toBe(true)
    t.reset()
    expect(t.open).toBe(false)
    expect(t.answer("late")).toBe(false)
  })
})
