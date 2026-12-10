import { describe, expect, it } from "vitest"
import { DEMO_LOAN, terms } from "./kfs"
import { decide, type Snapshot } from "./sarathi"

/** Sunita's loan: ₹2,860 a month, ₹250 if late; with 7 days of grace unless a test says otherwise */
const t = terms({ ...DEMO_LOAN, graceDays: 7 })
const noGrace = terms(DEMO_LOAN)
const snap = (s: Partial<Snapshot>): Snapshot => ({ cash: 0, incoming: 0, incomingDaysAway: 0, mustSpend: 0, daysToDue: 3, ...s })

describe("decide: pay, wait, or call the officer", () => {
  it("green: what is in hand after essentials covers the instalment; says what is left", () => {
    const d = decide(t, snap({ cash: 5000, mustSpend: 1000 }))
    expect(d).toMatchObject({ light: "green", left: 1140, lateCost: 0, callOfficer: false })
  })

  it("green: money arriving by the due date covers it", () => {
    const d = decide(t, snap({ cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 2, daysToDue: 3 }))
    expect(d).toMatchObject({ light: "green", left: 1640, payOnDay: 2 })
  })

  it("amber: short on the due date, but the money comes inside the grace days: wait, no late fee", () => {
    const d = decide(t, snap({ cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 6, daysToDue: 3 }))
    expect(d).toMatchObject({ light: "amber", payOnDay: 6, lateCost: 0, callOfficer: false })
  })

  it("red: nothing coming: the late fee from her KFS, and call the officer before the due date", () => {
    const d = decide(t, snap({ cash: 1500, mustSpend: 1000 }))
    expect(d).toMatchObject({ light: "red", lateCost: 250, callOfficer: true, left: null, payOnDay: null })
  })

  it("red: the money comes, but after the grace days", () => {
    expect(decide(t, snap({ cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 11, daysToDue: 3 })).light).toBe("red")
    // the last day of grace still counts
    expect(decide(t, snap({ cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 10, daysToDue: 3 })).light).toBe("amber")
  })

  it("red: the money that comes isn't enough", () => {
    expect(decide(t, snap({ cash: 1000, incoming: 1000, incomingDaysAway: 2 })).light).toBe("red")
  })

  it("with no grace days entered, amber never shows", () => {
    expect(decide(noGrace, snap({ cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 4, daysToDue: 3 })).light).toBe("red")
    expect(decide(noGrace, snap({ cash: 2000, mustSpend: 500, incoming: 3000, incomingDaysAway: 3, daysToDue: 3 })).light).toBe("green")
  })

  it("essentials always come first: ₹3,000 in hand covers a ₹2,900 kisht, but not with ₹1,500 of medicine", () => {
    const spec = terms({ ...DEMO_LOAN, emi: 2900 })
    expect(decide(spec, snap({ cash: 3000 })).light).toBe("green")
    expect(decide(spec, snap({ cash: 3000, mustSpend: 1500 })).light).toBe("red")
  })

  it("reports free money and the gap the way the rule is written", () => {
    const d = decide(t, snap({ cash: 3000, mustSpend: 1500, incoming: 1000, incomingDaysAway: 20 }))
    expect(d.free).toBe(2500) // 3,000 + 1,000 − 1,500
    expect(d.gap).toBe(360) // 2,860 − 2,500
  })

  it("essentials bigger than the cash in hand are still essentials", () => {
    const d = decide(t, snap({ cash: 500, mustSpend: 2000, incoming: 6000, incomingDaysAway: 2 }))
    expect(d).toMatchObject({ light: "green", left: 1640 })
  })
})
