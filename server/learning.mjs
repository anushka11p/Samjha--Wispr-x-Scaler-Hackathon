/*
  What she'd like explained again (src/lib/needs.ts), kept only with her yes, apart from the
  lender's records: its own file (learning.json), its own routes (/api/me), and nothing that lists
  records. A record holds her language and one word for each of the five facts: no name, no loan,
  no phone number. Its key is made here and given only to her phone; the store keeps a hash of it,
  and only that key reads, changes or deletes the record. Anything else looks like no record.

  In this demo it runs in the same server as the lender's records. In production it is run by
  someone other than the lender (README), so that no lender can read it, even by mistake.
*/
import crypto from "node:crypto"

export const FACT_IDS = ["inHand", "monthly", "total", "lateFee", "earlyPayoff"]
export const NEED_WORDS = ["shown", "again", "notYet"]
export const LEARN_LANGS = ["hi", "en", "mr", "ta", "kn", "bn", "te", "gu", "pa", "ml", "or"]

/** Exactly the five facts, each with one of the three words, or nothing at all. */
export function cleanNeeds(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null
  const keys = Object.keys(v)
  if (keys.length !== FACT_IDS.length || !FACT_IDS.every((f) => keys.includes(f))) return null
  if (!FACT_IDS.every((f) => NEED_WORDS.includes(v[f]))) return null
  return Object.fromEntries(FACT_IDS.map((f) => [f, v[f]]))
}

const cleanLang = (v) => (typeof v === "string" && LEARN_LANGS.includes(v) ? v : null)
const hashOf = (key) => crypto.createHash("sha256").update(key).digest("hex")

/** A new record from her yes: her language and her five words, nothing else that was sent. */
export function newRecord(body, now = Date.now()) {
  const needs = cleanNeeds(body?.needs)
  const lang = cleanLang(body?.lang)
  if (!needs || !lang) return null
  const key = crypto.randomBytes(16).toString("hex")
  return { key, record: { id: crypto.randomBytes(12).toString("hex"), keyHash: hashOf(key), lang, needs, at: now, updated: now } }
}

/** Her key opens her record; any other key, or none, opens nothing. */
export function opens(record, key) {
  if (!record || typeof key !== "string" || !/^[0-9a-f]{32}$/.test(key)) return false
  const a = Buffer.from(record.keyHash, "hex")
  const b = Buffer.from(hashOf(key), "hex")
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

/** What her phone sees. */
export const view = (r) => ({ lang: r.lang, needs: r.needs, at: r.at, updated: r.updated })

/** Her change: all five words again (with the one she tapped changed), and her language if sent. */
export function changed(r, body, now = Date.now()) {
  const needs = cleanNeeds(body?.needs)
  const lang = body?.lang === undefined ? r.lang : cleanLang(body.lang)
  return needs && lang ? { ...r, needs, lang, updated: now } : null
}
