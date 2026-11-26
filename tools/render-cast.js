#!/usr/bin/env node
// Render every character's bar icon and poses to a PNG contact sheet, straight
// from Art.js, so new characters, icons and poses can be reviewed without
// reloading the shell. Also validates every 10x12 bar icon palette.
//
//   node tools/render-cast.js [out.png] [unit]
//
// Needs only Node; the PNG is written by hand (zlib + CRC).
const fs = require("fs")
const path = require("path")
const vm = require("vm")
const zlib = require("zlib")

const out = process.argv[2] || "cast.png"
const unit = parseInt(process.argv[3] || "6", 10)

// Art.js is a QML JavaScript library: drop the pragma and run it in an
// empty sandbox context, then read its globals from there.
const source = fs.readFileSync(path.join(__dirname, "..", "Art.js"), "utf8")
  .replace(/^\.pragma library\s*$/m, "")
const Art = vm.createContext({})
vm.runInContext(source, Art, { filename: "Art.js" })

// Validate every character's 10x12 bar icon before drawing.
for (const id of Art.ids) {
  const ch = Art.character(id)
  if (!ch || ch.id !== id) throw new Error(`missing character definition for '${id}'`)
  if (!Array.isArray(ch.icon) || ch.icon.length !== Art.ICON_H)
    throw new Error(`${id}.icon must have ${Art.ICON_H} rows`)
  ch.icon.forEach((row, y) => {
    if (typeof row !== "string" || row.length !== Art.ICON_W)
      throw new Error(`${id}.icon[${y}] must be ${Art.ICON_W} chars wide`)
    for (const glyph of row) {
      if (glyph === ".") continue
      const colorName = ch.iconColors && ch.iconColors[glyph]
      if (!colorName || !ch.colors[colorName])
        throw new Error(`${id}.icon[${y}] uses unmapped glyph '${glyph}'`)
    }
  })
}

const poses = [
  ["idle", 0, 0], ["talk", 0.1, 0, true], ["neckTilt", 2, 0.3],
  ["shoulderRoll", 0.5, 0], ["wristStretch", 0.5, 0.25], ["eyeRest", 0.5, 0],
  ["reachUp", 0.5, 0], ["cheer", 0.1, 0]
]

const pad = 2 * unit
const iconColW = (Art.ICON_W * 2 + 4) * unit
const cellW = Art.W * unit + pad, cellH = Art.H * unit + pad
const width = pad + iconColW + pad + cellW * poses.length
const height = cellH * Art.ids.length + pad
const pixels = Buffer.alloc(width * height * 4)

function parse(color) {
  let m = /^#([0-9a-f]{6})$/i.exec(color)
  if (m) { const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255, 1] }
  m = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/.exec(color)
  if (!m) throw new Error("unsupported colour " + color)
  return [+m[1], +m[2], +m[3], +m[4]]
}

function fill(x, y, w, h, [r, g, b, a]) {
  for (let yy = Math.max(0, y); yy < Math.min(height, y + h); yy++)
    for (let xx = Math.max(0, x); xx < Math.min(width, x + w); xx++) {
      const i = (yy * width + xx) * 4
      pixels[i] = Math.round(pixels[i] * (1 - a) + r * a)
      pixels[i + 1] = Math.round(pixels[i + 1] * (1 - a) + g * a)
      pixels[i + 2] = Math.round(pixels[i + 2] * (1 - a) + b * a)
      pixels[i + 3] = 255
    }
}

// A canvas context with just what Art.draw and Art.drawIcon use.
const ctx = { fillStyle: "#000000", fillRect(x, y, w, h) { fill(x, y, w, h, parse(this.fillStyle)) } }

fill(0, 0, width, height, parse("#fbe3b0"))
Art.ids.forEach((id, row) => {
  const ch = Art.character(id)
  const rowY = pad + row * cellH
  const badgeH = (Art.ICON_H * 2 + 4) * unit
  const badgeY = rowY + Math.round((Art.H * unit - badgeH) / 2)
  fill(pad, badgeY, iconColW, badgeH, parse(ch.portrait || "#efcd8c"))
  Art.drawIcon(ctx, unit * 2, pad + 2 * unit, badgeY + 2 * unit, id)
  poses.forEach(([name, t, progress, talking], col) => {
    Art.draw(ctx, unit, pad + iconColW + pad + col * cellW, rowY, Art.pose(name, t, progress, talking), id)
  })
})

function crc32(buf) {
  let crc = 0xffffffff
  for (const byte of buf) {
    let c = (crc ^ byte) & 0xff
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    crc = (crc >>> 8) ^ c
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

const raw = Buffer.alloc((width * 4 + 1) * height)
for (let y = 0; y < height; y++) pixels.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4)
const header = Buffer.alloc(13)
header.writeUInt32BE(width, 0)
header.writeUInt32BE(height, 4)
header[8] = 8
header[9] = 6

fs.writeFileSync(out, Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", header), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))
]))
console.log(`wrote ${out} (${width}x${height}, ${Art.ids.length} characters)`)
