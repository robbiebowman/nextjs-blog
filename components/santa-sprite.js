/*
 * Santa, his sleigh and his reindeer, flying right, drawn once into a canvas as
 * a strip of animation frames (the reindeer gallop through the air). The sky
 * shader samples it as a texture, so the team can pass between the clouds.
 */

export const SANTA_W = 1024
export const SANTA_H = 256
export const SANTA_FRAMES = 4
// Where Rudolph's nose sits in a frame, as a fraction of its width and height
// (from the top), so the sky can light a glow round it at night
export const NOSE = { x: 0, y: 0 }

const BODY = '#7b5236'
const BELLY = '#a77a52'
const DARK = '#4a2f1f'
const ANTLER = '#d4bd96'
const HARNESS = '#2e1d14'
const GOLD = '#e0b14a'
const RED = '#c0262f'
const RED_DARK = '#8e1820'
const FUR = '#f6f1ea'
const SKIN = '#f0c3a0'
const SACK = '#8a6a44'

// A leg in two parts, hip to knee to hoof, with angles in radians from straight down
function leg(c, x, y, a1, a2, len, w) {
  const kx = x + Math.sin(a1) * len
  const ky = y + Math.cos(a1) * len
  const hx = kx + Math.sin(a2) * len * 0.95
  const hy = ky + Math.cos(a2) * len * 0.95
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.lineWidth = w
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(kx, ky)
  c.stroke()
  c.lineWidth = w * 0.7
  c.beginPath()
  c.moveTo(kx, ky)
  c.lineTo(hx, hy)
  c.stroke()
  // hoof
  c.fillStyle = '#20140d'
  c.beginPath()
  c.arc(hx, hy, w * 0.45, 0, Math.PI * 2)
  c.fill()
}

// One reindeer, centred on its body, galloping at phase p (0..1)
function reindeer(c, x, y, p, { rudolph = false, far = false } = {}) {
  const ph = p * Math.PI * 2
  c.save()
  c.translate(x, y)
  c.rotate(-0.06 + 0.05 * Math.sin(ph))
  if (far) c.globalAlpha = 1
  const shade = (col) => (far ? shadeHex(col, 0.72) : col)

  // Far legs first, behind the body
  c.strokeStyle = shade(DARK)
  leg(c, 22, 6, -1.0 + 0.5 * Math.sin(ph + 0.6), 0.6 + 0.6 * Math.sin(ph + 0.6), 15, 6)
  leg(c, -24, 4, 1.0 + 0.45 * Math.sin(ph + 0.6 + Math.PI), 1.3 + 0.5 * Math.sin(ph + 0.6 + Math.PI), 15, 7)

  // Tail
  c.fillStyle = shade(FUR)
  c.beginPath()
  c.ellipse(-36, -6, 6, 4, -0.5, 0, Math.PI * 2)
  c.fill()

  // Body, with a paler belly
  c.fillStyle = shade(BODY)
  c.beginPath()
  c.ellipse(0, 0, 36, 14, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = shade(BELLY)
  c.beginPath()
  c.ellipse(2, 7, 28, 6, 0, 0, Math.PI * 2)
  c.fill()

  // Neck up to the head
  c.fillStyle = shade(BODY)
  c.beginPath()
  c.moveTo(18, -10)
  c.quadraticCurveTo(36, -22, 44, -36)
  c.lineTo(56, -30)
  c.quadraticCurveTo(46, -14, 34, 6)
  c.closePath()
  c.fill()

  // Antlers: a swept-back beam with a few tines
  c.strokeStyle = shade(ANTLER)
  c.lineCap = 'round'
  c.lineWidth = 3.2
  for (const s of [0, 1]) {
    const ox = s * -5
    c.beginPath()
    c.moveTo(47 + ox, -40)
    c.quadraticCurveTo(40 + ox, -58, 26 + ox, -64)
    c.moveTo(42 + ox, -52)
    c.lineTo(48 + ox, -62)
    c.moveTo(35 + ox, -60)
    c.lineTo(37 + ox, -71)
    c.moveTo(29 + ox, -63)
    c.lineTo(25 + ox, -73)
    c.stroke()
  }

  // Head and muzzle, an ear
  c.fillStyle = shade(BODY)
  c.beginPath()
  c.ellipse(52, -38, 10, 7.5, 0.35, 0, Math.PI * 2)
  c.fill()
  c.beginPath()
  c.ellipse(62, -32, 7, 5, 0.45, 0, Math.PI * 2)
  c.fill()
  c.beginPath()
  c.ellipse(42, -44, 6, 2.6, -0.6, 0, Math.PI * 2)
  c.fill()
  // eye
  c.fillStyle = '#1a0f08'
  c.beginPath()
  c.arc(55, -41, 1.6, 0, Math.PI * 2)
  c.fill()
  // nose
  if (rudolph) {
    c.fillStyle = '#ff2a2a'
    c.beginPath()
    c.arc(68, -30, 4.6, 0, Math.PI * 2)
    c.fill()
  } else {
    c.fillStyle = '#26170f'
    c.beginPath()
    c.arc(67, -30, 2.6, 0, Math.PI * 2)
    c.fill()
  }

  // Harness round the chest, with a bell
  c.strokeStyle = HARNESS
  c.lineWidth = 4
  c.beginPath()
  c.moveTo(24, -12)
  c.quadraticCurveTo(30, 0, 26, 10)
  c.stroke()
  c.fillStyle = GOLD
  c.beginPath()
  c.arc(30, 2, 3, 0, Math.PI * 2)
  c.fill()

  // Near legs: front legs reaching forward, back legs kicking out behind
  c.strokeStyle = shade(DARK)
  leg(c, 24, 8, -1.15 + 0.55 * Math.sin(ph), 0.4 + 0.7 * Math.sin(ph), 16, 6.5)
  leg(c, -22, 6, 1.05 + 0.5 * Math.sin(ph + Math.PI), 1.35 + 0.55 * Math.sin(ph + Math.PI), 16, 7.5)

  c.restore()
}

function shadeHex(hex, k) {
  const n = parseInt(hex.slice(1), 16)
  const r = Math.round(((n >> 16) & 255) * k)
  const g = Math.round(((n >> 8) & 255) * k)
  const b = Math.round((n & 255) * k)
  return `rgb(${r},${g},${b})`
}

function sleigh(c, x, y, p) {
  const ph = p * Math.PI * 2
  c.save()
  c.translate(x, y + 2 * Math.sin(ph + 2.4))
  c.rotate(-0.04)

  // The sack of presents, behind Santa
  c.fillStyle = SACK
  c.beginPath()
  c.moveTo(-78, -6)
  c.quadraticCurveTo(-96, -40, -70, -62)
  c.quadraticCurveTo(-46, -72, -40, -46)
  c.quadraticCurveTo(-36, -20, -44, -6)
  c.closePath()
  c.fill()
  for (const [gx, gy, gw, gh, col] of [[-82, -74, 16, 14, '#2f7d4f'], [-64, -80, 14, 16, '#3a62b8'], [-50, -70, 12, 11, '#e6c24f']]) {
    c.fillStyle = col
    c.fillRect(gx, gy, gw, gh)
    c.fillStyle = 'rgba(255,255,255,0.75)'
    c.fillRect(gx + gw / 2 - 1.2, gy, 2.4, gh)
  }

  // Santa: coat, arms out holding the reins, beard and hat
  c.fillStyle = RED
  c.beginPath()
  c.ellipse(-10, -34, 22, 26, 0, 0, Math.PI * 2)
  c.fill()
  c.strokeStyle = RED
  c.lineCap = 'round'
  c.lineWidth = 10
  c.beginPath()
  c.moveTo(0, -42)
  c.quadraticCurveTo(18, -38, 26, -26)
  c.stroke()
  c.fillStyle = '#1d1d1d'
  c.beginPath()
  c.arc(28, -24, 5, 0, Math.PI * 2)
  c.fill()
  // belt
  c.fillStyle = '#1d1d1d'
  c.fillRect(-31, -26, 42, 6)
  c.fillStyle = GOLD
  c.fillRect(-12, -27, 8, 8)
  // face, beard
  c.fillStyle = SKIN
  c.beginPath()
  c.arc(-4, -66, 9, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = FUR
  c.beginPath()
  c.moveTo(-14, -66)
  c.quadraticCurveTo(-10, -42, 4, -44)
  c.quadraticCurveTo(10, -54, 6, -64)
  c.quadraticCurveTo(-4, -58, -14, -66)
  c.fill()
  // hat, flopping back, with its bobble
  c.fillStyle = RED
  c.beginPath()
  c.moveTo(-15, -72)
  c.quadraticCurveTo(-8, -92, 8, -76)
  c.quadraticCurveTo(-14, -86, -28, -76)
  c.closePath()
  c.fill()
  c.fillStyle = FUR
  c.beginPath()
  c.ellipse(-4, -73, 12, 4, 0, 0, Math.PI * 2)
  c.fill()
  c.beginPath()
  c.arc(-29, -75, 4.5, 0, Math.PI * 2)
  c.fill()

  // The sleigh's body: a scroll at the front, a high back
  c.fillStyle = RED_DARK
  c.beginPath()
  c.moveTo(-96, -40)
  c.quadraticCurveTo(-104, -6, -80, 6)
  c.lineTo(30, 6)
  c.quadraticCurveTo(58, 4, 58, -24)
  c.quadraticCurveTo(58, -40, 46, -38)
  c.quadraticCurveTo(38, -36, 42, -26)
  c.quadraticCurveTo(30, -18, 12, -18)
  c.lineTo(-74, -18)
  c.quadraticCurveTo(-84, -30, -84, -42)
  c.closePath()
  c.fill()
  c.fillStyle = RED
  c.beginPath()
  c.moveTo(-90, -36)
  c.quadraticCurveTo(-96, -6, -76, 0)
  c.lineTo(28, 0)
  c.quadraticCurveTo(50, -2, 52, -22)
  c.quadraticCurveTo(40, -14, 20, -12)
  c.lineTo(-76, -12)
  c.closePath()
  c.fill()
  // gold trim
  c.strokeStyle = GOLD
  c.lineWidth = 2.5
  c.beginPath()
  c.moveTo(-88, -14)
  c.quadraticCurveTo(-84, -2, -72, -4)
  c.lineTo(26, -4)
  c.quadraticCurveTo(44, -6, 48, -20)
  c.stroke()

  // Runners, curling up at the front
  c.strokeStyle = GOLD
  c.lineWidth = 3.5
  c.beginPath()
  c.moveTo(-70, 6)
  c.lineTo(-66, 18)
  c.moveTo(16, 6)
  c.lineTo(20, 18)
  c.moveTo(-92, 18)
  c.lineTo(60, 18)
  c.quadraticCurveTo(78, 18, 76, 6)
  c.quadraticCurveTo(74, -2, 66, 2)
  c.stroke()

  c.restore()
}

export function drawSanta() {
  const canvas = document.createElement('canvas')
  canvas.width = SANTA_W
  canvas.height = SANTA_H * SANTA_FRAMES
  const c = canvas.getContext('2d')

  const SLEIGH_X = 120
  const TEAM = [330, 450, 570, 690, 815] // reindeer centres, back to front; Rudolph leads
  for (let f = 0; f < SANTA_FRAMES; f++) {
    const p = f / SANTA_FRAMES
    c.save()
    c.translate(0, f * SANTA_H)
    // The team climbs gently toward the front
    const yAt = (x) => 168 - (x - SLEIGH_X) * 0.06
    const bob = (i) => 4 * Math.sin(p * Math.PI * 2 + i * 1.1)

    // Reins: from Santa's hands along the team's backs
    c.strokeStyle = HARNESS
    c.lineWidth = 2.2
    c.beginPath()
    c.moveTo(SLEIGH_X + 28, yAt(SLEIGH_X) - 24)
    for (let i = 0; i < TEAM.length; i++) c.lineTo(TEAM[i] + 22, yAt(TEAM[i]) + bob(i) - 10)
    c.stroke()
    // Traces from the sleigh's front to the team's chests
    c.lineWidth = 2.6
    c.beginPath()
    c.moveTo(SLEIGH_X + 70, yAt(SLEIGH_X) + 4)
    for (let i = 0; i < TEAM.length; i++) c.lineTo(TEAM[i] + 26, yAt(TEAM[i]) + bob(i) + 4)
    c.stroke()

    // Each place in the team is a pair: one a little behind and above the other
    for (let i = 0; i < TEAM.length; i++) {
      const rudolph = i === TEAM.length - 1
      const q = (p + i * 0.17) % 1
      if (!rudolph) reindeer(c, TEAM[i] + 14, yAt(TEAM[i]) + bob(i) - 9, (q + 0.35) % 1, { far: true })
      reindeer(c, TEAM[i], yAt(TEAM[i]) + bob(i), q, { rudolph })
      if (rudolph && f === 0) {
        // Measure where the nose lands (same transform as in reindeer())
        const a = -0.06 + 0.05 * Math.sin(q * Math.PI * 2)
        const nx = TEAM[i] + 68 * Math.cos(a) + 30 * Math.sin(a)
        const ny = yAt(TEAM[i]) + bob(i) + 68 * Math.sin(a) - 30 * Math.cos(a)
        NOSE.x = nx / SANTA_W
        NOSE.y = ny / SANTA_H
      }
    }
    sleigh(c, SLEIGH_X, yAt(SLEIGH_X), p)
    c.restore()
  }
  return canvas
}
