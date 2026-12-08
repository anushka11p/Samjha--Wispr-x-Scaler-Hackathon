"use client"

import * as React from "react"

/*
  Confused Crowd Footer: borrowers walk across the bottom of the page, staring at their
  phones, scratching their heads. Each "?" above a head turns into a "✓" as its owner walks
  past the middle: walk in confused, walk out understanding.

  The walking-crowd mechanic (depth-sorted walkers, re-entry at the edges, pointer parallax)
  is adapted from a hero-section crowd; the people themselves are drawn here as flat SVG in
  the site palette, so nothing is fetched from anywhere.
*/

export type CrowdLink = { label: string; href: string; external?: boolean }
export type CrowdColumn = { title: string; links: CrowdLink[] }

export type ConfusedCrowdFooterProps = {
  wordmark?: string
  name?: string
  tagline?: string
  columns?: CrowdColumn[]
  legal?: CrowdLink[]
  copyright?: string
  /** walkers on a wide screen (fewer on phones) */
  count?: number
  className?: string
}

// ---------------------------------------------------------------- people

type Look = {
  skin: string
  hair: string
  hairStyle: "short" | "bun" | "braid" | "grey"
  top: string
  bottom: string
  dress: "pants" | "kurta" | "saree"
  accent: string
  pose: "phone" | "scratch" | "ear"
  bag: boolean
}

const SKIN = ["#8a5a3c", "#a86f4c", "#bd875e", "#6f4630", "#9b6847"]
const HAIR = ["#2a1d17", "#3a2a22", "#1f1a17"]
const TOPS = ["#3f6b4f", "#839958", "#c98a80", "#2f6f7c", "#c9b98f", "#a8705f", "#5b7d8a", "#0a3323"]
const BOTTOMS = ["#2f3b36", "#4a4036", "#3c4a52", "#5a4b3f"]
const ACCENTS = ["#d3968c", "#a9b98a", "#5f8f98", "#d9c99c", "#b9806f"]
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]

function randomLook(): Look {
  const woman = Math.random() < 0.55
  const elder = Math.random() < 0.15
  const r = Math.random()
  return {
    skin: pick(SKIN),
    hair: elder ? "#8d857c" : pick(HAIR),
    hairStyle: elder ? "grey" : woman ? (Math.random() < 0.5 ? "bun" : "braid") : "short",
    top: pick(TOPS),
    bottom: pick(BOTTOMS),
    dress: woman ? (Math.random() < 0.6 ? "saree" : "kurta") : Math.random() < 0.4 ? "kurta" : "pants",
    accent: pick(ACCENTS),
    pose: r < 0.62 ? "phone" : r < 0.84 ? "scratch" : "ear",
    bag: Math.random() < 0.3,
  }
}

/** A person in profile, facing right, in one of two stride frames. viewBox 64 × 128, feet on y≈124. */
function peepSVG(l: Look, frame: 0 | 1) {
  const s = frame === 0 ? 7 : 1.5 // leg spread
  const shade = "rgba(0,0,0,.18)"
  const hem = l.dress === "kurta" ? 90 : 76
  const parts: string[] = []

  // far arm, behind the body
  if (l.pose === "scratch") parts.push(`<path d="M30 38 L28 58 L44 56" fill="none" stroke="${l.top}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M30 38 L28 58 L44 56" fill="none" stroke="${shade}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>`)
  else parts.push(`<path d="M30 38 L32 56 L46 50" fill="none" stroke="${l.top}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M30 38 L32 56 L46 50" fill="none" stroke="${shade}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>`)

  // legs and feet
  if (l.dress === "saree") {
    parts.push(`<path d="M21 66 L45 66 L${49 + s * 0.3} 123 L${17 - s * 0.3} 123 Z" fill="${l.accent}"/>`)
    parts.push(`<path d="M${36 + s * 0.6} 104 L${48 + s * 0.3} 123 L${30 + s * 0.4} 123 Z" fill="${shade}"/>`)
    parts.push(`<ellipse cx="${20 - s * 0.4}" cy="124" rx="5" ry="2.4" fill="#2a211c"/><ellipse cx="${46 + s * 0.4}" cy="124" rx="5" ry="2.4" fill="#2a211c"/>`)
  } else {
    parts.push(`<line x1="31" y1="${hem - 6}" x2="${31 - s}" y2="121" stroke="${l.bottom}" stroke-width="8" stroke-linecap="round"/>`)
    parts.push(`<line x1="35" y1="${hem - 6}" x2="${35 + s}" y2="121" stroke="${l.bottom}" stroke-width="8" stroke-linecap="round"/>`)
    parts.push(`<ellipse cx="${30 - s}" cy="124" rx="5.5" ry="2.6" fill="#2a211c"/><ellipse cx="${38 + s}" cy="124" rx="5.5" ry="2.6" fill="#2a211c"/>`)
  }

  // torso
  parts.push(`<path d="M23 35 Q33 29 44 35 L${l.dress === "saree" ? 45 : 47} ${l.dress === "saree" ? 68 : hem} Q33 ${(l.dress === "saree" ? 68 : hem) + 3} ${l.dress === "saree" ? 21 : 20} ${l.dress === "saree" ? 68 : hem} Z" fill="${l.top}"/>`)
  if (l.dress === "saree") parts.push(`<path d="M25 34 L35 33 L47 70 L38 72 Z" fill="${l.accent}"/>`)
  if (l.dress === "kurta") parts.push(`<line x1="40" y1="36" x2="40" y2="52" stroke="${shade}" stroke-width="1.4"/>`)
  if (l.bag) parts.push(`<path d="M27 36 L22 64" stroke="#5a4b3f" stroke-width="2"/><rect x="15" y="60" width="12" height="15" rx="3" fill="#7a6a55"/>`)

  // head (looks down at the phone unless it's at the ear)
  const tilt = l.pose === "phone" ? 14 : l.pose === "scratch" ? -6 : 0
  const hair: Record<Look["hairStyle"], string> = {
    short: `<path d="M24.6 23 A9.6 9.6 0 0 1 43.4 20 Q36 15.5 28 18.5 Q26.2 20.5 26 25 Z" fill="${l.hair}"/>`,
    bun: `<circle cx="23.5" cy="19.5" r="4.6" fill="${l.hair}"/><path d="M24.4 24 A9.8 9.8 0 0 1 43.6 20.5 Q35 15 27 19 Q25.8 21 25.6 26 Z" fill="${l.hair}"/>`,
    braid: `<path d="M25 24 Q22 36 24.5 48" stroke="${l.hair}" stroke-width="4.5" stroke-linecap="round" fill="none"/><path d="M24.4 24 A9.8 9.8 0 0 1 43.6 20.5 Q35 15 27 19 Q25.8 21 25.6 26 Z" fill="${l.hair}"/>`,
    grey: `<path d="M24.6 23 A9.6 9.6 0 0 1 43.4 20 Q36 15.5 28 18.5 Q26.2 20.5 26 25 Z" fill="${l.hair}"/><circle cx="39.5" cy="22.5" r="2.6" fill="none" stroke="#3a2f28" stroke-width="1"/>`,
  }
  parts.push(
    `<g transform="rotate(${tilt} 34 30)"><rect x="31" y="28" width="6" height="7" fill="${l.skin}"/><circle cx="34" cy="22" r="9.6" fill="${l.skin}"/>${hair[l.hairStyle]}<circle cx="39.6" cy="22.4" r="1.05" fill="#1d1410"/><path d="M37.5 17.8 L41.5 ${l.pose === "phone" ? 18.6 : 16.6}" stroke="#1d1410" stroke-width="1" stroke-linecap="round"/></g>`,
  )

  // near arm, phone
  if (l.pose === "phone") {
    parts.push(`<path d="M38 38 L41 55 L50 47" fill="none" stroke="${l.top}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>`)
    parts.push(`<rect x="47" y="36" width="8.5" height="13" rx="1.8" fill="#0f2a1f" transform="rotate(14 51 42)"/><rect x="48.4" y="37.6" width="5.7" height="9.6" rx="1" fill="#9fc9cf" transform="rotate(14 51 42)"/>`)
    parts.push(`<circle cx="50.5" cy="47.5" r="2.8" fill="${l.skin}"/>`)
  } else if (l.pose === "scratch") {
    parts.push(`<path d="M38 38 L48 30 L41 15" fill="none" stroke="${l.top}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="40.5" cy="14" r="3" fill="${l.skin}"/>`)
    parts.push(`<rect x="42" y="49" width="8.5" height="13" rx="1.8" fill="#0f2a1f" transform="rotate(-8 46 55)"/><rect x="43.4" y="50.6" width="5.7" height="9.6" rx="1" fill="#9fc9cf" transform="rotate(-8 46 55)"/>`)
  } else {
    parts.push(`<path d="M38 38 L46 44 L42 26" fill="none" stroke="${l.top}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>`)
    parts.push(`<rect x="39" y="15" width="6" height="12" rx="1.6" fill="#0f2a1f" transform="rotate(10 42 21)"/><circle cx="42" cy="26" r="2.8" fill="${l.skin}"/>`)
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 128">${parts.join("")}</svg>`
}

const toUrl = (svg: string) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)

// ---------------------------------------------------------------- crowd

type Walker = {
  wrap: HTMLDivElement
  body: HTMLDivElement
  flip: HTMLDivElement
  imgs: [HTMLImageElement, HTMLImageElement] // the two stride frames, toggled rather than re-decoded
  bubble: HTMLSpanElement | null
  x: number // percent of the band width
  dir: 1 | -1
  speed: number // percent per second
  depth: number // 0 far … 1 near
  h: number // px
  dist: number
  frame: 0 | 1
  understood: boolean
}

function CrowdBand({ count = 30 }: { count?: number }) {
  const ref = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    const band = ref.current
    if (!band) return
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const n = window.innerWidth < 640 ? Math.round(count * 0.5) : count
    const walkers: Walker[] = []
    let W = band.clientWidth

    const setBubble = (p: Walker, ok: boolean) => {
      if (!p.bubble || p.understood === ok) return
      p.understood = ok
      p.bubble.textContent = ok ? "✓" : "?"
      p.bubble.dataset.ok = ok ? "1" : "0"
    }

    const place = (p: Walker, anywhere: boolean) => {
      p.depth = Math.random()
      const scale = W < 640 ? 0.72 : 1
      p.h = (82 + p.depth * 118) * scale
      p.dir = Math.random() < 0.5 ? 1 : -1
      p.speed = (2.2 + p.depth * 2.6) * (0.75 + Math.random() * 0.5) // % of width per second
      p.x = anywhere ? -4 + Math.random() * 108 : p.dir > 0 ? -6 : 106
      const look = randomLook()
      p.imgs[0].src = toUrl(peepSVG(look, 0))
      p.imgs[1].src = toUrl(peepSVG(look, 1))
      showFrame(p, 0)
      const bottom = (1 - p.depth) * 96 + 4
      p.wrap.style.cssText = `position:absolute;left:0;bottom:${bottom.toFixed(1)}px;width:${(p.h / 2).toFixed(1)}px;height:${p.h.toFixed(1)}px;z-index:${Math.round(p.depth * 100)};will-change:transform;`
      p.flip.style.filter = `blur(${((1 - p.depth) * 1.1).toFixed(2)}px)`
      p.flip.style.opacity = (0.5 + p.depth * 0.5).toFixed(2)
      p.flip.style.transform = `scaleX(${p.dir})`
      if (p.bubble) {
        p.bubble.style.opacity = (0.55 + p.depth * 0.45).toFixed(2)
        p.bubble.style.left = p.dir > 0 ? "58%" : "42%"
        // walkers already past the middle when the page opens have already understood
        const past = anywhere && (p.dir > 0 ? p.x > 50 : p.x < 50)
        p.understood = !past
        setBubble(p, past)
      }
    }

    function showFrame(p: Walker, f: 0 | 1) {
      p.frame = f
      p.imgs[0].style.visibility = f === 0 ? "visible" : "hidden"
      p.imgs[1].style.visibility = f === 1 ? "visible" : "hidden"
    }

    for (let i = 0; i < n; i++) {
      const wrap = document.createElement("div")
      const body = document.createElement("div")
      body.style.cssText = "position:absolute;inset:0;will-change:transform"
      const flip = document.createElement("div")
      flip.style.cssText = "position:absolute;inset:0"
      const imgs = [0, 1].map(() => {
        const img = document.createElement("img")
        img.alt = ""
        img.draggable = false
        img.decoding = "async"
        img.style.cssText = "position:absolute;inset:0;display:block;width:100%;height:100%"
        flip.appendChild(img)
        return img
      }) as [HTMLImageElement, HTMLImageElement]
      body.appendChild(flip)
      wrap.appendChild(body)
      let bubble: HTMLSpanElement | null = null
      if (Math.random() < 0.55) {
        bubble = document.createElement("span")
        bubble.className = "ccf-bubble"
        bubble.textContent = "?"
        wrap.appendChild(bubble)
      }
      band.appendChild(wrap)
      const p: Walker = { wrap, body, flip, imgs, bubble, x: 0, dir: 1, speed: 1, depth: 0, h: 100, dist: 0, frame: 0, understood: false }
      place(p, true)
      walkers.push(p)
    }

    let mx = 0,
      tx = 0,
      raf = 0,
      last = performance.now(),
      onScreen = false
    const onMove = (e: PointerEvent) => {
      tx = e.clientX / window.innerWidth - 0.5
    }
    window.addEventListener("pointermove", onMove, { passive: true })

    const paint = (now: number) => {
      raf = 0
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      mx += (tx - mx) * 0.06
      for (const p of walkers) {
        if (!reduced) {
          const before = p.x
          p.x += p.dir * p.speed * dt
          if ((before - 50) * (p.x - 50) <= 0 && before !== p.x) setBubble(p, true) // crossed the middle
          if (p.x > 107 || p.x < -7) place(p, false)
          p.dist += p.speed * dt
          const stride = 1.6 + p.depth * 1.2 // % travelled per step
          const f = (Math.floor(p.dist / stride) % 2) as 0 | 1
          if (f !== p.frame) showFrame(p, f)
        }
        const bob = reduced ? 0 : Math.abs(Math.sin((p.dist / (1.6 + p.depth * 1.2)) * Math.PI)) * -2
        p.body.style.transform = `translate3d(0,${bob.toFixed(2)}px,0)`
        p.wrap.style.transform = `translate3d(${((p.x / 100) * W - p.h / 4 - mx * p.depth * 30).toFixed(1)}px,0,0)`
      }
      if (!reduced && onScreen) raf = requestAnimationFrame(paint)
    }

    const io = new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting
      if (onScreen && !raf) {
        last = performance.now()
        raf = requestAnimationFrame(paint)
      }
    })
    io.observe(band)
    const ro = new ResizeObserver(() => {
      W = band.clientWidth
      if (reduced) raf = requestAnimationFrame(paint)
    })
    ro.observe(band)
    if (reduced) raf = requestAnimationFrame(paint)

    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
      ro.disconnect()
      window.removeEventListener("pointermove", onMove)
      band.innerHTML = ""
    }
  }, [count])

  return <div ref={ref} className="ccf-band" aria-hidden="true" />
}

// ---------------------------------------------------------------- footer

const CSS = `
.ccf-root{position:relative;overflow:hidden;background:var(--color-paper,#f7f4d5);color:var(--color-forest,#0a3323)}
.ccf-band{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.ccf-bubble{position:absolute;top:-6%;transform:translateX(-50%);display:grid;place-items:center;width:clamp(16px,28%,26px);aspect-ratio:1;border-radius:999px;
  font:600 clamp(10px,16%,15px)/1 var(--font-display,ui-rounded,sans-serif);color:#0a3323;background:#d39b2c;
  box-shadow:inset 1.5px 2px 3px rgba(255,255,255,.35),inset -2px -2px 4px rgba(0,0,0,.18),2px 4px 8px -3px rgba(10,51,35,.35);transition:background .35s ease,transform .35s cubic-bezier(.3,1.6,.5,1)}
.ccf-bubble[data-ok="1"]{background:#839958;color:#0a3323;transform:translateX(-50%) scale(1.12)}
.ccf-word{position:absolute;left:50%;bottom:-.17em;transform:translateX(-50%);font-family:var(--font-display,ui-rounded,sans-serif);font-weight:600;letter-spacing:-.05em;line-height:1;white-space:nowrap;color:rgba(10,51,35,.07);user-select:none;pointer-events:none}
@media (prefers-reduced-motion:reduce){.ccf-bubble{transition:none}}
`

export default function ConfusedCrowdFooter({
  wordmark = "samjha",
  name = "samjha",
  tagline = "Millions walk out of a branch not knowing what they just signed. Samjha makes sure they walk out understanding it.",
  columns = [],
  legal = [],
  copyright = "",
  count = 30,
  className,
}: ConfusedCrowdFooterProps) {
  return (
    <footer className={"ccf-root" + (className ? " " + className : "")}>
      <style>{CSS}</style>
      <div className="mx-auto max-w-6xl px-5 pt-20">
        <div className="grid gap-10 md:grid-cols-[1.2fr_2fr]">
          <div>
            <p className="display text-[24px] font-semibold tracking-tight">{name}</p>
            <p className="mt-2 max-w-[30ch] text-[15px] leading-relaxed text-forest/65">{tagline}</p>
          </div>
          <nav className="grid grid-cols-2 gap-6 sm:grid-cols-3" aria-label="Footer">
            {columns.map((col) => (
              <div key={col.title}>
                <p className="text-[14px] font-semibold text-forest">{col.title}</p>
                <ul className="mt-3 space-y-2.5">
                  {col.links.map((l) => (
                    <li key={l.label}>
                      <a className="text-[15px] text-forest/85 hover:text-forest" href={l.href} {...(l.external ? { target: "_blank", rel: "noreferrer" } : {})}>
                        {l.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className="mt-12 flex flex-wrap items-baseline justify-between gap-3 border-t border-line pt-5 text-[13px] text-forest/55">
          <span>{copyright}</span>
          <span className="flex flex-wrap gap-5">
            {legal.map((l) => (
              <a key={l.label} href={l.href} className="hover:text-forest" {...(l.external ? { target: "_blank", rel: "noreferrer" } : {})}>
                {l.label}
              </a>
            ))}
          </span>
        </div>
      </div>
      <div className="relative mt-6 h-[300px] sm:h-[340px]">
        <div className="ccf-word text-[34vw] sm:text-[26vw]">{wordmark}</div>
        <div className="absolute inset-x-0 bottom-0 h-[110px] bg-gradient-to-t from-forest/[0.06] to-transparent" aria-hidden="true" />
        <CrowdBand count={count} />
      </div>
      <p className="sr-only">People walk across the footer looking at their phones, confused; as each one passes the middle, their question mark turns into a tick.</p>
    </footer>
  )
}
