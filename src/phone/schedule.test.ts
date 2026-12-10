/*
  When Samjha would call, and what goes to a person. Fixed rules, tested; nothing here places a call
  (the phone line is designed, not production: see the README).
*/
import { describe, expect, it } from "vitest"
import { callsFor, debtTrap, dueDates, lowMonthHeadsUps, mayCallAt, supportReason, TRAP_COUNT } from "./schedule"

describe("the calls", () => {
  it("the instalments fall on the same day each month, moved to the month's last day when it is shorter", () => {
    expect(dueDates("2027-01-31", 3)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"])
    expect(dueDates("2027-01-13", 2)).toEqual(["2027-01-13", "2027-02-13"])
  })

  it("two days before the first instalment: the one-question check; three days before every later one: a reminder", () => {
    expect(callsFor("2027-01-13", 3)).toEqual([
      { on: "2027-01-11", kind: "check", due: "2027-01-13", n: 1 },
      { on: "2027-02-10", kind: "remind", due: "2027-02-13", n: 2 },
      { on: "2027-03-10", kind: "remind", due: "2027-03-13", n: 3 },
    ])
  })
})

describe("to a person: support, never collections", () => {
  it("two late payments, or 'paisa nahi hai' on a call", () => {
    expect(supportReason({ late: [0, 3, 0, 5], noMoney: false })).toBe("twoLate")
    expect(supportReason({ late: [0, 3, 0, 0], noMoney: false })).toBe(null)
    expect(supportReason({ late: [], noMoney: true })).toBe("noMoney")
  })
})

describe("on her phone only: her low months (her profile never leaves the phone)", () => {
  it("a heads-up a week before a low month that has an instalment", () => {
    const dues = dueDates("2027-03-13", 6) // Mar..Aug
    expect(lowMonthHeadsUps(dues, [5, 6])).toEqual([
      { on: "2027-04-24", month: 5, due: "2027-05-13" },
      { on: "2027-05-25", month: 6, due: "2027-06-13" },
    ])
    expect(lowMonthHeadsUps(dues, [11])).toEqual([])
    expect(lowMonthHeadsUps(dues, [])).toEqual([])
  })
})

describe("a debt trap: several instalments in one week", () => {
  it(`${TRAP_COUNT} or more within seven days, counting across the month's end`, () => {
    expect(debtTrap(13, [10, 15])).toBe(true)
    expect(debtTrap(2, [29, 30])).toBe(true)
    expect(debtTrap(13, [2, 25])).toBe(false)
    expect(debtTrap(13, [15])).toBe(false)
    // her other instalments' days unknown: no warning, never a guess
    expect(debtTrap(13, [])).toBe(false)
  })
})

describe("calling hours", () => {
  it("only from 8 am to 7 pm: the hours RBI sets for recovery calls, kept for a reminder too", () => {
    expect([7, 8, 12, 18, 19, 22].map(mayCallAt)).toEqual([false, true, true, true, false, false])
  })
})
