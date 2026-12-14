import { layout, FRAMES, clamp } from './geometry.mjs'
import { paintArt, palettes } from './illustrations.mjs'

const face = '"Noto Sans SC","Microsoft YaHei","PingFang SC","Noto Sans CJK SC","DejaVu Sans",sans-serif'
function plate(c, b, r, ink) {
  c.fillStyle = ink
  c.beginPath()
  c.roundRect(b.x, b.y, b.w, b.h, r)
  c.fill()
}

function text(c, str, x, mid, fontSize, width, color, align, weight = 500) {
  let size = fontSize
  c.textAlign = align
  c.textBaseline = 'alphabetic'
  c.font = weight + ' ' + size + 'px ' + face
  let m = c.measureText(str)
  if (m.width > width) {
    size = Math.floor((size * width) / m.width)
    c.font = weight + ' ' + size + 'px ' + face
    m = c.measureText(str)
  }
  const y = mid + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
  c.fillStyle = color
  c.fillText(str, x, y)
  return {
    fontSize: size,
    left: x - m.actualBoundingBoxLeft,
    top: y - m.actualBoundingBoxAscent,
    right: x + m.actualBoundingBoxRight,
    bottom: y + m.actualBoundingBoxDescent,
  }
}

function lowerThird(c, s, g) {
  const b = g.label,
    p = palettes[s.design],
    y = b.y + b.h / 2
  const margin = g.vertical ? 35 : 54
  const divider = b.x + b.w * 0.62
  c.save()
  c.globalAlpha = b.opacity
  c.shadowColor = '#0000005a'
  c.shadowBlur = 19
  plate(c, b, 13, '#0a1225f2')
  c.shadowBlur = 0
  c.strokeStyle = p[3] + '62'
  c.lineWidth = 1.5
  c.stroke()
  c.fillStyle = p[2]
  c.fillRect(b.x + 2, b.y + 15, 6, b.h - 30)
  c.fillStyle = p[3] + '50'
  c.fillRect(divider, b.y + 30, 2, b.h - 60)
  const title = text(
    c,
    s.title,
    b.x + margin,
    y,
    g.vertical ? 61 : 68,
    divider - b.x - margin - 18,
    '#f5f7f8',
    'left',
    700,
  )
  const value = text(
    c,
    s.value,
    b.x + b.w - margin,
    y,
    g.vertical ? 51 : 60,
    b.x + b.w - margin - divider - 18,
    p[3],
    'right',
    600,
  )
  c.restore()
  return [title, value]
}

function subtitles(c, s, g) {
  const b = g.caption,
    out = []
  if (!s.caption.length) return out
  c.save()
  c.globalAlpha = b.opacity
  plate(c, b, 10, '#fbf5eafa')
  const step = g.vertical ? 65 : 58
  const start = b.y + 17 + step * 0.5
  s.caption.forEach((str, i) => {
    out.push(
      text(c, str, b.x + b.w / 2, start + i * step, g.vertical ? 46 : 42, b.w - 68, '#111926', 'center', 600),
    )
  })
  c.restore()
  return out
}

export function paint(canvas, shot, frame, shift = 0, options = {}) {
  const g = layout(shot, clamp(Math.floor(frame), 0, FRAMES - 1), shift)
  const ctx = canvas.getContext('2d', { alpha: false })
  ctx.save()
  ctx.setTransform(canvas.width / g.w, 0, 0, canvas.height / g.h, 0, 0)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, g.w, g.h)
  if (!options.mask) paintArt(ctx, shot, g)
  const title = options.mask === 'caption' ? [] : lowerThird(ctx, shot, g)
  const lines = options.mask === 'label' ? [] : subtitles(ctx, shot, g)
  if (options.guides) {
    const b = g.caption
    if (b.opacity > 0) {
      const y = shot.side === 'bottom' ? b.y : b.y + b.h
      ctx.fillStyle = '#f85b5138'
      ctx.fillRect(0, shot.side === 'bottom' ? y : 0, g.w, shot.side === 'bottom' ? g.h - y : y)
      ctx.setLineDash([12, 10])
      ctx.lineWidth = 3
      ctx.strokeStyle = '#ff684c'
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(g.w, y)
      ctx.stroke()
    }
    if (g.label.opacity > 0) {
      ctx.lineWidth = 3
      ctx.strokeStyle = '#aefdd2'
      ctx.strokeRect(g.label.x, g.label.y, g.label.w, g.label.h)
    }
  }
  ctx.restore()
  return { label: g.label, caption: g.caption, title, lines }
}
