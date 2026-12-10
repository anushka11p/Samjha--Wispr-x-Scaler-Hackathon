/* The call runs over any line: here, a scripted one. */
import { describe, expect, it } from "vitest"
import { runReminder, type CallLine } from "./adapter"
import { CALL_LINES, type CallCtx, type CallEffect, type CallEvent } from "./reminder"
import { DEMO_LOAN } from "@/lib/kfs"

class ScriptedLine implements CallLine {
  said: string[] = []
  hungUp = 0
  constructor(private script: CallEvent[]) {}
  async say(text: string) {
    this.said.push(text)
  }
  async listen() {
    return this.script.shift() ?? { type: "hangup" as const }
  }
  hangup() {
    this.hungUp++
  }
}

const ctx: CallCtx = { loan: { ...DEMO_LOAN, graceDays: 5 }, lang: "hi", daysToDue: 2, weak: ["lateFee"], callId: "call-7" }

describe("a reminder call over a line", () => {
  it("says each line in order, listens, and hangs up once", async () => {
    // 1: she can talk alone; then the amount; then 1: the money is ready
    const line = new ScriptedLine([{ type: "keys", digits: "1" }, { type: "heard", alts: ["अट्ठाईस सौ साठ"] }, { type: "keys", digits: "1" }])
    const end = await runReminder(line, ctx)
    expect(end.outcome).toBe("right")
    expect(end.step).toBe("done")
    expect(line.said.slice(0, 3)).toEqual([CALL_LINES.hi.greet, CALL_LINES.hi.private, CALL_LINES.hi.from(DEMO_LOAN.lender)])
    expect(line.said).toContain(CALL_LINES.hi.late("₹250", 5))
    expect(line.said[line.said.length - 1]).toBe(CALL_LINES.hi.bye)
    expect(line.hungUp).toBe(1)
  })

  it("the support request reaches the caller only after her yes", async () => {
    const seen: CallEffect[] = []
    await runReminder(new ScriptedLine([{ type: "keys", digits: "1" }, { type: "heard", alts: ["पैसा नहीं है"] }, { type: "heard", alts: ["हाँ"] }]), ctx, { onEffect: (e) => seen.push(e) })
    expect(seen.filter((e) => e.kind === "support")).toEqual([{ kind: "support", request: { loanId: DEMO_LOAN.id, lang: "hi", reason: "noMoney", sessionId: "call-7" } }])
  })

  it("she hangs up halfway: it stops, nothing is sent", async () => {
    const seen: CallEffect[] = []
    const line = new ScriptedLine([{ type: "hangup" }])
    const end = await runReminder(line, ctx, { onEffect: (e) => seen.push(e) })
    expect(end.step).toBe("done")
    expect(seen.some((e) => e.kind === "support")).toBe(false)
    expect(line.hungUp).toBe(1)
  })
})
