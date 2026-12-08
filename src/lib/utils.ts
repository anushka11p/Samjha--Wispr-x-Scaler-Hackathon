import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** ₹29,400 — Indian digit grouping, Latin numerals (what people see on notes and phones). */
export function rupees(n: number) {
  return "₹" + Math.round(n).toLocaleString("en-IN")
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** Small seeded PRNG so a session's random questions can be replayed in tests. */
export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffle<T>(arr: T[], rnd: () => number = Math.random): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Show only the last four characters of a loan number on screen: enough to recognise it, not to copy it. */
export const maskId = (id: string) => (id.length > 4 ? "•••" + id.slice(-4) : id)
