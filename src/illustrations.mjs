// Four original, seekable illustrations. Every coordinate is a function of frame time.
const TAU = Math.PI * 2
const { sin, cos, exp, abs, pow } = Math
export const palettes = {
  eclipse: ['#070c18', '#19344b', '#ffae5b', '#ffdfa7', '01 / ORBIT'],
  tide: ['#05121f', '#0c5965', '#73edd7', '#c1fff5', '02 / TIDES'],
  signal: ['#130d26', '#423568', '#deabff', '#ffe1ef', '03 / SIGNAL'],
  ridge: ['#100e22', '#6d3847', '#ff885f', '#ffdea8', '04 / RELIEF'],
}
function rng(seed = 127) {
  let state = seed
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}
function disk(c, x, y, r, color) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, TAU)
  c.fill()
}
function line(c, x, y, u, v, color, width = 1) {
  c.strokeStyle = color
  c.lineWidth = width
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(u, v)
  c.stroke()
}
function glow(c, x, y, r, stops) {
  const grad = c.createRadialGradient(x, y, 0, x, y, r)
  for (const [offset, ink] of stops) grad.addColorStop(offset, ink)
  c.fillStyle = grad
  c.fillRect(x - r, y - r, r * 2, r * 2)
}
function ring(c, x, y, r, ink, width = 1, start = 0, end = TAU) {
  c.strokeStyle = ink
  c.lineWidth = width
  c.beginPath()
  c.arc(x, y, r, start, end)
  c.stroke()
}
function sky(c, w, h, cy, t, p, stars) {
  c.fillStyle = p[0]
  c.fillRect(0, 0, w, h)
  glow(c, w * 0.5, cy, w * 0.8, [
    [0, p[1] + 'cc'],
    [0.45, p[1] + '48'],
    [1, p[0] + '00'],
  ])
  if (!stars) return
  const rand = rng()
  for (let i = 0; i < 450; i++) {
    const x = rand() * w,
      y = rand() * h,
      d = rand(),
      b = 0.24 + 0.59 * (0.5 + 0.5 * sin(i + 1.4 * t))
    c.globalAlpha = b
    disk(c, (x + 16 * t * d) % w, y, 0.45 + 1.65 * d * d, i % 7 ? '#c4dfff' : '#ffe3ae')
    if (i % 59 === 0) {
      line(c, x + 16 * t * d - 9, y, x + 16 * t * d + 9, y, '#ffffff94', 1)
      line(c, x + 16 * t * d, y - 9, x + 16 * t * d, y + 9, '#ffffff94', 1)
    }
  }
  c.globalAlpha = 1
}
function eclipse(c, w, h, cx, cy, t, p, vertical) {
  const r = vertical ? 288 : 206
  const x = cx + Math.sin(t * 0.76) * r * 0.09,
    y = cy - r * 0.07
  const R = r * (0.96 + (0.035 * t) / 5)
  const random = rng(100)
  c.save()
  c.translate(x, y)
  c.rotate(-0.22)
  for (const k of [1.75, 2.2, 2.9]) {
    c.strokeStyle = '#a3d9f22d'
    c.lineWidth = 1.1
    c.beginPath()
    c.ellipse(0, 0, k * r * 1.6, 0.42 * k * r, 0, 0, TAU)
    c.stroke()
  }
  for (let i = 0; i < 120; i++) {
    const a = (TAU * i) / 120 + t * 0.025
    const rad = 1.38 * r
    const len = i % 10 ? 4 : 16
    line(
      c,
      cos(a) * rad,
      sin(a) * rad,
      cos(a) * (rad + len),
      sin(a) * (rad + len),
      i % 10 ? '#a7f2ff40' : '#a7f2ff9d',
      1.5,
    )
  }
  c.restore()
  glow(c, x, y, R * 2.65, [
    [0, '#ffde9b'],
    [0.37, '#ff9030b8'],
    [0.42, '#e3752140'],
    [0.7, '#bb560d11'],
    [1, '#68200000'],
  ])
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 610; i++) {
    const a = (i / 610) * TAU
    const ripples = 0.6 + 0.23 * sin(a * 5 + t) + 0.14 * cos(a * 11 - t * 2) + 0.18 * sin(a * 21 + t)
    const length = R * (1 + random() * 0.58 * ripples)
    const a2 = a + 0.045 * sin(a * 14 + t)
    line(
      c,
      x + R * 0.9 * cos(a),
      y + R * 0.9 * sin(a),
      x + length * cos(a2),
      y + length * sin(a2),
      '#ff9a341c',
      1.8,
    )
  }
  c.restore()
  const sun = c.createRadialGradient(x, y, R * 0.12, x, y, R)
  sun.addColorStop(0, '#dc592b')
  sun.addColorStop(0.88, '#ff9235')
  sun.addColorStop(0.99, '#ffe59b')
  sun.addColorStop(1, '#fff6d3')
  disk(c, x, y, R, sun)
  c.save()
  c.beginPath()
  c.arc(x, y, R, 0, TAU)
  c.clip()
  for (let i = 0; i < 120; i++) {
    const r0 = random() * R
    ring(c, x + R * 0.16 * sin(i + t), y + r0, r0 * 0.83, '#fff1ac40', 1 + random() * 3, i, i + 1.2)
  }
  c.restore()
  const dx = R * (-0.67 + (1.25 * t) / 5),
    dy = R * (0.04 - (0.1 * t) / 5)
  const m = c.createRadialGradient(x + dx + R * 0.47, y + dy - R * 0.63, 0, x + dx, y + dy, R * 1.04)
  m.addColorStop(0, '#1e3140')
  m.addColorStop(0.76, '#070d17')
  m.addColorStop(0.975, '#0a0e19')
  m.addColorStop(1, '#42617d')
  disk(c, x + dx, y + dy, R * 0.975, m)
  ring(c, x + dx, y + dy, R * 0.975, '#ffe5b79c', 1.5)
  const a = Math.acos(Math.max(-1, Math.min(1, dx / 2 / R)))
  const fx = x + R * cos(a),
    fy = y - R * sin(a)
  glow(c, fx, fy, 68 + 40 * exp(-pow(t - 2.66, 2) * 4), [
    [0, '#fffce9'],
    [0.07, '#fff6d3ed'],
    [0.25, '#ffbc5896'],
    [1, '#eb8c2a00'],
  ])
  line(c, fx - 74, fy, fx + 74, fy, '#ffebbc88', 1)
  const phase = t * 0.48 - 2.64
  const sx = cx + cos(phase) * r * 2.42,
    sy = cy + sin(phase) * r * 0.78 - cos(phase) * r * 0.35
  glow(c, sx, sy, 26, [
    [0, '#95cce8aa'],
    [1, '#77d3f900'],
  ])
  disk(c, sx, sy, 4, '#c9f6ff')
}

function tide(c, w, h, cx, cy, t, p, v) {
  const y0 = cy - (v ? 45 : 26)
  const amplitude = v ? 180 : 148
  glow(c, cx, y0 - 55, 300, [
    [0, '#8ceccf68'],
    [1, '#59dcff00'],
  ])
  for (let i = 0; i < 6; i++) ring(c, cx, y0, 100 + i * 54, '#73f8dc21', 1.2)
  const wave = (u, i) =>
    y0 +
    amplitude *
      (0.52 * sin(u * TAU * 1.3 - t * 1.2 + i * 0.075) +
        0.25 * sin(u * TAU * 2.2 - t * 0.82 + i * 0.16) +
        0.15 * sin(u * TAU * 3.4 - t * 1.4 + i * 0.08)) +
    (i - 12) * (v ? 13 : 8)
  for (let i = 0; i < 48; i++) {
    c.beginPath()
    for (let x = -8; x <= w + 8; x += 6) {
      const y = wave(x / w, i)
      if (x === -8) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    c.strokeStyle = i === 14 ? '#d5fff9' : i % 6 === 0 ? '#59d9c1af' : '#55ddc973'
    c.lineWidth = i === 14 ? 4 : i % 6 === 0 ? 2 : 1
    c.stroke()
    c.lineTo(w, h)
    c.lineTo(0, h)
    c.closePath()
    c.fillStyle = i < 15 ? '#46cec50a' : '#0315290f'
    c.fill()
  }
  for (let i = 0; i < 8; i++) {
    const x = w * ((i * 0.166 + t * 0.09) % 1)
    const y = wave(x / w, 14)
    glow(c, x, y, 22, [
      [0, '#adfff4e6'],
      [1, '#21bba600'],
    ])
    disk(c, x, y, 4.2, '#edfffc')
  }
  line(c, 0, y0, w, y0, '#a7f9f366', 1.8)
}
function signal(c, w, h, cx, cy, t, p, v) {
  const amp = v ? 266 : 211
  for (let i = -10; i <= 10; i++) {
    line(c, cx + i * 80, cy - amp * 1.3, cx + i * 80, cy + amp * 1.3, '#cbb4fa1c')
    if (i % 2 === 0) line(c, 0, cy + (amp * i) / 8, w, cy + (amp * i) / 8, '#cbb4fa16')
  }
  const wave = (u, j) => {
    const base = exp(-pow((u - 0.5) * 3.75, 2))
    return (
      amp *
      base *
      (0.64 * sin(u * TAU * 3.0 - 4.0 * t + j * 0.11) +
        0.27 * cos(u * TAU * 6.3 - t * 1.86 - j * 0.09) +
        0.1 * sin(u * TAU * 12 + t * 8))
    )
  }
  for (let j = 39; j >= 0; j--) {
    c.beginPath()
    for (let x = 0; x <= w; x += 4) {
      const y = cy + wave(x / w, j)
      if (!x) c.moveTo(x, y)
      else c.lineTo(x, y)
    }
    c.strokeStyle = j === 0 ? '#ffe8fa' : j % 6 === 0 ? '#c393fb88' : '#b297fa3c'
    c.lineWidth = j === 0 ? 4 : 1.1
    c.stroke()
  }
  line(c, 0, cy, w, cy, '#ffe3975b', 2)
  const sx = w * (0.13 + 0.74 * (t / 5))
  const sy = cy + wave(sx / w, 0)
  line(c, sx, cy - amp * 1.36, sx, cy + amp * 1.36, '#f4c77a65', 2)
  glow(c, sx, sy, 48, [
    [0, '#ffe3a7'],
    [0.2, '#ffd982aa'],
    [1, '#f9a88800'],
  ])
  disk(c, sx, sy, 7, '#fffbe8')
  ring(c, sx, sy, 15, '#f6cf80', 2)
}
function ridge(c, w, h, cx, cy, t, p, v) {
  const scale = v ? 1.45 : 1
  const sunY = cy - scale * (44 + 7 * t)
  const sunX = cx + w * 0.125
  glow(c, sunX, sunY, 530 * scale, [
    [0, '#ffb05ba8'],
    [0.33, '#dd685a64'],
    [1, '#ad303000'],
  ])
  disk(c, sunX, sunY, 116 * scale, '#ffdc9a')
  for (let j = 0; j < 10; j++) ring(c, sunX, sunY, scale * (150 + j * 18), '#ffd3a62e', 1)
  const colors = ['#ce6d55', '#ad5048', '#803947', '#5e2a41', '#42223b', '#271831', '#15112a']
  for (let i = 0; i < 7; i++) {
    const y = (x) => {
      const u = x / w + 0.006 * t * (i + 1)
      const k = i * 1.9
      return (
        cy +
        scale *
          (i * 42 -
            48 -
            109 * abs(sin(4.1 * u + k)) +
            41 * sin(12 * u + k) +
            23 * cos(22 * u + 3 * k) +
            8 * sin(68 * u + k) +
            4 * cos(u * 165))
      )
    }
    c.beginPath()
    c.moveTo(0, h)
    for (let x = 0; x <= w + 6; x += 4) c.lineTo(x, y(x))
    c.lineTo(w, h)
    c.closePath()
    c.fillStyle = colors[i]
    c.fill()
    c.save()
    c.clip()
    for (let n = 0; n < 8; n++) {
      c.beginPath()
      for (let x = -4; x <= w + 8; x += 6) {
        const yy = y(x + 5 * n) + (n * 9 + 2) * scale
        if (x === -4) c.moveTo(x, yy)
        else c.lineTo(x, yy)
      }
      c.strokeStyle = n === 0 ? '#ffce8c77' : '#ffb6801e'
      c.lineWidth = n === 0 ? 1.7 : 1
      c.stroke()
    }
    c.restore()
  }
  const rand = rng(82)
  for (let i = 0; i < 85; i++)
    disk(c, (rand() * w + 11 * t) % w, cy + rand() * h * 0.48, rand() * 1.9 + 0.4, '#ffd6a04d')
}
const art = { eclipse, tide, signal, ridge }

export function paintArt(c, shot, geometry) {
  const { w, h, t, vertical } = geometry
  const p = palettes[shot.design],
    cx = w / 2
  const center = vertical ? 0.36 : 0.32
  const cy = h * (shot.anchor === 'top' ? 1 - center : center)
  sky(c, w, h, cy, t, p, shot.design === 'eclipse' || shot.design === 'ridge')
  art[shot.design](c, w, h, cx, cy, t, p, vertical)
  const shade = c.createLinearGradient(0, 0, 0, h)
  shade.addColorStop(0, p[0] + '89')
  shade.addColorStop(0.22, p[0] + '00')
  shade.addColorStop(0.76, p[0] + '00')
  shade.addColorStop(1, p[0] + 'cd')
  c.fillStyle = shade
  c.fillRect(0, 0, w, h)
  const edge = vertical ? 51 : 70
  c.fillStyle = p[3]
  c.font = '500 23px "Bahnschrift", "DejaVu Sans", sans-serif'
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  c.fillText(p[4], edge, 34)
  c.textAlign = 'right'
  c.fillText('T  +  ' + t.toFixed(2).padStart(5, '0'), w - edge, 34)
  const span = vertical ? 200 : 326,
    left = cx - span / 2
  for (let n = 0; n <= 40; n++) {
    const x = left + (span * n) / 40
    line(c, x, 31, x, n % 5 ? 37 : 43, n / 40 <= t / 5 ? p[3] : '#dbe9eb54', 2)
  }
}
