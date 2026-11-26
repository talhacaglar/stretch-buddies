.pragma library

// The cast, drawn on a 32x40 pixel grid.
//
// Every character shares one skeleton: a pose is a handful of numbers
// (lean, face offset, arm targets, ...) computed from the clock, so each
// stretch animation works for the whole cast. A character supplies its
// colours, body outline, mouth and extras (basil, ears, cap). draw() only
// fills whole grid cells, so sprites stay crisp at any integer scale.

var W = 32
var H = 40
var ICON_W = 10
var ICON_H = 12

// Arm targets for the left arm, relative to its shoulder: [elbowX, elbowY,
// handX, handY]. Negative x points away from the body; the right arm mirrors.
var arms = {
  rest: [-2, 3, -3, 6],
  hips: [-4, 2, -1, 5],
  squeeze: [-4, 1, -6, -1],
  up: [-3, -6, -4, -12],
  behindHead: [-5, -6, 1, -8],
  wristOut: [-5, -1, -7, 0],
  wristAcross: [-2, 1, 2, 0]
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }

// Ramp 0 -> 1 over the first `share` of a 0..1 span.
function ramp(local, share) { return clamp(local / share, 0, 1) }

function blinking(t) { return (t % 3.7) > 3.55 }

// The pose for `name` at `t` seconds into it; `progress` is 0..1 through
// the current exercise.
function pose(name, t, progress, talking) {
  var p = {
    lean: 0, fx: 0, fy: 0, top: 0, shoulderDy: 0, ridgeShift: 0, jump: 0,
    left: arms.rest, right: arms.rest, behind: false,
    eyes: blinking(t) ? "closed" : "open", brows: 0, mouth: "smile",
    chin: false, sway: Math.floor(t * 2) % 2
  }
  var phase, half, local

  switch (name) {
  case "talk":
    p.brows = -1
    p.right = [-3, -3, -4 - (Math.floor(t / 0.3) % 2), -8]
    p.mouth = talking && Math.floor(t / 0.14) % 2 === 0 ? "talk" : "smile"
    break
  case "neckTilt":
    half = progress < 0.5 ? 0 : 1
    local = (progress - half * 0.5) / 0.5
    p.lean = Math.round((half ? -3 : 3) * ramp(local, 0.2))
    p.eyes = "closed"
    break
  case "chinTuck":
    phase = (t % 3) / 3
    if (phase < 0.5) { p.fy = 1; p.top = 1; p.chin = true; p.mouth = "flat" }
    p.left = arms.hips
    p.right = arms.hips
    break
  case "shoulderRoll":
    p.shoulderDy = [0, -2, -2, -1][Math.floor(t / 0.4) % 4]
    p.top = p.shoulderDy < 0 ? -1 : 0
    break
  case "scapula":
    phase = (t % 3) / 3
    p.left = phase < 0.6 ? arms.squeeze : arms.rest
    p.right = p.left
    if (phase < 0.6) { p.mouth = "o"; p.eyes = "happy" }
    break
  case "twist":
    half = progress < 0.5 ? 0 : 1
    local = (progress - half * 0.5) / 0.5
    p.fx = Math.round((half ? -2 : 2) * ramp(local, 0.2))
    p.ridgeShift = p.fx
    p.left = arms.hips
    p.right = arms.hips
    break
  case "reachUp":
    phase = (t % 4) / 4
    p.left = arms.up
    p.right = arms.up
    p.top = phase < 0.5 ? -1 : 0
    p.eyes = "closed"
    p.mouth = phase < 0.5 ? "o" : "smile"
    break
  case "chestOpen":
    phase = (t % 4) / 4
    p.left = arms.behindHead
    p.right = arms.behindHead
    p.behind = true
    p.fy = phase < 0.5 ? -1 : 0
    p.eyes = "happy"
    break
  case "wristStretch":
    half = progress < 0.5 ? 0 : 1
    p.left = half ? arms.wristAcross : arms.wristOut
    p.right = half ? arms.wristOut : arms.wristAcross
    p.fx = half ? 1 : -1
    if ((t % 3) < 1.2) p.mouth = "o"
    break
  case "eyeRest":
    phase = (t % 6) / 6
    p.fx = phase < 0.33 ? -2 : (phase < 0.66 ? 0 : 2)
    p.fy = phase >= 0.33 && phase < 0.66 ? -1 : 0
    p.eyes = (t % 2.4) > 1.85 ? "closed" : "open"
    p.brows = -1
    break
  case "cheer":
    p.jump = (t % 0.5) < 0.25 ? -2 : 0
    p.left = arms.up
    p.right = arms.up
    p.eyes = "happy"
    p.mouth = "talk"
    break
  }
  return p
}

// Fill a run of cells [x0, x1] on row y.
function painter(ctx, unit, ox, oy) {
  return function(x0, x1, y, color) {
    if (x1 < x0) return
    ctx.fillStyle = color
    ctx.fillRect(ox + x0 * unit, oy + y * unit, (x1 - x0 + 1) * unit, unit)
  }
}

function line(run, x0, y0, x1, y1, color) {
  var dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1
  var dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1
  var err = dx + dy
  for (var guard = 0; guard < 64; guard++) {
    run(x0, x0, y0, color)
    if (x0 === x1 && y0 === y1) return
    var e2 = 2 * err
    if (e2 >= dy) { err += dy; x0 += sx }
    if (e2 <= dx) { err += dx; y0 += sy }
  }
}

function drawArm(run, sx, sy, spec, mirror, c) {
  var m = mirror ? -1 : 1
  var ex = sx + spec[0] * m, ey = sy + spec[1]
  var hx = sx + spec[2] * m, hy = sy + spec[3]
  line(run, sx, sy, ex, ey, c.arm)
  line(run, ex, ey, hx, hy, c.arm)
  var x = mirror ? hx : hx - 1
  run(x, x + 1, hy, c.hand)
  run(x, x, hy + 1, c.hand)
  run(x + 1, x + 1, hy + 1, c.handEdge)
}

// A rounded column body from row `top` to `bottom`, sheared by g.dx.
// `shade(x, y, l, r)` picks the fill colour for each inner cell.
function roundedBody(g, top, bottom, L, R, shade) {
  for (var y = top; y <= bottom; y++) {
    var o = g.dx(y), l = L + o, r = R + o
    if (y === top || y === bottom) { g.body(l + 2, r - 2, y, g.c.outline); continue }
    if (y === top + 1 || y === bottom - 1) {
      g.body(l + 1, l + 1, y, g.c.outline)
      g.body(r - 1, r - 1, y, g.c.outline)
      for (var x1 = l + 2; x1 <= r - 2; x1++) g.body(x1, x1, y, shade(x1, y, l, r))
      continue
    }
    g.body(l, l, y, g.c.outline)
    g.body(r, r, y, g.c.outline)
    for (var x = l + 1; x <= r - 1; x++) g.body(x, x, y, shade(x, y, l, r))
  }
}

// Paint a tiny sprite (rows of palette letters) at (x, y); `mirror` flips it.
function stamp(g, rows, x, y, colors, mirror) {
  for (var r = 0; r < rows.length; r++) {
    var row = rows[r]
    for (var i = 0; i < row.length; i++) {
      var color = colors[row[mirror ? row.length - 1 - i : i]]
      if (color) g.body(x + i, x + i, y + r, color)
    }
  }
}

function smile(g, y) {
  var f = g.f, c = g.c, p = g.p
  if (p.mouth === "talk") {
    g.body(15 + f, 16 + f, y, c.mouth)
    g.body(15 + f, 16 + f, y + 1, c.tongue)
  } else if (p.mouth === "o" || p.mouth === "flat") {
    g.body(15 + f, 16 + f, y + 1, c.mouth)
  } else {
    g.body(14 + f, 14 + f, y, c.mouth)
    g.body(15 + f, 16 + f, y + 1, c.mouth)
    g.body(17 + f, 17 + f, y, c.mouth)
  }
}

var shared = {
  outline: "#4a2410",
  eye: "#2a1406",
  white: "#ffffff",
  cheek: "#f2876a",
  mouth: "#8c2f14",
  tongue: "#f06f6f",
  shadow: "rgba(60, 30, 10, 0.28)"
}

function colors(own) {
  var out = {}
  for (var k in shared) out[k] = shared[k]
  for (var j in own) out[j] = own[j]
  return out
}

var characters = {
  // Rigo the Rigatoni: a ridged pasta tube with a basil sprig and a
  // handlebar moustache.
  rigo: {
    id: "rigo",
    name: "Rigo",
    portrait: "#f3cf8f",
    L: 10, R: 21, T: 8, B: 31,
    eyeRow: 7, shoulderRow: 12,
    colors: colors({
      base: "#f6bd4c", ridge: "#e8a438", light: "#ffe08f", shade: "#d48a2a",
      hole: "#8a4416", holeDeep: "#552409", brow: "#6b3416", stache: "#3d1d0c",
      leaf: "#4f9a3a", leafLight: "#8fd160", leafDark: "#2f6b24",
      arm: "#4a2410", leg: "#4a2410", hand: "#fffaf0", handEdge: "#cdb89a", shoe: "#5a2a12"
    }),
    body: function(g) {
      var c = g.c, p = g.p, T = g.T, B = g.B
      for (var y = T; y <= B; y++) {
        var o = g.dx(y), l = g.L + o, r = g.R + o
        if (y === T || y === B) { g.body(l + 1, r - 1, y, c.outline); continue }
        g.body(l, l, y, c.outline)
        g.body(r, r, y, c.outline)
        if (y === T + 1) {
          g.body(l + 1, r - 1, y, c.light)
          g.body(l + 3, r - 3, y, c.hole)
        } else if (y === T + 2) {
          g.body(l + 1, l + 1, y, c.light)
          g.body(l + 2, r - 2, y, c.hole)
          g.body(l + 4, r - 4, y, c.holeDeep)
          g.body(r - 1, r - 1, y, c.light)
        } else if (y === T + 3) {
          g.body(l + 1, r - 1, y, c.light)
        } else {
          for (var x = l + 1; x <= r - 1; x++) {
            var col = c.base
            if (((x - l - p.ridgeShift) % 3 + 3) % 3 === 0) col = c.ridge
            if (x === l + 2) col = c.light
            if (x >= r - 1 || y === B - 1) col = c.shade
            g.body(x, x, y, col)
          }
        }
      }
    },
    mouth: function(g) {
      var f = g.f, y = g.fy, c = g.c
      g.body(13 + f, 18 + f, y + 11, c.stache)
      g.body(11 + f, 11 + f, y + 11, c.stache)
      g.body(20 + f, 20 + f, y + 11, c.stache)
      g.body(11 + f, 14 + f, y + 12, c.stache)
      g.body(17 + f, 20 + f, y + 12, c.stache)
      smile(g, y + 13)
      if (g.p.chin) g.body(14 + f, 17 + f, y + 16, c.shade)
    },
    extras: function(g) {
      var c = g.c, T = g.T, s = g.p.sway
      var lx = g.dx(T) + s
      g.body(16 + lx - s, 16 + lx - s, T - 1, c.leafDark)
      g.body(17 + lx, 18 + lx, T - 5, c.leafLight)
      g.body(16 + lx, 19 + lx, T - 4, c.leaf)
      g.body(17 + lx, 17 + lx, T - 4, c.leafLight)
      g.body(15 + lx, 18 + lx, T - 3, c.leaf)
      g.body(19 + lx, 19 + lx, T - 3, c.leafDark)
      g.body(15 + lx, 17 + lx, T - 2, c.leafDark)
      g.body(13 + lx, 14 + lx, T - 3, c.leaf)
      g.body(14 + lx, 14 + lx, T - 2, c.leafDark)
    },
    icon: [
      "....dg....",
      "..oooooo..",
      ".ollllllo.",
      ".olhhhhlo.",
      ".obbbbbbo.",
      ".obebbebo.",
      ".obebbebo.",
      ".ocbbbbco.",
      ".mmmmmmmm.",
      ".obbrrbbo.",
      ".osssssso.",
      "..oooooo.."
    ],
    iconColors: { o: "outline", l: "light", h: "holeDeep", b: "base", e: "eye",
      m: "stache", s: "shade", c: "cheek", r: "mouth", g: "leafLight", d: "leaf" }
  },

  // Mochi the Cat: an orange tabby with a waving tail.
  mochi: {
    id: "mochi",
    name: "Mochi",
    portrait: "#f6d6a6",
    L: 9, R: 22, T: 12, B: 31,
    eyeRow: 5, shoulderRow: 10,
    colors: colors({
      base: "#f2a54a", stripe: "#d0742a", light: "#ffc979", shade: "#dc8a36",
      belly: "#fde3b8", ear: "#f59ab0", nose: "#ef7f97", whisker: "#6b4a3a",
      arm: "#b4601f", leg: "#8a4416", hand: "#fde3b8", handEdge: "#e2c08f", shoe: "#d9802f"
    }),
    body: function(g) {
      var c = g.c, T = g.T, B = g.B, p = g.p
      // Tail behind the body, swishing with the clock.
      var tx = g.R + g.dx(B - 4), ty = B - 3
      var tip = p.sway ? 1 : 0
      var tail = [[1, 0], [2, -1], [3, -2], [3, -3], [3, -4], [3 + tip, -5], [2 + tip, -6]]
      for (var i = 0; i < tail.length; i++) {
        g.body(tx + tail[i][0], tx + tail[i][0] + 1, ty + tail[i][1], c.outline)
        if (i < tail.length - 1) g.body(tx + tail[i][0], tx + tail[i][0], ty + tail[i][1], c.base)
      }
      roundedBody(g, T, B, g.L, g.R, function(x, y, l, r) {
        var cx = x - l
        if (y >= T + 13 && y <= B - 2 && cx >= 4 && cx <= r - l - 4) return c.belly
        if (y >= T + 1 && y <= T + 3 && (cx === 4 || cx === 6 || cx === 7 || cx === 9)) return c.stripe
        if (cx === 2) return c.light
        if (cx >= r - l - 1) return c.shade
        return c.base
      })
      // Ears.
      var ear = ["o...", "oo..", "opo.", "obpo"]
      var e = { o: c.outline, p: c.ear, b: c.base }
      var o = g.dx(T - 2)
      stamp(g, ear, g.L + 1 + o, T - 4, e, false)
      stamp(g, ear, g.R - 4 + o, T - 4, e, true)
    },
    mouth: function(g) {
      var f = g.f, y = g.fy + 10, c = g.c, p = g.p
      g.body(15 + f, 16 + f, y, c.nose)
      if (p.mouth === "talk") {
        g.body(15 + f, 16 + f, y + 1, c.mouth)
        g.body(15 + f, 16 + f, y + 2, c.tongue)
      } else if (p.mouth === "o" || p.mouth === "flat") {
        g.body(15 + f, 16 + f, y + 2, c.mouth)
      } else {
        g.body(14 + f, 14 + f, y + 1, c.outline)
        g.body(15 + f, 16 + f, y + 2, c.outline)
        g.body(17 + f, 17 + f, y + 1, c.outline)
      }
      if (p.chin) g.body(14 + f, 17 + f, y + 4, c.shade)
      // Whiskers poke out past the cheeks.
      var w = g.dx(y)
      g.body(g.L - 2 + w, g.L + 1 + w, y, c.whisker)
      g.body(g.L - 1 + w, g.L + 1 + w, y + 2, c.whisker)
      g.body(g.R - 1 + w, g.R + 2 + w, y, c.whisker)
      g.body(g.R - 1 + w, g.R + 1 + w, y + 2, c.whisker)
    },
    extras: function(g) {},
    icon: [
      "o........o",
      "oo......oo",
      "opoooooopo",
      "obbsbbsbbo",
      "obbbbbbbbo",
      "obebbbbebo",
      "obebbbbebo",
      "ocbbnnbbco",
      "obbobbobbo",
      "obbboobbbo",
      "obbbbbbbbo",
      ".oooooooo."
    ],
    iconColors: { o: "outline", p: "ear", b: "base", s: "stripe", e: "eye",
      c: "cheek", n: "nose" }
  },

  // Porcini the Mushroom: a calm forest fellow under a brown cap.
  porcini: {
    id: "porcini",
    name: "Porcini",
    portrait: "#e7d6ad",
    L: 11, R: 20, T: 14, B: 31,
    eyeRow: 3, shoulderRow: 8,
    colors: colors({
      base: "#f5e8c8", light: "#fff7e3", shade: "#dccaa2",
      cap: "#9c5a2b", capLight: "#c27c45", capDark: "#6b3818", speck: "#e0aa6e",
      gill: "#efd6a2",
      arm: "#6b3818", leg: "#6b3818", hand: "#f5e8c8", handEdge: "#d4c095", shoe: "#6b3818"
    }),
    body: function(g) {
      var c = g.c, T = g.T, B = g.B
      // Bulbous stem, a little wider near the ground.
      for (var y = T; y <= B; y++) {
        var o = g.dx(y), bulge = y >= B - 5 && y < B ? 1 : 0
        var l = g.L + o - bulge, r = g.R + o + bulge
        if (y === B) { g.body(l + 2, r - 2, y, c.outline); continue }
        g.body(l, l, y, c.outline)
        g.body(r, r, y, c.outline)
        for (var x = l + 1; x <= r - 1; x++)
          g.body(x, x, y, x === l + 1 ? c.light : x >= r - 1 || y === B - 1 ? c.shade : c.base)
      }
    },
    mouth: function(g) {
      smile(g, g.fy + 11)
      if (g.p.chin) g.body(14 + g.f, 17 + g.f, g.fy + 14, g.c.shade)
    },
    extras: function(g) {
      var c = g.c, T = g.T
      // Dome cap: half-widths from the top row down, then the gills.
      var widths = [4, 7, 9, 10, 11, 11, 11, 11]
      var top = T - 10
      for (var i = 0; i < widths.length; i++) {
        var y = top + i, o = g.dx(y), hw = widths[i]
        var l = 16 - hw + o, r = 15 + hw + o
        if (i === 0) { g.body(l, r, y, c.outline); continue }
        g.body(l, l, y, c.outline)
        g.body(r, r, y, c.outline)
        for (var x = l + 1; x <= r - 1; x++) {
          var col = c.cap
          if (i <= 3 && x - l <= hw - 2) col = c.capLight
          if (x >= r - 2 || i === widths.length - 1) col = c.capDark
          g.body(x, x, y, col)
        }
      }
      var specks = [[13, 2], [18, 1], [21, 4], [10, 5], [16, 4]]
      for (var s = 0; s < specks.length; s++) {
        var sy = top + specks[s][1]
        g.body(specks[s][0] + g.dx(sy), specks[s][0] + g.dx(sy), sy, c.speck)
      }
      var gy = top + widths.length
      var go = g.dx(gy)
      g.body(5 + go, 26 + go, gy, c.outline)
      g.body(7 + go, 24 + go, gy, c.gill)
      g.body(10 + go, 21 + go, gy + 1, c.outline)
      g.body(11 + go, 20 + go, gy + 1, c.gill)
    },
    icon: [
      "...oooo...",
      ".ohhccoo..",
      "ohhcccccco",
      "occsccccco",
      "occccccsco",
      "oddddddddo",
      "..oSSSSo..",
      "..oeSSeo..",
      "..oeSSeo..",
      "..oSrrSo..",
      "..oSSSTo..",
      "...oooo..."
    ],
    iconColors: { o: "outline", h: "capLight", c: "cap", s: "speck", d: "gill",
      S: "base", T: "shade", e: "eye", r: "mouth" }
  },

  // Pip the Penguin: a round little penguin in a red knitted scarf.
  pip: {
    id: "pip",
    name: "Pip",
    portrait: "#cfe3f2",
    L: 9, R: 22, T: 12, B: 31,
    eyeRow: 5, shoulderRow: 10,
    colors: colors({
      outline: "#1c2233",
      base: "#34405c", light: "#4f5f84", shade: "#262f45",
      belly: "#fbfbf7", bellyShade: "#dfe5ec",
      beak: "#f7a531", beakDark: "#d07a16",
      scarf: "#e04848", scarfDark: "#a82e34",
      arm: "#34405c", leg: "#f7a531", hand: "#34405c", handEdge: "#262f45", shoe: "#f7a531"
    }),
    body: function(g) {
      var c = g.c, T = g.T, B = g.B
      roundedBody(g, T, B, g.L, g.R, function(x, y, l, r) {
        var cx = x - l, w = r - l
        // White face and belly with a little heart dip at the top.
        var white = y >= T + 3 && cx >= 3 && cx <= w - 3
        if (y === T + 3 && (cx === 6 || cx === 7)) white = false
        if (y === T + 2 && (cx === 4 || cx === 5 || cx === w - 4 || cx === w - 5)) white = true
        if (white) return y >= B - 2 || cx === w - 3 ? c.bellyShade : c.belly
        if (cx === 2) return c.light
        if (cx >= w - 1) return c.shade
        return c.base
      })
      // Tuft of feathers on top.
      var o = g.dx(T - 1)
      g.body(15 + o, 15 + o, T - 2, c.outline)
      g.body(16 + o, 16 + o, T - 1, c.outline)
      g.body(14 + o, 14 + o, T - 1, c.outline)
    },
    mouth: function(g) {
      var f = g.f, y = g.fy + 10, c = g.c, p = g.p
      if (p.mouth === "talk") {
        g.body(15 + f, 16 + f, y, c.beak)
        g.body(15 + f, 16 + f, y + 1, c.mouth)
        g.body(14 + f, 17 + f, y + 2, c.beakDark)
      } else if (p.mouth === "o" || p.mouth === "flat") {
        g.body(15 + f, 16 + f, y, c.beak)
        g.body(15 + f, 16 + f, y + 1, c.beakDark)
      } else {
        g.body(15 + f, 16 + f, y, c.beak)
        g.body(14 + f, 17 + f, y + 1, c.beak)
        g.body(15 + f, 16 + f, y + 2, c.beakDark)
      }
      if (p.chin) g.body(14 + f, 17 + f, y + 4, c.bellyShade)
    },
    extras: function(g) {
      var c = g.c, T = g.T, s = g.p.sway
      var y = T + 11
      var o = g.dx(y)
      g.body(g.L + o, g.R + o, y, c.scarf)
      g.body(g.L + 1 + o, g.R - 1 + o, y + 1, c.scarfDark)
      // The loose end flaps with the clock.
      for (var i = 0; i < 4; i++) {
        var ty = y + 2 + i, tx = g.L + 3 + g.dx(ty) + (i >= 2 ? s : 0)
        g.body(tx, tx + 1, ty, i === 3 ? c.scarfDark : c.scarf)
      }
    },
    icon: [
      "....o.....",
      "..oooooo..",
      ".onwwnnwo.",
      "onwwwwwwno",
      "onwewwewno",
      "onwewwewno",
      "oncwyywcno",
      "onwwyywwno",
      "orrrrrrrro",
      "onwRRwwwno",
      "onnRRwwnno",
      ".oooooooo."
    ],
    iconColors: { o: "outline", n: "base", w: "belly", e: "eye", c: "cheek",
      y: "beak", r: "scarf", R: "scarfDark" }
  },

  // Boba the Bubble Tea: a cheerful cup of milk tea with a pink straw.
  boba: {
    id: "boba",
    name: "Boba",
    portrait: "#f6dfe4",
    L: 10, R: 21, T: 12, B: 31,
    eyeRow: 6, shoulderRow: 10,
    colors: colors({
      base: "#dcae7e", light: "#efcda2", shade: "#c4925f",
      foam: "#f8e8cf", rim: "#f7c6d0", rimDark: "#e29aac",
      dome: "#fdf9f4", domeShade: "#e9e1d6",
      straw: "#ef6f8e", strawDark: "#c94d6e",
      pearl: "#3b2316", pearlLight: "#7a5340",
      arm: "#8a5530", leg: "#8a5530", hand: "#fffaf0", handEdge: "#cdb89a", shoe: "#c94d6e"
    }),
    body: function(g) {
      var c = g.c, T = g.T, B = g.B
      for (var y = T; y <= B; y++) {
        var o = g.dx(y), l = g.L + o, r = g.R + o
        if (y === T) { g.body(l - 1, r + 1, y, c.outline); continue }
        if (y === T + 1) {
          g.body(l - 1, l - 1, y, c.outline)
          g.body(r + 1, r + 1, y, c.outline)
          g.body(l, r, y, c.rim)
          g.body(r - 1, r, y, c.rimDark)
          continue
        }
        if (y === T + 2) { g.body(l - 1, r + 1, y, c.outline); continue }
        if (y === B) { g.body(l + 1, r - 1, y, c.outline); continue }
        g.body(l, l, y, c.outline)
        g.body(r, r, y, c.outline)
        for (var x = l + 1; x <= r - 1; x++) {
          var col = c.base
          var wave = (x - l) % 4 < 2 ? 0 : 1
          if (y <= T + 3 + wave) col = c.foam
          else if (x === l + 1) col = c.light
          else if (x >= r - 1 || y === B - 1) col = c.shade
          g.body(x, x, y, col)
        }
      }
      // Tapioca pearls resting at the bottom.
      var pearls = [[2, 3], [5, 3], [8, 3], [3, 6], [7, 6]]
      for (var i = 0; i < pearls.length; i++) {
        var py = B - pearls[i][1], px = g.L + pearls[i][0] + g.dx(py)
        g.body(px, px + 1, py, c.pearl)
        g.body(px, px + 1, py + 1, c.pearl)
        g.body(px, px, py, c.pearlLight)
      }
    },
    mouth: function(g) {
      smile(g, g.fy + 11)
      if (g.p.chin) g.body(14 + g.f, 17 + g.f, g.fy + 14, g.c.shade)
    },
    extras: function(g) {
      var c = g.c, T = g.T, s = g.p.sway
      // Straw first, so the lid sits over its lower end.
      var sx = 18 + g.dx(T - 5)
      for (var i = 0; i < 9; i++) {
        var y = T - 2 - i, x = sx + Math.floor(i / 3) + (i >= 6 ? s : 0)
        g.body(x, x, y, c.straw)
        g.body(x + 1, x + 1, y, c.strawDark)
      }
      var widths = [3, 5, 6]
      for (var k = 0; k < widths.length; k++) {
        var dy = T - 3 + k, o = g.dx(dy), hw = widths[k]
        var l = 16 - hw + o, r = 15 + hw + o
        if (k === 0) { g.body(l, r, dy, c.outline); continue }
        g.body(l, l, dy, c.outline)
        g.body(r, r, dy, c.outline)
        g.body(l + 1, r - 1, dy, c.dome)
        g.body(r - 2, r - 1, dy, c.domeShade)
        g.body(l + 2, l + 2, dy, c.white)
      }
    },
    icon: [
      "......pP..",
      ".....pP...",
      "...ooooo..",
      "..odddddo.",
      "orrrrrrrro",
      "offffffffo",
      "obebbbbebo",
      "obebbbbebo",
      "ocbbmmbbco",
      "obkkbbkkbo",
      "obkkbkkbbo",
      ".oooooooo."
    ],
    iconColors: { o: "outline", p: "straw", P: "strawDark", d: "dome", r: "rim",
      f: "foam", b: "base", e: "eye", c: "cheek", m: "mouth", k: "pearl" }
  },

  // Tofu the Bunny: a fluffy white rabbit with one floppy ear.
  tofu: {
    id: "tofu",
    name: "Tofu",
    portrait: "#e9e2f4",
    L: 10, R: 21, T: 14, B: 31,
    eyeRow: 5, shoulderRow: 9,
    colors: colors({
      outline: "#5a4148",
      base: "#fbf6f0", light: "#ffffff", shade: "#e3d8cf", belly: "#fff1ea",
      ear: "#f7b3c4", nose: "#ef7f97", whisker: "#b49a90", tail: "#ffffff",
      arm: "#c8b6aa", leg: "#c8b6aa", hand: "#ffffff", handEdge: "#ddd0c6", shoe: "#c8b6aa"
    }),
    body: function(g) {
      var c = g.c, T = g.T, B = g.B, p = g.p
      // Fluffy tail peeking out behind.
      var tx = g.R + g.dx(B - 4)
      g.body(tx, tx + 2, B - 5, c.outline)
      g.body(tx, tx + 3, B - 4, c.outline)
      g.body(tx, tx + 2, B - 4, c.tail)
      g.body(tx, tx + 2, B - 3, c.outline)
      roundedBody(g, T, B, g.L, g.R, function(x, y, l, r) {
        var cx = x - l
        if (y >= T + 12 && y <= B - 2 && cx >= 3 && cx <= r - l - 3) return c.belly
        if (cx === 2) return c.light
        if (cx >= r - l - 1) return c.shade
        return c.base
      })
      // Long ears: the left one stands tall, the right one flops over.
      var e = { o: c.outline, p: c.ear, b: c.base }
      var tall = [".oo.", "obpo", "obpo", "obpo", "obpo", "obpo", "obpo", "obbo", "obbo", "obbo"]
      var o = g.dx(T - 5)
      stamp(g, tall, g.L + 2 + o, T - 10 + (p.sway ? 0 : 1), e, false)
      var flop = ["..ooo.", ".obppo", "obpbo.", "obbo..", "obbo..", "obbo..", "obbo.."]
      stamp(g, flop, g.R - 5 + o, T - 7, e, false)
    },
    mouth: function(g) {
      var f = g.f, y = g.fy + 10, c = g.c, p = g.p
      g.body(15 + f, 16 + f, y, c.nose)
      if (p.mouth === "talk") {
        g.body(15 + f, 16 + f, y + 1, c.mouth)
        g.body(15 + f, 16 + f, y + 2, c.tongue)
      } else if (p.mouth === "o" || p.mouth === "flat") {
        g.body(15 + f, 16 + f, y + 2, c.mouth)
      } else {
        g.body(14 + f, 14 + f, y + 1, c.outline)
        g.body(15 + f, 16 + f, y + 2, c.outline)
        g.body(17 + f, 17 + f, y + 1, c.outline)
      }
      if (p.chin) g.body(14 + f, 17 + f, y + 4, c.shade)
      var w = g.dx(y)
      g.body(g.L - 2 + w, g.L + w, y + 1, c.whisker)
      g.body(g.R + w, g.R + 2 + w, y + 1, c.whisker)
    },
    extras: function(g) {},
    icon: [
      ".oo...ooo.",
      "obpo.obppo",
      "obpo.obpo.",
      "obpoooboo.",
      "obbbbbbbbo",
      "obbbbbbbbo",
      "obebbbbebo",
      "obebbbbebo",
      "ocbbnnbbco",
      "obbobbobbo",
      "obbboobbbo",
      ".oooooooo."
    ],
    iconColors: { o: "outline", p: "ear", b: "base", e: "eye", c: "cheek", n: "nose" }
  },

  // Nori the Onigiri: a plump rice triangle wrapped in crisp seaweed with a
  // pickled plum tucked at the peak.
  nori: {
    id: "nori",
    name: "Nori",
    portrait: "#dcebd8",
    L: 9, R: 22, T: 11, B: 31,
    eyeRow: 7, shoulderRow: 11,
    colors: colors({
      outline: "#2b2520",
      base: "#faf6ee", light: "#ffffff", shade: "#e3dbc9",
      nori: "#233b2d", noriLight: "#375b45", noriDark: "#16261d",
      plum: "#e0536c", plumLight: "#ff8fa3", sesame: "#4a3b31",
      arm: "#233b2d", leg: "#233b2d", hand: "#faf6ee", handEdge: "#d8cfc0", shoe: "#233b2d"
    }),
    body: function(g) {
      var c = g.c, T = g.T, B = g.B
      for (var y = T; y <= B; y++) {
        var dy = y - T, o = g.dx(y)
        var inset = dy === 0 ? 4 : dy === 1 ? 3 : dy <= 3 ? 2 : dy <= 5 ? 1 : y === B - 1 ? 1 : y === B ? 2 : 0
        var l = g.L + inset + o, r = g.R - inset + o
        if (y === T || y === B) { g.body(l, r, y, c.outline); continue }
        g.body(l, l, y, c.outline)
        g.body(r, r, y, c.outline)
        for (var x = l + 1; x <= r - 1; x++) {
          var col = c.base
          if (x === l + 1 && y < B - 6) col = c.light
          else if (x >= r - 1 || y === B - 1) col = c.shade
          if (y >= B - 6 && y <= B - 1 && x >= g.L + 3 + o && x <= g.R - 3 + o) {
            col = x === g.L + 3 + o || y === B - 6 ? c.noriLight : x === g.R - 3 + o ? c.noriDark : c.nori
          }
          g.body(x, x, y, col)
        }
      }
      // Umeboshi filling peeking near the top and a couple of sesame grains.
      var po = g.dx(T + 2)
      g.body(15 + po, 16 + po, T + 2, c.plum)
      g.body(15 + po, 15 + po, T + 2, c.plumLight)
      g.body(15 + po, 16 + po, T + 3, c.plum)
      var so = g.dx(T + 5)
      g.body(12 + so, 12 + so, T + 4, c.sesame)
      g.body(19 + so, 19 + so, T + 5, c.sesame)
    },
    mouth: function(g) {
      smile(g, g.fy + 11)
      if (g.p.chin) g.body(14 + g.f, 17 + g.f, g.fy + 13, g.c.shade)
    },
    extras: function(g) {},
    icon: [
      "...oooo...",
      "..obbbbo..",
      ".obbppbbbo",
      ".obbbbbbbo",
      "obbbbbbbbo",
      "obebbbbebo",
      "obebbbbebo",
      "ocbbmmbbco",
      "obbnnnnnbo",
      "obbNnnnnbo",
      ".obnnnnbo.",
      "..oooooo.."
    ],
    iconColors: { o: "outline", b: "base", p: "plum", e: "eye", c: "cheek",
      m: "mouth", n: "nori", N: "noriLight" }
  },

  // Ponzu the Red Panda: rust-red fur, cream brow beans and a ringed bushy tail.
  ponzu: {
    id: "ponzu",
    name: "Ponzu",
    portrait: "#f7d9c4",
    L: 9, R: 22, T: 12, B: 31,
    eyeRow: 5, shoulderRow: 10,
    colors: colors({
      outline: "#36180e",
      base: "#d4572a", light: "#ec7647", shade: "#ad3f1b",
      belly: "#472216", cream: "#fdf0df", creamShade: "#e5cdb0",
      tailDark: "#6e2a16", brow: "#fdf0df", nose: "#36180e",
      arm: "#472216", leg: "#36180e", hand: "#472216", handEdge: "#2b120a", shoe: "#36180e"
    }),
    body: function(g) {
      var c = g.c, T = g.T, B = g.B, p = g.p
      // Striped bushy tail behind the body.
      var tx = g.R + g.dx(B - 4), ty = B - 2
      var tip = p.sway ? 1 : 0
      var segs = [[1, -1, 0], [2, -2, 1], [3, -3, 0], [3, -4, 1], [3 + tip, -5, 0], [2 + tip, -6, 1]]
      for (var i = 0; i < segs.length; i++) {
        var sx = tx + segs[i][0], sy = ty + segs[i][1]
        g.body(sx - 1, sx + 2, sy, c.outline)
        g.body(sx, sx + 1, sy, segs[i][2] ? c.tailDark : c.base)
      }
      roundedBody(g, T, B, g.L, g.R, function(x, y, l, r) {
        var cx = x - l, w = r - l
        if (y >= T + 12 && y <= B - 2 && cx >= 3 && cx <= w - 3) return c.belly
        if (y >= T + 7 && y <= T + 9 && (cx <= 3 || cx >= w - 3)) return c.cream
        if (cx === 2) return c.light
        if (cx >= w - 1) return c.shade
        return c.base
      })
      // White-rimmed pointed ears.
      var ear = ["oo..", "owo.", "owwo", "owbo"]
      var e = { o: c.outline, w: c.cream, b: c.base }
      var o = g.dx(T - 2)
      stamp(g, ear, g.L + 1 + o, T - 4, e, false)
      stamp(g, ear, g.R - 4 + o, T - 4, e, true)
    },
    mouth: function(g) {
      var f = g.f, y = g.fy + 10, c = g.c, p = g.p
      g.body(14 + f, 17 + f, y - 1, c.cream)
      g.body(13 + f, 18 + f, y, c.cream)
      g.body(13 + f, 18 + f, y + 1, c.cream)
      g.body(14 + f, 17 + f, y + 2, c.creamShade)
      g.body(15 + f, 16 + f, y, c.nose)
      if (p.mouth === "talk") {
        g.body(15 + f, 16 + f, y + 1, c.mouth)
        g.body(15 + f, 16 + f, y + 2, c.tongue)
      } else if (p.mouth === "o" || p.mouth === "flat") {
        g.body(15 + f, 16 + f, y + 2, c.mouth)
      } else {
        g.body(14 + f, 14 + f, y + 1, c.outline)
        g.body(15 + f, 16 + f, y + 2, c.outline)
        g.body(17 + f, 17 + f, y + 1, c.outline)
      }
    },
    extras: function(g) {},
    icon: [
      "oo......oo",
      "owooooooWo",
      "owbbbbbbwo",
      "obwbbbbwbo",
      "obebbbbebo",
      "obebbbbebo",
      "owwwnnwwwo",
      "owwwoowwwo",
      "obbddddbbo",
      "obbddddbbo",
      ".oooooooo.",
      ".........."
    ],
    iconColors: { o: "outline", w: "cream", W: "cream", b: "base", e: "eye",
      n: "nose", d: "belly" }
  },

  // Piko the Potted Cactus: a cheerful desk cactus in a terracotta pot with a
  // blooming pink flower on top.
  piko: {
    id: "piko",
    name: "Piko",
    portrait: "#f3dfd1",
    L: 10, R: 21, T: 10, B: 31,
    eyeRow: 5, shoulderRow: 8,
    colors: colors({
      outline: "#3d2214",
      base: "#4ea352", light: "#78cc72", shade: "#397d3d", spine: "#dcf5cc",
      pot: "#c9623b", potRim: "#df764b", potLight: "#f29770", potDark: "#9c4323",
      petal: "#f06287", petalLight: "#ff9bb5", center: "#ffd24c",
      arm: "#397d3d", leg: "#6b3416", hand: "#78cc72", handEdge: "#4ea352", shoe: "#9c4323"
    }),
    body: function(g) {
      var c = g.c, T = g.T, B = g.B
      // Ribbed green cactus upper body.
      for (var y = T; y <= B - 9; y++) {
        var o = g.dx(y), l = g.L + o, r = g.R + o
        if (y === T) { g.body(l + 2, r - 2, y, c.outline); continue }
        if (y === T + 1) {
          g.body(l + 1, l + 1, y, c.outline)
          g.body(r - 1, r - 1, y, c.outline)
          g.body(l + 2, r - 2, y, c.base)
          g.body(l + 2, l + 3, y, c.light)
          continue
        }
        g.body(l, l, y, c.outline)
        g.body(r, r, y, c.outline)
        for (var x = l + 1; x <= r - 1; x++) {
          var col = c.base
          if (x === l + 1) col = c.light
          else if (x === l + 5 || x >= r - 1) col = c.shade
          g.body(x, x, y, col)
        }
      }
      // Tiny pale cactus spines on the sides.
      var s1 = g.dx(T + 4), s2 = g.dx(T + 9)
      g.body(g.L - 1 + s1, g.L - 1 + s1, T + 4, c.spine)
      g.body(g.R + 1 + s1, g.R + 1 + s1, T + 5, c.spine)
      g.body(g.L - 1 + s2, g.L - 1 + s2, T + 9, c.spine)
      // Terracotta pot rim and tapered base.
      for (var py = B - 8; py <= B; py++) {
        var po = g.dx(py), pl = g.L + po, pr = g.R + po
        if (py === B - 8 || py === B - 6) { g.body(pl - 1, pr + 1, py, c.outline); continue }
        if (py === B - 7) {
          g.body(pl - 1, pl - 1, py, c.outline)
          g.body(pr + 1, pr + 1, py, c.outline)
          g.body(pl, pr, py, c.potRim)
          g.body(pl, pl + 1, py, c.potLight)
          g.body(pr - 1, pr, py, c.potDark)
          continue
        }
        var tap = py >= B - 2 ? 1 : 0
        if (py === B) { g.body(pl + 2, pr - 2, py, c.outline); continue }
        g.body(pl + tap, pl + tap, py, c.outline)
        g.body(pr - tap, pr - tap, py, c.outline)
        for (var px = pl + tap + 1; px <= pr - tap - 1; px++) {
          g.body(px, px, py, px === pl + tap + 1 ? c.potLight : px >= pr - tap - 1 || py === B - 1 ? c.potDark : c.pot)
        }
      }
    },
    mouth: function(g) {
      smile(g, g.fy + 11)
      if (g.p.chin) g.body(14 + g.f, 17 + g.f, g.fy + 13, g.c.shade)
    },
    extras: function(g) {
      var c = g.c, T = g.T, s = g.p.sway
      var fx = 15 + g.dx(T) + s
      g.body(fx - 1, fx + 2, T - 3, c.petal)
      g.body(fx - 2, fx + 3, T - 2, c.petal)
      g.body(fx - 1, fx, T - 3, c.petalLight)
      g.body(fx, fx + 1, T - 2, c.center)
      g.body(fx - 1, fx + 2, T - 1, c.petal)
    },
    icon: [
      "...fyyf...",
      "..oooooo..",
      ".olbbbbso.",
      ".olbsbbso.",
      ".obebbebo.",
      ".obebbebo.",
      ".ocbmmbco.",
      ".olbsbbso.",
      "oorrrrrroo",
      ".opppppdo.",
      ".opppppdo.",
      "..oooooo.."
    ],
    iconColors: { o: "outline", b: "base", l: "light", s: "shade", e: "eye",
      c: "cheek", m: "mouth", r: "potRim", p: "pot", d: "potDark", f: "petal", y: "center" }
  },

  // Kero the Rain-Leaf Frog: a zen green frog with raised eye bumps and a
  // swaying lotus leaf umbrella.
  kero: {
    id: "kero",
    name: "Kero",
    portrait: "#d8efd6",
    L: 9, R: 22, T: 14, B: 31,
    eyeRow: 2, shoulderRow: 8,
    colors: colors({
      outline: "#223b1e",
      base: "#66b849", light: "#8fdb69", shade: "#4a9433",
      belly: "#f5f4b8", bellyShade: "#dedb92",
      leaf: "#2f7d44", leafLight: "#52ab62", dew: "#7fd4ff",
      arm: "#4a9433", leg: "#4a9433", hand: "#8fdb69", handEdge: "#4a9433", shoe: "#4a9433"
    }),
    body: function(g) {
      var c = g.c, T = g.T, B = g.B
      // Raised frog eye domes at the crown.
      var eo = g.dx(T - 1)
      g.body(11 + eo, 14 + eo, T - 2, c.outline)
      g.body(17 + eo, 20 + eo, T - 2, c.outline)
      g.body(10 + eo, 10 + eo, T - 1, c.outline)
      g.body(11 + eo, 14 + eo, T - 1, c.light)
      g.body(15 + eo, 16 + eo, T - 1, c.outline)
      g.body(17 + eo, 20 + eo, T - 1, c.base)
      g.body(21 + eo, 21 + eo, T - 1, c.outline)
      for (var y = T; y <= B; y++) {
        var o = g.dx(y), l = g.L + o, r = g.R + o
        if (y === B) { g.body(l + 2, r - 2, y, c.outline); continue }
        if (y === B - 1) {
          g.body(l + 1, l + 1, y, c.outline)
          g.body(r - 1, r - 1, y, c.outline)
          for (var xb = l + 2; xb <= r - 2; xb++) g.body(xb, xb, y, c.shade)
          continue
        }
        g.body(l, l, y, c.outline)
        g.body(r, r, y, c.outline)
        for (var x = l + 1; x <= r - 1; x++) {
          var cx = x - l, w = r - l
          var col = c.base
          if (y >= T + 8 && y <= B - 2 && cx >= 3 && cx <= w - 3)
            col = cx === w - 3 || y === B - 2 ? c.bellyShade : c.belly
          else if (cx === 1) col = c.light
          else if (cx >= w - 1) col = c.shade
          g.body(x, x, y, col)
        }
      }
    },
    mouth: function(g) {
      var f = g.f, y = g.fy + 11, c = g.c, p = g.p
      if (p.mouth === "talk") {
        g.body(14 + f, 17 + f, y, c.mouth)
        g.body(15 + f, 16 + f, y + 1, c.tongue)
      } else if (p.mouth === "o" || p.mouth === "flat") {
        g.body(14 + f, 17 + f, y, c.outline)
      } else {
        g.body(13 + f, 13 + f, y, c.outline)
        g.body(14 + f, 17 + f, y + 1, c.outline)
        g.body(18 + f, 18 + f, y, c.outline)
      }
      if (p.chin) g.body(14 + f, 17 + f, y + 3, c.bellyShade)
    },
    extras: function(g) {
      var c = g.c, T = g.T, s = g.p.sway
      var lx = 16 + g.dx(T - 3)
      // Tiny lotus-leaf umbrella stem + canopy.
      for (var st = 2; st <= 5; st++) g.body(lx, lx, T - st, c.leaf)
      var cx = lx + s
      g.body(cx - 3, cx + 3, T - 7, c.leafLight)
      g.body(cx - 4, cx + 4, T - 6, c.leaf)
      g.body(cx - 3, cx - 1, T - 6, c.leafLight)
      g.body(cx + 2, cx + 2, T - 7, c.dew)
    },
    icon: [
      "...llll...",
      ".oo.l..oo.",
      "obbboobbbo",
      "obebbbbebo",
      "obebbbbebo",
      "ocbbbbbbco",
      "obboooobbo",
      "obbyyyybbo",
      "obbyyyybbo",
      "obbyyyybbo",
      ".obbbbbbo.",
      "..oooooo.."
    ],
    iconColors: { o: "outline", b: "base", e: "eye", c: "cheek", y: "belly", l: "leafLight" }
  },

  // Bao the Steamed Bun: a warm, squishy pleated bun with rising steam wisps.
  bao: {
    id: "bao",
    name: "Bao",
    portrait: "#f5e4d4",
    L: 8, R: 23, T: 13, B: 31,
    eyeRow: 6, shoulderRow: 10,
    colors: colors({
      outline: "#4d3423",
      base: "#fcf6ec", light: "#ffffff", shade: "#e6d6c3", sear: "#edd4ad",
      pleat: "#cfb89e", steam: "rgba(255, 253, 248, 0.85)", steamEdge: "#d4bea0",
      arm: "#8c6243", leg: "#8c6243", hand: "#fcf6ec", handEdge: "#dfd0bd", shoe: "#8c6243"
    }),
    body: function(g) {
      var c = g.c, T = g.T, B = g.B
      // Top twist knot of the steamed bun.
      var ko = g.dx(T)
      g.body(14 + ko, 17 + ko, T - 1, c.outline)
      for (var y = T; y <= B; y++) {
        var dy = y - T, o = g.dx(y)
        var inset = dy === 0 ? 3 : dy === 1 ? 2 : dy === 2 ? 1 : y === B - 1 ? 1 : y === B ? 2 : 0
        var l = g.L + inset + o, r = g.R - inset + o
        if (y === B) { g.body(l, r, y, c.outline); continue }
        g.body(l, l, y, c.outline)
        g.body(r, r, y, c.outline)
        for (var x = l + 1; x <= r - 1; x++) {
          var col = c.base
          if (dy === 0 && (x < 14 + o || x > 17 + o)) col = c.outline
          else if (y === B - 1) col = c.sear
          else if (x === l + 1) col = c.light
          else if (x >= r - 1) col = c.shade
          g.body(x, x, y, col)
        }
      }
      // Dough pleat creases radiating from the top knot.
      var po = g.dx(T + 2)
      g.body(15 + po, 16 + po, T, c.pleat)
      g.body(13 + po, 13 + po, T + 1, c.pleat)
      g.body(15 + po, 16 + po, T + 1, c.pleat)
      g.body(18 + po, 18 + po, T + 1, c.pleat)
      g.body(12 + po, 12 + po, T + 2, c.pleat)
      g.body(19 + po, 19 + po, T + 2, c.pleat)
    },
    mouth: function(g) {
      smile(g, g.fy + 11)
      if (g.p.chin) g.body(14 + g.f, 17 + g.f, g.fy + 13, g.c.shade)
    },
    extras: function(g) {
      var c = g.c, T = g.T, s = g.p.sway
      var sx = 15 + g.dx(T - 4)
      g.body(sx + s, sx + 1 + s, T - 4, c.steamEdge)
      g.body(sx + s, sx + s, T - 4, c.steam)
      g.body(sx + 1 - s, sx + 2 - s, T - 6, c.steamEdge)
      g.body(sx + 1 - s, sx + 1 - s, T - 6, c.steam)
    },
    icon: [
      "....ss....",
      "...oooo...",
      ".oobppboo.",
      "obpbbbbpbo",
      "obbbbbbbbo",
      "obebbbbebo",
      "obebbbbebo",
      "ocbbmmbbco",
      "obbbbbbbbo",
      "obbbbbbbbo",
      ".otttttto.",
      "..oooooo.."
    ],
    iconColors: { o: "outline", b: "base", p: "pleat", e: "eye", c: "cheek",
      m: "mouth", t: "sear", s: "steamEdge" }
  },

  // Rölanti the Ferret: dark graphite tech-garage ferret in a black leather
  // jacket with racing stripes, rectangular sunglasses and an ear circuit LED.
  rolanti: {
    id: "rolanti",
    name: "Rölanti",
    portrait: "#d5dadf",
    L: 10, R: 21, T: 11, B: 31,
    eyeRow: 5, shoulderRow: 11,
    colors: colors({
      outline: "#16181d",
      base: "#63666c", light: "#7d8188", shade: "#4b4e54", cheek: "#55585e",
      jacket: "#25282e", jacketLight: "#3b404a", jacketDark: "#181a1f",
      shirt: "#3e424a", zip: "#b8bec7", stripe: "#ede8dc",
      pcb: "#3b7a49", brass: "#c49a45", amber: "#ffb020",
      lens: "#121419", glint: "#687282", nose: "#16181d",
      arm: "#25282e", leg: "#22252a", hand: "#63666c", handEdge: "#4b4e54", shoe: "#ede8dc"
    }),
    body: function(g) {
      var c = g.c, T = g.T, B = g.B, p = g.p
      // Long dark-grey tail sweeping out with an off-white tip.
      var tx = g.L + g.dx(B - 4), ty = B - 3, tip = p.sway ? -1 : 0
      var tail = [[-1, 0, false], [-2, 1, false], [-3, 2, false], [-4, 2 + tip, true], [-5, 3 + tip, true]]
      for (var i = 0; i < tail.length; i++) {
        var sx = tx + tail[i][0], sy = ty + tail[i][1]
        g.body(sx - 1, sx + 1, sy, c.outline)
        g.body(sx, sx, sy, tail[i][2] ? c.stripe : c.base)
      }
      // Round ferret ears; viewer-left ear holds the PCB & amber indicator.
      var eo = g.dx(T - 2)
      g.body(10 + eo, 13 + eo, T - 3, c.outline)
      g.body(9 + eo, 9 + eo, T - 2, c.outline)
      g.body(10 + eo, 12 + eo, T - 2, c.pcb)
      g.body(11 + eo, 11 + eo, T - 2, c.amber)
      g.body(13 + eo, 13 + eo, T - 2, c.outline)
      g.body(9 + eo, 9 + eo, T - 1, c.outline)
      g.body(10 + eo, 12 + eo, T - 1, c.brass)
      g.body(11 + eo, 11 + eo, T - 1, c.pcb)
      g.body(18 + eo, 21 + eo, T - 3, c.outline)
      g.body(18 + eo, 18 + eo, T - 2, c.outline)
      g.body(19 + eo, 20 + eo, T - 2, c.shade)
      g.body(21 + eo, 21 + eo, T - 2, c.outline)
      g.body(19 + eo, 20 + eo, T - 1, c.shade)
      g.body(21 + eo, 21 + eo, T - 1, c.outline)
      // Head, neck and leather biker jacket.
      for (var y = T; y <= B; y++) {
        var o = g.dx(y), l = g.L + o, r = g.R + o
        if (y === T) { g.body(l + 1, r - 1, y, c.outline); continue }
        if (y === B) { g.body(l + 1, r - 1, y, c.outline); continue }
        g.body(l, l, y, c.outline)
        g.body(r, r, y, c.outline)
        if (y < T + 11) {
          for (var x = l + 1; x <= r - 1; x++)
            g.body(x, x, y, x === l + 1 ? c.light : x >= r - 1 ? c.shade : c.base)
        } else {
          for (var jx = l + 1; jx <= r - 1; jx++) {
            var cx = jx - l, w = r - l
            var col = c.jacket
            if (cx >= 4 && cx <= w - 4) col = c.shirt
            if ((y === T + 11 || y === T + 12) && (cx === 3 || cx === w - 3)) col = c.jacketLight
            if (cx === 4 && y >= T + 12) col = c.zip
            if ((y === T + 13 || y === T + 15) && cx >= 1 && cx <= 2) col = c.stripe
            if (cx === w - 1) col = c.jacketDark
            g.body(jx, jx, y, col)
          }
        }
      }
    },
    mouth: function(g) {
      var f = g.f, y = g.fy + 10, c = g.c, p = g.p
      g.body(14 + f, 17 + f, y - 1, c.light)
      g.body(14 + f, 17 + f, y, c.light)
      g.body(15 + f, 16 + f, y, c.nose)
      if (p.mouth === "talk") {
        g.body(14 + f, 17 + f, y + 1, c.outline)
        g.body(15 + f, 16 + f, y + 2, c.tongue)
      } else if (p.eyes === "happy") {
        g.body(14 + f, 16 + f, y + 1, c.outline)
        g.body(17 + f, 17 + f, y, c.outline)
      } else {
        g.body(14 + f, 17 + f, y + 1, c.outline)
      }
    },
    extras: function(g) {
      var f = g.f, fy = g.fy, c = g.c, lift = g.p.eyes === "happy" ? -1 : 0
      var sy = fy + 7 + lift
      // Rectangular dark sunglasses with lens glints.
      g.body(11 + f, 20 + f, sy, c.outline)
      g.body(11 + f, 14 + f, sy + 1, c.lens)
      g.body(17 + f, 20 + f, sy + 1, c.lens)
      g.body(11 + f, 14 + f, sy + 2, c.lens)
      g.body(17 + f, 20 + f, sy + 2, c.lens)
      g.body(12 + f, 12 + f, sy + 1, g.p.eyes === "happy" ? c.amber : c.glint)
      g.body(18 + f, 18 + f, sy + 1, c.glint)
    },
    icon: [
      ".oo....oo.",
      "opao..obbo",
      "oobbbbbboo",
      ".obbbbbbo.",
      ".oooooooo.",
      "ogllbbgllo",
      ".obbnnbbo.",
      ".obooooobo",
      "oojjssjjoo",
      "owwjsjjjjo",
      "ojjjsjjjjo",
      ".oooooooo."
    ],
    iconColors: { o: "outline", p: "pcb", a: "amber", b: "base", l: "lens",
      g: "glint", n: "nose", j: "jacket", s: "zip", w: "stripe" }
  }
}

var ids = ["rigo", "mochi", "porcini", "pip", "boba", "tofu", "nori", "ponzu", "piko", "kero", "bao", "rolanti"]

function character(id) { return characters[id] || characters.rigo }

// Draw character `id` with its top-left grid cell at (ox, oy).
function draw(ctx, unit, ox, oy, p, id) {
  var ch = character(id)
  var c = ch.colors
  var run = painter(ctx, unit, ox, oy)
  var L = ch.L, R = ch.R, B = ch.B
  var T = ch.T + p.top
  var jy = p.jump

  var g = {
    p: p, c: c, L: L, R: R, T: T, B: B,
    run: run,
    body: function(x0, x1, y, color) { run(x0, x1, y + jy, color) },
    dx: function(y) { return Math.round(p.lean * (B - y) / (B - ch.T)) }
  }

  // Ground shadow stays put while the character hops.
  if (jy < 0) run(L + 2, R - 2, B + 5, c.shadow)
  else run(L, R, B + 5, c.shadow)

  var shoulderY = T + ch.shoulderRow + p.shoulderDy
  var ls = [L + g.dx(shoulderY), shoulderY + jy]
  var rs = [R + g.dx(shoulderY), shoulderY + jy]

  if (p.behind) {
    drawArm(run, ls[0], ls[1], p.left, false, c)
    drawArm(run, rs[0], rs[1], p.right, true, c)
  }

  for (var ly = B + 1; ly <= B + 3; ly++) {
    g.body(13, 13, ly, c.leg)
    g.body(18, 18, ly, c.leg)
  }
  g.body(12, 13, B + 3, c.shoe)
  g.body(11, 13, B + 4, c.shoe)
  g.body(18, 19, B + 3, c.shoe)
  g.body(18, 20, B + 4, c.shoe)

  ch.body(g)

  // Face, carried along by the lean at eye height.
  g.f = g.dx(T + ch.eyeRow + 1) + p.fx
  g.fy = T + p.fy + ch.eyeRow - 7
  var f = g.f, fy = g.fy

  if (c.brow) {
    var browY = fy + 5 + p.brows
    g.body(12 + f, 13 + f, browY, c.brow)
    g.body(18 + f, 19 + f, browY, c.brow)
  }

  function eye(ex) {
    if (p.eyes === "closed") {
      g.body(ex, ex + 1, fy + 8, c.eye)
    } else if (p.eyes === "happy") {
      g.body(ex, ex + 1, fy + 7, c.eye)
      g.body(ex - 1, ex - 1, fy + 8, c.eye)
      g.body(ex + 2, ex + 2, fy + 8, c.eye)
    } else {
      for (var ey = fy + 7; ey <= fy + 9; ey++) g.body(ex, ex + 1, ey, c.eye)
      g.body(ex, ex, fy + 7, c.white)
    }
  }
  eye(12 + f)
  eye(18 + f)

  g.body(11 + f, 12 + f, fy + 10, c.cheek)
  g.body(19 + f, 20 + f, fy + 10, c.cheek)

  ch.mouth(g)
  ch.extras(g)

  if (!p.behind) {
    drawArm(run, ls[0], ls[1], p.left, false, c)
    drawArm(run, rs[0], rs[1], p.right, true, c)
  }
}

// The 10x12 bar icon for character `id`.
function drawIcon(ctx, unit, ox, oy, id) {
  var ch = character(id)
  var run = function(x0, x1, y, color) {
    if (x1 < x0) return
    var l = Math.round(ox + x0 * unit), r = Math.round(ox + (x1 + 1) * unit)
    var t = Math.round(oy + y * unit), b = Math.round(oy + (y + 1) * unit)
    ctx.fillStyle = color
    ctx.fillRect(l, t, r - l, b - t)
  }
  for (var y = 0; y < ch.icon.length; y++)
    for (var x = 0; x < ch.icon[y].length; x++) {
      var key = ch.iconColors[ch.icon[y][x]]
      if (key) run(x, x, y, ch.colors[key])
    }
}
