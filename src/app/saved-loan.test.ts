// A browser that ran Samjha before the demo borrower was renamed still has the old demo loan saved
// (samjha.officer.v2). That untouched demo loan comes back with today's demo name; a loan the
// officer typed in for a real borrower comes back exactly as she saved it.
import { afterEach, describe, expect, it, vi } from "vitest"

const KEY = "samjha.officer.v2"

async function loadWith(saved: unknown) {
  const store = new Map<string, string>([[KEY, JSON.stringify(saved)]])
  vi.stubGlobal("window", globalThis)
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k) })
  vi.resetModules()
  const { flow } = await import("./flow")
  const { DEMO_LOAN } = await import("@/lib/kfs")
  return { loan: flow.get().loan, DEMO_LOAN }
}

afterEach(() => vi.unstubAllGlobals())

describe("a loan saved in this browser", () => {
  it("the old demo loan (Sunita Devi, the demo's place) comes back as today's demo borrower", async () => {
    const { DEMO_LOAN } = await import("@/lib/kfs")
    const { loan } = await loadWith({ loan: { ...DEMO_LOAN, borrower: { name: "Sunita Devi", place: DEMO_LOAN.borrower.place } } })
    expect(loan.borrower.name).toBe("Mohana Devi")
    expect(loan.amount).toBe(DEMO_LOAN.amount)
  })

  it("a real borrower the officer typed in keeps her name, even one called Sunita", async () => {
    const { DEMO_LOAN } = await import("@/lib/kfs")
    const { loan } = await loadWith({ loan: { ...DEMO_LOAN, borrower: { name: "Sunita Devi", place: "Gaya, Bihar" } } })
    expect(loan.borrower.name).toBe("Sunita Devi")
    const other = await loadWith({ loan: { ...DEMO_LOAN, borrower: { name: "Rekha Kumari", place: DEMO_LOAN.borrower.place } } })
    expect(other.loan.borrower.name).toBe("Rekha Kumari")
  })
})
