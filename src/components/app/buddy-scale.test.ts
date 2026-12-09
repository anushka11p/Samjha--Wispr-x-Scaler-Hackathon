import { describe, expect, it } from "vitest"
import { buddyScale } from "./buddy-scale"

describe("Sakhi's face on a small screen or with large text", () => {
  it("keeps its full size on a tall phone at normal text size", () => {
    expect(buddyScale(800)).toBe(1)
    expect(buddyScale(900)).toBe(1)
  })

  it("gives up height when the phone's text is made larger, so the words fit", () => {
    expect(buddyScale(800, 1.3)).toBeLessThan(buddyScale(800))
    expect(buddyScale(800, 1.15)).toBeGreaterThan(buddyScale(800, 1.3))
  })

  it("gives up height on a short screen", () => {
    expect(buddyScale(700)).toBeLessThan(1)
    expect(buddyScale(700)).toBeGreaterThan(buddyScale(600))
  })

  it("never shrinks below six tenths, and smaller text doesn't make it grow", () => {
    expect(buddyScale(400)).toBe(0.6)
    expect(buddyScale(800, 2)).toBe(0.6)
    expect(buddyScale(800, 0.85)).toBe(1)
  })
})
