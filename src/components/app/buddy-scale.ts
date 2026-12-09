/**
 * On a small phone, or one whose text is made larger in Settings (Android passes that on to the app as
 * text zoom), the words on a screen need more room. Sakhi's face then gives up some of its height.
 */
export function buddyScale(height: number, textScale = 1): number {
  const room = height / Math.max(1, textScale)
  return Math.min(1, Math.max(0.6, (room - 420) / 380))
}

/** How much larger the phone draws text than normal: 1 when it doesn't. */
export function textScale(): number {
  if (typeof document === "undefined" || !document.body) return 1
  // Android scales the font size itself (100px text comes out as 130px at 1.3x), not em-based heights
  const probe = document.createElement("div")
  probe.style.cssText = "position:absolute;visibility:hidden;pointer-events:none;font-size:100px"
  document.body.appendChild(probe)
  const px = parseFloat(getComputedStyle(probe).fontSize)
  probe.remove()
  return px > 0 ? px / 100 : 1
}
