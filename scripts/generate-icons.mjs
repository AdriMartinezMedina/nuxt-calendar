// Genera los iconos PNG de la PWA sin dependencias externas: node scripts/generate-icons.mjs
import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'

const BG = [59, 130, 246]
const FG = [255, 255, 255]
const ACCENT = [37, 99, 235]

function crc32(buf) {
  let c
  let crc = ~0
  for (const byte of buf) {
    c = (crc ^ byte) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return ~crc >>> 0
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), body.length + 4)
  return out
}

// `scale` < 1 reduce el glifo para respetar la zona segura de los iconos maskable.
function render(size, scale) {
  const raw = Buffer.alloc((size * 3 + 1) * size)
  const glyph = size * scale
  const x0 = (size - glyph) / 2
  const y0 = (size - glyph) / 2 + glyph * 0.04
  const w = glyph
  const h = glyph * 0.88
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0
    for (let x = 0; x < size; x++) {
      let color = BG
      const inside = x >= x0 && x < x0 + w && y >= y0 && y < y0 + h
      if (inside) {
        color = FG
        if (y < y0 + h * 0.24) color = ACCENT
        const col = Math.floor(((x - x0) / w) * 4)
        const row = Math.floor(((y - y0 - h * 0.34) / (h * 0.62)) * 3)
        const cx = ((x - x0) / w) * 4 - col
        const cy = ((y - y0 - h * 0.34) / (h * 0.62)) * 3 - row
        if (row >= 0 && row < 3 && cx > 0.25 && cx < 0.75 && cy > 0.25 && cy < 0.75) color = BG
      }
      const o = y * (size * 3 + 1) + 1 + x * 3
      raw[o] = color[0]
      raw[o + 1] = color[1]
      raw[o + 2] = color[2]
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync('public', { recursive: true })
writeFileSync('public/pwa-192x192.png', render(192, 0.62))
writeFileSync('public/pwa-512x512.png', render(512, 0.62))
writeFileSync('public/maskable-icon-512x512.png', render(512, 0.5))
writeFileSync('public/apple-touch-icon.png', render(180, 0.62))
