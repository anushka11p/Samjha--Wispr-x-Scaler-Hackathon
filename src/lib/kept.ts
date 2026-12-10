/*
  Her phone's side of what to explain again (needs.ts, server/learning.mjs), kept only with her yes.
  The server gives her phone an id and a key; the key is kept in her own phone's storage and
  nowhere on the lender's side, and only it reads, changes or deletes her record. A shared screen
  (the officer's kiosk) writes nothing to the device: it shows a link she opens on her own phone
  (her page, /#/mine/ID.KEY), which keeps the key there. No server reads as offline, never as an
  answer: nothing is lost, and nothing is made up.
*/
import { API } from "@/voice/cloud"
import { cleanNeeds, type Needs } from "./needs"
import type { Lang } from "./numbers"

export type KeptKey = { id: string; key: string }
export type Kept = { lang: Lang; needs: Needs; at: number; updated: number }
export type ReadKept = { kind: "ok"; kept: Kept } | { kind: "gone" } | { kind: "offline" }

const ON_PHONE = "samjha.needs"
const ID = /^[0-9a-f]{24}$/
const KEY = /^[0-9a-f]{32}$/
const isKey = (k: unknown): k is KeptKey => !!k && typeof k === "object" && ID.test((k as KeptKey).id) && KEY.test((k as KeptKey).key)

async function send<T>(method: string, path: string, body?: unknown, key?: string): Promise<{ status: number; data: T | null }> {
  try {
    const headers: Record<string, string> = { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(key ? { "x-me-key": key } : {}) }
    const r = await fetch(`${API}/me${path}`, { method, cache: "no-store", headers, body: body === undefined ? undefined : JSON.stringify(body) })
    return { status: r.status, data: r.ok ? ((await r.json()) as T) : null }
  } catch {
    return { status: 0, data: null }
  }
}

const asKept = (v: Kept | null): Kept | null => (v && cleanNeeds(v.needs) ? v : null)

/** Her yes: keep her words; her phone's id and key, or null if the server can't be reached. */
export async function keepNeeds(lang: Lang, needs: Needs): Promise<KeptKey | null> {
  const r = await send<KeptKey>("POST", "", { lang, needs })
  return isKey(r.data) ? r.data : null
}

/** Her record with her key: hers; gone (deleted, or not this key); or no server. */
export async function readKept(k: KeptKey): Promise<ReadKept> {
  const r = await send<Kept>("GET", `/${k.id}`, undefined, k.key)
  const kept = asKept(r.data)
  return kept ? { kind: "ok", kept } : r.status === 404 ? { kind: "gone" } : { kind: "offline" }
}

/** Her change to one fact's word, sent as all five; with a language, a new check's words in it. */
export async function changeKept(k: KeptKey, needs: Needs, lang?: Lang): Promise<Kept | null> {
  return asKept((await send<Kept>("PUT", `/${k.id}`, lang ? { needs, lang } : { needs }, k.key)).data)
}

/** Deletes her record, and clears her phone's key once the server has: true when it is gone. */
export async function forgetKept(k: KeptKey): Promise<boolean> {
  const r = await send<{ ok: boolean }>("DELETE", `/${k.id}`, undefined, k.key)
  const gone = r.status === 200 || r.status === 404
  if (gone && keyOnPhone()?.id === k.id) dropFromPhone()
  return gone
}

/** The key this phone keeps, if it holds one. */
export function keyOnPhone(): KeptKey | null {
  try {
    const k = JSON.parse(localStorage.getItem(ON_PHONE) ?? "null")
    return isKey(k) ? { id: k.id, key: k.key } : null
  } catch {
    return null
  }
}
export const saveOnPhone = (k: KeptKey) => localStorage.setItem(ON_PHONE, JSON.stringify({ id: k.id, key: k.key }))
export const dropFromPhone = () => localStorage.removeItem(ON_PHONE)

/** The link a shared screen shows her: her page on her own phone, with the id and key. */
export const linkFor = (k: KeptKey) => `${window.location.origin}${window.location.pathname}#/mine/${k.id}.${k.key}`
export function fromLink(token: string): KeptKey | null {
  const [id, key] = token.split(".")
  const k = { id, key }
  return isKey(k) ? k : null
}
