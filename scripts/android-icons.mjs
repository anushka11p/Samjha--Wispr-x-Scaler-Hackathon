// Samjha's icon and splash for the Android app, drawn from the same orb as public/icon.svg.
// Run after `npx cap add android`: node scripts/android-icons.mjs
import fs from "node:fs"
import path from "node:path"
import sharp from "sharp"

const RES = path.resolve("android/app/src/main/res")
const PAPER = "#f7f4d5"
// the orb with its two eyes, on a 512 canvas, scaled by s around the centre
const orb = (s, bg) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
${bg ? `<rect width="512" height="512" fill="${bg}"/>` : ""}
<g transform="translate(256 256) scale(${s}) translate(-256 -262)">
<circle cx="256" cy="262" r="150" fill="#d3968c"/>
<rect x="204" y="216" width="28" height="62" rx="14" fill="#fbf9e8"/>
<rect x="280" y="216" width="28" height="62" rx="14" fill="#fbf9e8"/></g></svg>`
const png = (svg, size, file) => sharp(Buffer.from(svg)).resize(size, size).png().toFile(file)

const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }
for (const [d, k] of Object.entries(dens)) {
  const dir = path.join(RES, `mipmap-${d}`)
  // legacy icons (48dp): the rounded square from public/icon.svg, and a round one
  await sharp(path.resolve("public/icon.svg")).resize(48 * k, 48 * k).png().toFile(path.join(dir, "ic_launcher.png"))
  const r = 48 * k
  const round = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><clipPath id="c"><circle cx="256" cy="256" r="256"/></clipPath><g clip-path="url(#c)">${orb(1.25, PAPER).replace(/<\/?svg[^>]*>/g, "")}</g></svg>`
  await png(round, r, path.join(dir, "ic_launcher_round.png"))
  // adaptive foreground (108dp, the middle 66dp always shows)
  await png(orb(0.95), 108 * k, path.join(dir, "ic_launcher_foreground.png"))
}
fs.writeFileSync(path.join(RES, "values/ic_launcher_background.xml"), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${PAPER.toUpperCase()}</color>\n</resources>\n`)

// splash: the orb on paper, whatever the screen shape
for (const dir of fs.readdirSync(RES).filter((f) => f.startsWith("drawable"))) {
  const f = path.join(RES, dir, "splash.png")
  if (!fs.existsSync(f)) continue
  const { width, height } = await sharp(f).metadata()
  const s = Math.round(Math.min(width, height) * 0.32)
  const mark = await sharp(Buffer.from(orb(1))).resize(s, s).png().toBuffer()
  await sharp({ create: { width, height, channels: 4, background: PAPER } }).composite([{ input: mark, gravity: "centre" }]).png().toFile(f + ".tmp")
  fs.renameSync(f + ".tmp", f)
}
console.log("android icons and splash written")
