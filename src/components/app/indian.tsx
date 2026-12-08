/*
  Small Indian things, drawn in the palette:
  - Stamp: the rubber-stamp मुहर every Indian office paper ends with, in stamp-pad ink,
    a little uneven, with the date in the middle. It says "understood", nothing more.
  - ButiStrip: a block-print border of small flowers (buti) and dots.
  - KolamField: a faint pulli-kolam lattice, dots with loops woven between them.
*/
import * as React from "react"
import { cn } from "@/lib/utils"

export function Stamp({ size = 104, date = new Date(), ink = "#105666", className }: { size?: number; date?: Date; ink?: string; className?: string }) {
  const id = React.useId().replace(/:/g, "")
  const day = date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }).toUpperCase()
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className={className} role="img" aria-label={`समझा, understood, ${day}`}>
      <defs>
        <path id={`ring-${id}`} d="M60,60 m-45,0 a45,45 0 1,1 90,0 a45,45 0 1,1 -90,0" />
        {/* stamp-pad ink: slightly uneven edges and a few dry specks */}
        <filter id={`ink-${id}`} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.8" result="rough" />
          <feTurbulence type="fractalNoise" baseFrequency="2.2" numOctaves="1" seed="3" result="speck" />
          <feColorMatrix in="speck" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.7 1.62" result="holes" />
          <feComposite in="rough" in2="holes" operator="in" />
        </filter>
      </defs>
      <g filter={`url(#ink-${id})`} fill={ink} stroke={ink} opacity="0.96">
        <circle cx="60" cy="60" r="56" fill="none" strokeWidth="3.2" />
        <circle cx="60" cy="60" r="52.5" fill="none" strokeWidth="0.9" />
        <circle cx="60" cy="60" r="33" fill="none" strokeWidth="1.4" />
        <text fontSize="9.6" fontWeight="600" letterSpacing="0.6" stroke="none" style={{ fontFamily: "'Baloo 2 Variable', 'Mukta', sans-serif" }}>
          <textPath href={`#ring-${id}`} startOffset="2%">
            समझा ✦ SAMJHA ✦ समझ लिया ✦ UNDERSTOOD ✦
          </textPath>
        </text>
        <text x="60" y="62" textAnchor="middle" fontSize="21" fontWeight="700" stroke="none" style={{ fontFamily: "'Baloo 2 Variable', 'Mukta', sans-serif" }}>
          समझा
        </text>
        <text x="60" y="76" textAnchor="middle" fontSize="7.4" fontWeight="600" letterSpacing="0.9" stroke="none" style={{ fontFamily: "'IBM Plex Mono', monospace" }}>
          {day}
        </text>
        <path d="M51 41.5l5 4.5 9-9" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  )
}

/** A block-print border: buti flowers and dots, repeated. */
export function ButiStrip({ className, flower = "#839958", dot = "#d3968c" }: { className?: string; flower?: string; dot?: string }) {
  const id = React.useId().replace(/:/g, "")
  return (
    <svg className={cn("block h-[18px] w-full", className)} aria-hidden="true">
      <defs>
        <pattern id={`buti-${id}`} width="44" height="18" patternUnits="userSpaceOnUse">
          <g fill={flower}>
            <circle cx="11" cy="5.6" r="2.4" />
            <circle cx="11" cy="12.4" r="2.4" />
            <circle cx="7.6" cy="9" r="2.4" />
            <circle cx="14.4" cy="9" r="2.4" />
          </g>
          <circle cx="11" cy="9" r="1.3" fill="#f7f4d5" />
          <circle cx="27" cy="9" r="1.7" fill={dot} />
          <path d="M33 9l3-3 3 3-3 3z" fill={dot} opacity="0.7" />
        </pattern>
      </defs>
      <rect width="100%" height="18" fill={`url(#buti-${id})`} opacity="0.85" />
    </svg>
  )
}

/** A faint kolam lattice to sit behind a section. */
export function KolamField({ className, ink = "#0a3323" }: { className?: string; ink?: string }) {
  const id = React.useId().replace(/:/g, "")
  return (
    <svg className={cn("pointer-events-none absolute inset-0 size-full", className)} aria-hidden="true">
      <defs>
        <pattern id={`kolam-${id}`} width="44" height="44" patternUnits="userSpaceOnUse">
          <path d="M22 3 Q33 11 41 22 Q33 33 22 41 Q11 33 3 22 Q11 11 22 3 Z" fill="none" stroke={ink} strokeWidth="1.1" opacity="0.11" />
          <circle cx="22" cy="22" r="1.8" fill={ink} opacity="0.16" />
          <circle cx="0" cy="0" r="1.8" fill={ink} opacity="0.16" />
          <circle cx="44" cy="0" r="1.8" fill={ink} opacity="0.16" />
          <circle cx="0" cy="44" r="1.8" fill={ink} opacity="0.16" />
          <circle cx="44" cy="44" r="1.8" fill={ink} opacity="0.16" />
        </pattern>
        <radialGradient id={`fade-${id}`} cx="30%" cy="40%" r="70%">
          <stop offset="0" stopColor="#fff" stopOpacity="1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <mask id={`mask-${id}`}>
          <rect width="100%" height="100%" fill={`url(#fade-${id})`} />
        </mask>
      </defs>
      <rect width="100%" height="100%" fill={`url(#kolam-${id})`} mask={`url(#mask-${id})`} />
    </svg>
  )
}

/** A small hand-drawn buti flower, the block-print motif used as a section mark. */
export function Buti({ className, color = "var(--color-haldi)" }: { className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn("size-5 shrink-0", className)}>
      <g fill={color}>
        <ellipse cx="12" cy="6.2" rx="3.1" ry="4.6" />
        <ellipse cx="12" cy="17.8" rx="3.1" ry="4.6" />
        <ellipse cx="6.2" cy="12" rx="4.6" ry="3.1" />
        <ellipse cx="17.8" cy="12" rx="4.6" ry="3.1" />
      </g>
      <circle cx="12" cy="12" r="3" fill="var(--color-cream)" />
      <circle cx="12" cy="12" r="1.5" fill="var(--color-rose-ink)" />
    </svg>
  )
}

/** A section's Hindi name beside a buti: the page's Indian voice, not an English kicker. */
export function Eyebrow({ hi, className, tone = "dark" }: { hi: string; className?: string; tone?: "dark" | "light" }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Buti />
      <span lang="hi" className={cn("text-[17px] font-semibold leading-none", tone === "dark" ? "text-rose-ink" : "text-cream/80")}>
        {hi}
      </span>
    </div>
  )
}
