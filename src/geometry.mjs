// Logical pixels keep a 1080-unit short side in both aspect ratios.
export const FPS = 30
export const FRAMES = 5 * FPS
export const SAFE_GAP = 16
export const MAX_MOVE = 420
export const SIDES = ['bottom', 'top']
export const DESIGNS = ['eclipse', 'tide', 'signal', 'ridge']
export const clamp = (v, min, max) => Math.max(min, Math.min(max, v))
export const smooth = (x) => {
  const a = clamp(x, 0, 1)
  return a * a * (3 - 2 * a)
}
const integer = (v, low, high) => Number.isInteger(v) && v >= low && v <= high

export function check(ok, message) {
  if (!ok) throw new Error(message)
}

export function dimensions(ratio) {
  check(['16:9', '9:16'].includes(ratio), 'ratio must be 16:9 or 9:16')
  return ratio === '16:9' ? { w: 1920, h: 1080 } : { w: 1080, h: 1920 }
}

function text(s, max) {
  return typeof s === 'string' && !!s.trim() && [...s].length <= max && !/[\u0000-\u001f\u007f]/.test(s)
}

export function validate(shot) {
  check(shot && typeof shot === 'object' && !Array.isArray(shot), 'expected a shot object')
  const allowed = [
    'id',
    'design',
    'ratio',
    'title',
    'value',
    'caption',
    'side',
    'anchor',
    'inset',
    'lift',
    'drift',
    'labelTime',
    'captionTime',
  ]
  check(
    Object.keys(shot).every((k) => allowed.includes(k)),
    'unknown shot field',
  )
  check(typeof shot.id === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(shot.id), 'invalid shot id')
  dimensions(shot.ratio)
  check(DESIGNS.includes(shot.design), 'unknown illustration')
  check(text(shot.title, 12) && text(shot.value, 12), 'title and value need 1–12 characters')
  check(
    Array.isArray(shot.caption) && shot.caption.length <= 2 && shot.caption.every((s) => text(s, 22)),
    'expected up to two caption lines of 1–22 characters',
  )
  check(SIDES.includes(shot.side) && SIDES.includes(shot.anchor), 'invalid edge')
  check(
    integer(shot.inset, 85, 640) && integer(shot.lift, 0, 260) && integer(shot.drift, 0, 56),
    'layout out of range',
  )
  for (const span of [shot.labelTime, shot.captionTime]) {
    check(
      Array.isArray(span) &&
        span.length === 2 &&
        integer(span[0], 0, FRAMES - 1) &&
        integer(span[1], 1, FRAMES) &&
        span[1] - span[0] >= 24,
      'invalid visibility interval',
    )
  }
  return shot
}

// [from, to) uses the same convention for detection and painting.
function opacity([from, to], f) {
  if (f < from || f >= to) return 0
  return Math.min(smooth((f - from + 1) / 7), smooth((to - f) / 7))
}

export function layout(shot, frame, shift = 0) {
  const { w, h } = dimensions(shot.ratio)
  const vertical = h > w
  const dir = shot.anchor === 'bottom' ? -1 : 1
  const t = frame / FPS
  const entrance = (frame - shot.labelTime[0]) / FPS
  const offset = Math.round(
    shot.drift * (0.48 + 0.52 * Math.cos(entrance * 3.3)) * Math.exp(-Math.max(0, entrance) * 0.36),
  )
  const labelH = vertical ? 146 : 128
  const labelW = vertical ? 920 : 1336
  const y = (dir === -1 ? h - shot.inset - labelH : shot.inset) - dir * offset + shift
  const label = { x: (w - labelW) / 2, y, w: labelW, h: labelH, opacity: opacity(shot.labelTime, frame) }
  const lines = shot.caption.length
  const capH = lines ? lines * (vertical ? 65 : 58) + 34 : 0
  const capW = vertical ? 960 : 1480
  const capY =
    shot.side === 'bottom' ? h - (vertical ? 200 : 58) - capH - shot.lift : (vertical ? 135 : 84) + shot.lift
  const caption = {
    x: (w - capW) / 2,
    y: capY,
    w: capW,
    h: capH,
    opacity: lines ? opacity(shot.captionTime, frame) : 0,
  }
  return { w, h, t, vertical, label, caption }
}

export function inspect(shot, shift = 0) {
  validate(shot)
  check(integer(shift, -MAX_MOVE, MAX_MOVE), 'invalid translation')
  let gap = Infinity,
    overlapFrames = 0,
    tightFrames = 0,
    outside = 0,
    activeFrames = 0,
    worst = null
  for (let f = 0; f < FRAMES; f++) {
    const { label: a, caption: b, h } = layout(shot, f, shift)
    if (a.opacity <= 0) continue
    if (a.y < 54 || a.y + a.h > h - 48) outside++
    if (b.opacity <= 0 || a.x + a.w <= b.x || b.x + b.w <= a.x) continue
    activeFrames++
    const d = shot.side === 'bottom' ? b.y - (a.y + a.h) : a.y - (b.y + b.h)
    if (d < gap) {
      gap = d
      worst = f
    }
    if (d < 0 && a.y < b.y + b.h && a.y + a.h > b.y) overlapFrames++
    if (d < SAFE_GAP) tightFrames++
  }
  return {
    gap: Number.isFinite(gap) ? gap : null,
    worst,
    overlapFrames,
    tightFrames,
    activeFrames,
    outside,
    safe: !outside && !tightFrames,
  }
}

export function direction(shot) {
  return shot.side === 'bottom' ? -1 : 1
}
export function fixable(shot, report) {
  return report.gap !== null && report.gap < SAFE_GAP && !report.outside && shot.side === shot.anchor
}

export function fixedRule(shot) {
  const r = inspect(shot)
  const shift = fixable(shot, r) ? direction(shot) * (SAFE_GAP - r.gap) : 0
  return Math.abs(shift) <= MAX_MOVE && inspect(shot, shift).safe ? shift : 0
}
