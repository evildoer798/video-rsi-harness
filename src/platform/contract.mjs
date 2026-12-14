// Adapted from the platform's shot types and caption timing by KoroLiu and contributors.
// Modified for a headless renderer with explicit frame windows. See NOTICE.
import { dimensions, FRAMES, FPS } from '../geometry.mjs'
import { 判细, 合并 } from './layout.mjs'

export function safeArea(ratio) {
  const { w: W, h: H } = dimensions(ratio)
  return ratio === '9:16'
    ? { x0: 80, x1: W - 80, y0: 150, y1: 1520, 字幕顶: 1550, 图形底: 1680 }
    : { x0: 110, x1: W - 110, y0: 130, y1: H - 210, 字幕顶: H - 190, 图形底: H - 80 }
}

export function captionWindows(lines, fps = FPS, total = FRAMES) {
  return lines.map((line, i) => {
    if (
      !Number.isFinite(line.start) ||
      !Number.isFinite(line.end) ||
      line.start < 0 ||
      line.end <= line.start ||
      line.end * fps > total ||
      line.end > lines[i + 1]?.start
    )
      throw Error('invalid subtitle timing')
    const until = Math.min(lines[i + 1]?.start ?? line.end + 0.3, line.end + 0.35)
    const from = Math.round(line.start * fps)
    const to = Math.min(total, Math.max(from + 1, Math.round(until * fps)))
    if (from >= to) throw Error('caption has no visible frame')
    return [from, to]
  })
}

// Preserve the original bottom-only checker as a separate reference. For the dynamic
// check, reflect top captions and use the actual occupied edge instead of a fixed band.
export function screenReport(shot, frames, dynamic = true) {
  const { w: W, h: H } = dimensions(shot.ratio)
  const measures = frames.map(({ label: a, caption: b, frame }) => {
    const reflected = dynamic && shot.side === 'top'
    const safety = safeArea(shot.ratio)
    if (dynamic) {
      safety.字幕顶 = b.opacity > 0 ? (reflected ? H - b.y - b.h : b.y) : H
      safety.y0 = 54
    }
    const y = reflected ? H - a.y - a.h : a.y
    return {
      帧: frame,
      W,
      H,
      安全: safety,
      图形: [],
      字: [
        {
          字: shot.title,
          框: [[a.x, y, a.w, a.h]],
          字号: 56,
          透明: a.opacity,
          点: 0,
          盖: null,
          垫: null,
        },
      ],
    }
  })
  const issues = 判细(measures, {}, {}, FPS)
  return { issues: 合并(issues, {}, FPS), intrusionFrames: issues.filter((x) => x.类 === '进字幕区').length }
}
