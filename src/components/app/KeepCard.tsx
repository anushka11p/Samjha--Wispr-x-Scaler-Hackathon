/*
  After the seal: "Shall I remember what to explain again?" (needs.ts). Only her yes keeps it, in
  the store apart from the lender's (server/learning.mjs). On her own phone the key stays in the
  phone; on the officer's kiosk nothing is written to the device, and she opens a link (or scans
  the code) on her own phone to keep it there. Then her panel: the five facts with a word each,
  "hear it", a tap to change one, and "delete it all". A question she asks Sakhi after keeping it
  marks that fact to explain again too.
*/
import * as React from "react"
import { motion } from "motion/react"
import QRCode from "qrcode"
import { Bookmark, Smartphone, Trash2, Volume2 } from "lucide-react"
import type { FlowState } from "@/app/flow"
import { FACTS, type FactId } from "@/lib/kfs"
import { changeKept, forgetKept, keepNeeds, keyOnPhone, linkFor, saveOnPhone, type KeptKey } from "@/lib/kept"
import { INTENT_FACT, needsOf, nextNeed, type Need, type Needs } from "@/lib/needs"
import { factTitles, hearLine, NEEDS_LINES } from "@/lib/needs-lines"
import type { Lang } from "@/lib/numbers"
import { cn } from "@/lib/utils"
import { say } from "@/voice/speech"
import { useKiosk } from "./parts"

const TONE: Record<Need, string> = { shown: "bg-moss/45 text-forest", again: "bg-haldi/45 text-[#6b4a0e]", notYet: "bg-forest/[0.07] text-forest/70" }

/** Her five facts with a word each; a tap changes one; hear it; delete it all. */
export function NeedsPanel({ lang, needs, onTap, onForget, note }: { lang: Lang; needs: Needs; onTap: (f: FactId) => void; onForget: () => void; note?: string | null }) {
  const L = NEEDS_LINES[lang]!
  const titles = factTitles(lang)
  return (
    <div>
      <div className="flex items-center gap-2 text-[17px] font-semibold">
        <Bookmark className="size-5 text-teal" /> {L.title}
      </div>
      <div className="mt-2 space-y-1.5">
        {FACTS.map((f) => (
          <button key={f} type="button" onClick={() => onTap(f)} className="flex w-full items-center justify-between gap-2 rounded-2xl bg-cream px-3 py-2 text-left ring-1 ring-line">
            <span className="min-w-0 text-[14px] font-medium leading-tight">{titles[f]}</span>
            <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[12.5px] font-semibold", TONE[needs[f]])}>{L.word[needs[f]]}</span>
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-center text-[12.5px] text-forest/65">{note ?? L.tap}</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" onClick={() => void say(hearLine(lang, needs), lang)} className="clay clay-press flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-[14px] font-semibold">
          <Volume2 className="size-4" /> {L.hear}
        </button>
        <button type="button" onClick={onForget} className="clay clay-press flex items-center justify-center gap-1.5 rounded-2xl py-2.5 text-[14px] font-semibold">
          <Trash2 className="size-4" /> {L.forget}
        </button>
      </div>
    </div>
  )
}

type CardState = "ask" | "saving" | "kept" | "declined" | "offline" | "forgotten"

export function KeepCard({ s }: { s: FlowState }) {
  const kiosk = useKiosk()
  const L = NEEDS_LINES[s.lang]
  const [st, setSt] = React.useState<CardState>("ask")
  const [k, setK] = React.useState<KeptKey | null>(null)
  const [mine, setMine] = React.useState<Needs | null>(null)
  const [note, setNote] = React.useState<string | null>(null)
  const [qr, setQr] = React.useState("")
  const seen = React.useRef(s.asked.length)

  // a question she asks Sakhi once it is kept: that fact is explained again too
  React.useEffect(() => {
    const asked = s.asked.slice(seen.current)
    seen.current = s.asked.length
    if (!k || !mine || !asked.length) return
    const next = { ...mine }
    for (const i of asked) {
      const f = INTENT_FACT[i]
      if (f) next[f] = "again"
    }
    setMine(next)
    void changeKept(k, next)
  }, [s.asked]) // only her new questions: the rest is read when it runs

  React.useEffect(() => {
    if (!kiosk || !k) return setQr("")
    void QRCode.toDataURL(linkFor(k), { margin: 1, width: 280, errorCorrectionLevel: "M", color: { dark: "#0a3323", light: "#ffffff" } }).then(setQr)
  }, [kiosk, k])

  if (!L) return null

  const keep = async () => {
    setSt("saving")
    setNote(null)
    const needs = needsOf(s.facts, s.asked)
    seen.current = s.asked.length
    // her phone already keeps one: brought up to date with this check, never doubled
    const old = kiosk ? null : keyOnPhone()
    if (old && (await changeKept(old, needs, s.lang))) {
      setK(old)
      setMine(needs)
      return setSt("kept")
    }
    const made = await keepNeeds(s.lang, needs)
    if (!made) return setSt("offline")
    if (!kiosk) saveOnPhone(made)
    setK(made)
    setMine(needs)
    setSt("kept")
  }

  const tap = async (f: FactId) => {
    if (!k || !mine) return
    const before = mine
    const next = { ...mine, [f]: nextNeed(mine[f]) }
    setMine(next)
    const ok = await changeKept(k, next)
    if (!ok) {
      setMine(before)
      setNote(L.offline)
    } else setNote(null)
  }

  const forget = async () => {
    if (!k) return
    if (await forgetKept(k)) {
      setK(null)
      setMine(null)
      setSt("forgotten")
    } else setNote(L.offline)
  }

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.4 }} className="card mt-4 rounded-3xl p-4">
      {st === "kept" && mine ? (
        <>
          <NeedsPanel lang={s.lang} needs={mine} onTap={(f) => void tap(f)} onForget={() => void forget()} note={note} />
          {kiosk && k ? (
            // a shared screen keeps nothing: her own phone opens this and keeps it there
            <div className="mt-3 flex items-center gap-3 rounded-2xl bg-forest/[0.05] p-3">
              <div className="shrink-0 rounded-xl bg-white p-1.5 ring-1 ring-line">{qr ? <img src={qr} alt="Code to open on her own phone" className="size-[84px]" /> : <div className="size-[84px]" />}</div>
              <div className="min-w-0 text-[13.5px] leading-snug">
                <div className="flex items-center gap-1.5 font-semibold">
                  <Smartphone className="size-4" /> {L.phone}
                </div>
                <a href={linkFor(k)} target="_blank" rel="noreferrer" className="mt-1 inline-block text-teal underline decoration-teal/30 underline-offset-2">
                  /mine
                </a>
              </div>
            </div>
          ) : null}
        </>
      ) : st === "declined" ? (
        <p className="text-center text-[14px] text-forest/75">{L.declined}</p>
      ) : st === "forgotten" ? (
        <p className="text-center text-[14px] text-forest/75">{L.forgot}</p>
      ) : (
        <>
          <div className="flex items-start gap-2 text-[17px] font-semibold leading-snug">
            <Bookmark className="mt-0.5 size-5 shrink-0 text-teal" /> {L.ask}
          </div>
          <p className="mt-1.5 text-[14px] leading-snug text-forest/75">{L.why}</p>
          {st === "offline" ? <p className="mt-1.5 text-[13.5px] font-medium text-[#a2432f]">{L.offline}</p> : null}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" disabled={st === "saving"} onClick={() => void keep()} className="clay-tone clay-press flex h-12 items-center justify-center rounded-2xl bg-moss text-[15px] font-semibold text-forest disabled:opacity-60" style={{ "--clay": "#839958" } as React.CSSProperties}>
              {L.yes}
            </button>
            <button type="button" disabled={st === "saving"} onClick={() => setSt("declined")} className="clay clay-press flex h-12 items-center justify-center rounded-2xl text-[15px] font-semibold disabled:opacity-60">
              {L.no}
            </button>
          </div>
        </>
      )}
    </motion.div>
  )
}
