/*
  Her page (/#/mine): what Samjha remembers for her, on her own phone. Opened from the link or
  code a shared screen showed her (/#/mine/ID.KEY), it keeps the key in this phone and takes it
  out of the address at once. Then she can hear it, change a word, or delete it all; deleting
  clears this phone too. Nothing here is the lender's: it is read with her key alone.
*/
import * as React from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { useFlow } from "@/app/flow"
import { Logo } from "@/components/app/parts"
import { NeedsPanel } from "@/components/app/KeepCard"
import { changeKept, dropFromPhone, forgetKept, fromLink, keyOnPhone, readKept, saveOnPhone, type Kept, type KeptKey } from "@/lib/kept"
import { nextNeed } from "@/lib/needs"
import { hasNeeds, NEEDS_LINES } from "@/lib/needs-lines"
import type { FactId } from "@/lib/kfs"

type PageState = "loading" | "ok" | "none" | "offline" | "forgotten"

export default function MinePage() {
  const { token } = useParams()
  const nav = useNavigate()
  const app = useFlow()
  const [st, setSt] = React.useState<PageState>("loading")
  const [k, setK] = React.useState<KeptKey | null>(null)
  const [kept, setKept] = React.useState<Kept | null>(null)
  const [note, setNote] = React.useState<string | null>(null)

  const load = React.useCallback(async () => {
    const key = keyOnPhone()
    setK(key)
    if (!key) return setSt("none")
    setSt("loading")
    const r = await readKept(key)
    if (r.kind === "ok") {
      setKept(r.kept)
      setSt("ok")
    } else if (r.kind === "gone") {
      dropFromPhone()
      setSt("none")
    } else setSt("offline")
  }, [])

  React.useEffect(() => {
    if (token) {
      // the key goes into this phone, and out of the address and its history
      const t = fromLink(token)
      if (t) saveOnPhone(t)
      nav("/mine", { replace: true })
      return
    }
    void load()
  }, [token, nav, load])

  const lang = kept?.lang ?? (hasNeeds(app.lang) ? app.lang : "en")
  const L = NEEDS_LINES[lang]!

  const tap = async (f: FactId) => {
    if (!k || !kept) return
    const before = kept
    const next = { ...kept, needs: { ...kept.needs, [f]: nextNeed(kept.needs[f]) } }
    setKept(next)
    const ok = await changeKept(k, next.needs)
    if (!ok) {
      setKept(before)
      setNote(L.offline)
    } else setNote(null)
  }
  const forget = async () => {
    if (!k) return
    if (await forgetKept(k)) {
      setKept(null)
      setK(null)
      setSt("forgotten")
    } else setNote(L.offline)
  }

  return (
    <div className="min-h-svh bg-paper text-forest">
      <header className="mx-auto flex max-w-[480px] items-center justify-between px-5 pt-5">
        <Link to="/">
          <Logo />
        </Link>
      </header>
      <main className="mx-auto mt-6 max-w-[480px] px-5 pb-10">
        <div className="card rounded-3xl p-5">
          {st === "ok" && kept ? (
            <NeedsPanel lang={lang} needs={kept.needs} onTap={(f) => void tap(f)} onForget={() => void forget()} note={note} />
          ) : st === "offline" ? (
            <div className="text-center">
              <p className="text-[15px]">{L.offline}</p>
              <button type="button" onClick={() => void load()} className="clay clay-press mt-3 rounded-full px-4 py-2 text-[14px] font-semibold">
                ↻
              </button>
            </div>
          ) : st === "forgotten" ? (
            <p className="text-center text-[15px]">{L.forgot}</p>
          ) : st === "none" ? (
            <p className="text-center text-[15px]">{L.nothing}</p>
          ) : (
            <p className="text-center text-[15px] text-forest/60">…</p>
          )}
        </div>
      </main>
    </div>
  )
}
