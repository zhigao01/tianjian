import { mkdir, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const BG = '#0E1113'
const MINT = '#8CD8C1'
const ICE = '#F4FFFB'

function polar(radius, degrees) {
  const radians = (degrees * Math.PI) / 180
  return [Math.cos(radians) * radius, Math.sin(radians) * radius]
}

function arc(radius, start, end) {
  const [x0, y0] = polar(radius, start)
  const [x1, y1] = polar(radius, end)
  const large = end - start > 180 ? 1 : 0
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${radius.toFixed(2)} ${radius.toFixed(2)} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`
}

/** Geometric sky-mirror: radar rings, a compass aperture, and one sweep. No text. */
function emblem(outer) {
  const mid = outer * 0.72
  const inner = outer * 0.48
  const tickInner = outer * 0.9
  const tickOuter = outer * 1.015
  const ring = Math.max(outer * 0.042, 2.2)
  const hair = Math.max(outer * 0.016, 1.1)
  const innerStroke = Math.max(outer * 0.03, 1.6)
  const eyeX = outer * 0.34
  const eyeY = outer * 0.155
  const diamond = outer * 0.2
  const core = outer * 0.055
  const glow = outer * 1.18
  const sweep = arc(outer, -78, -18)
  return `
    <defs>
      <radialGradient id="atm" cx="50%" cy="46%" r="58%">
        <stop offset="0%" stop-color="#1d6d74" stop-opacity="0.62"/>
        <stop offset="36%" stop-color="#24325f" stop-opacity="0.42"/>
        <stop offset="100%" stop-color="${BG}" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="coreglow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="${ICE}"/>
        <stop offset="42%" stop-color="${MINT}" stop-opacity="0.95"/>
        <stop offset="100%" stop-color="${MINT}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <g transform="translate(256 256)">
      <circle r="${glow.toFixed(2)}" fill="url(#atm)"/>
      <circle r="${outer.toFixed(2)}" fill="none" stroke="${MINT}" stroke-width="${ring.toFixed(2)}"/>
      <path d="${sweep}" fill="none" stroke="${ICE}" stroke-width="${(ring * 0.72).toFixed(2)}" stroke-linecap="round"/>
      <circle r="${mid.toFixed(2)}" fill="none" stroke="${ICE}" stroke-width="${hair.toFixed(2)}" opacity="0.84"/>
      <circle r="${inner.toFixed(2)}" fill="none" stroke="${MINT}" stroke-width="${innerStroke.toFixed(2)}"/>
      <g stroke="${MINT}" stroke-width="${(ring * 0.72).toFixed(2)}" stroke-linecap="round">
        <line y1="${(-tickOuter).toFixed(2)}" y2="${(-tickInner).toFixed(2)}"/>
        <line y1="${tickInner.toFixed(2)}" y2="${tickOuter.toFixed(2)}"/>
        <line x1="${(-tickOuter).toFixed(2)}" x2="${(-tickInner).toFixed(2)}"/>
        <line x1="${tickInner.toFixed(2)}" x2="${tickOuter.toFixed(2)}"/>
      </g>
      <ellipse rx="${eyeX.toFixed(2)}" ry="${eyeY.toFixed(2)}" fill="none" stroke="${ICE}" stroke-width="${(innerStroke * 0.85).toFixed(2)}"/>
      <path d="M0 ${(-diamond).toFixed(2)} L${diamond.toFixed(2)} 0 L0 ${diamond.toFixed(2)} L${(-diamond).toFixed(2)} 0 Z" fill="${MINT}"/>
      <circle r="${(core * 3.1).toFixed(2)}" fill="url(#coreglow)"/>
      <circle r="${core.toFixed(2)}" fill="${ICE}"/>
    </g>`
}

function documentSvg(size, { background, outer }) {
  const plate = background ? `<rect width="512" height="512" fill="${BG}"/>` : ''
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  ${plate}
  ${emblem(outer)}
</svg>`
}

async function raster(svg, size) {
  return sharp(Buffer.from(svg)).resize(size, size).png().toBuffer()
}

async function writePng(svg, size, file) {
  await sharp(await raster(svg, size)).png().toFile(file)
}

async function writeRound(svg, size, file) {
  const image = await raster(svg, size)
  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`,
  )
  await sharp(image).composite([{ input: mask, blend: 'dest-in' }]).png().toFile(file)
}

const legacySvg = documentSvg(512, { background: true, outer: 186 })
const foregroundSvg = documentSvg(512, { background: false, outer: 150 })
const faviconSvg = documentSvg(512, { background: true, outer: 186 })

await mkdir('public/icons', { recursive: true })
await mkdir('android/app/src/main/res/mipmap-mdpi', { recursive: true })
await writeFile('public/favicon.svg', faviconSvg)

await writePng(legacySvg, 192, 'public/icons/icon-192.png')
await writePng(legacySvg, 512, 'public/icons/icon-512.png')
await writePng(legacySvg, 180, 'public/icons/apple-touch-icon.png')
await writePng(legacySvg, 512, 'public/pwa-512.png')
await writePng(legacySvg, 192, 'public/pwa-192.png')
await writePng(documentSvg(512, { background: true, outer: 158 }), 512, 'public/pwa-maskable-512.png')

const legacy = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 }
const foreground = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 }

for (const [density, size] of Object.entries(legacy)) {
  const dir = `android/app/src/main/res/mipmap-${density}`
  await writePng(legacySvg, size, `${dir}/ic_launcher.png`)
  await writeRound(legacySvg, size, `${dir}/ic_launcher_round.png`)
}
for (const [density, size] of Object.entries(foreground)) {
  const dir = `android/app/src/main/res/mipmap-${density}`
  await writePng(foregroundSvg, size, `${dir}/ic_launcher_foreground.png`)
}

await mkdir('/opt/cursor/artifacts', { recursive: true })
await writePng(legacySvg, 512, '/opt/cursor/artifacts/tianjian-icon-preview.png')

const checks = [
  ['public/favicon.svg', null],
  ['public/icons/icon-192.png', 192],
  ['public/icons/icon-512.png', 512],
  ['public/icons/apple-touch-icon.png', 180],
  ['public/pwa-maskable-512.png', 512],
  ['android/app/src/main/res/mipmap-mdpi/ic_launcher.png', 48],
  ['android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png', 192],
  ['android/app/src/main/res/mipmap-mdpi/ic_launcher_foreground.png', 108],
  ['android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png', 432],
  ['/opt/cursor/artifacts/tianjian-icon-preview.png', 512],
]
for (const [file, size] of checks) {
  if (!size) {
    console.log(file, 'svg')
    continue
  }
  const meta = await sharp(file).metadata()
  if (meta.format !== 'png' || meta.width !== size || meta.height !== size) {
    throw new Error(`${file} is ${meta.format} ${meta.width}x${meta.height}, expected png ${size}`)
  }
  console.log(file, meta.width, meta.height)
}
