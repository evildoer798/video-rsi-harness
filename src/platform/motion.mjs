// Adapted from the short-video platform by KoroLiu and contributors.
// Modified for standalone use by the Video RSI Harness contributors. See NOTICE.
import { spawnSync } from 'node:child_process'

const FFMPEG = process.env.FFMPEG || 'ffmpeg'

export function 评多帧动态(frames, { 最小明暗差 = 18, 最小标准差 = 4, 最小帧差 = 0.6 } = {}) {
  if (!Array.isArray(frames) || frames.length < 2) {
    return {
      ok: false,
      空白: true,
      静止: true,
      原因: '抽不到至少 2 帧画面，视频可能损坏或时长为 0',
      最大明暗差: 0,
      最大标准差: 0,
      最大帧差: 0,
    }
  }
  let 最大明暗差 = 0
  let 最大标准差 = 0
  for (const buf of frames) {
    if (!buf?.length) continue
    let min = 255
    let max = 0
    let sum = 0
    for (let i = 0; i < buf.length; i++) {
      const v = buf[i]
      if (v < min) min = v
      if (v > max) max = v
      sum += v
    }
    const mean = sum / buf.length
    let sq = 0
    for (let i = 0; i < buf.length; i++) {
      const d = buf[i] - mean
      sq += d * d
    }
    const std = Math.sqrt(sq / buf.length)
    if (max - min > 最大明暗差) 最大明暗差 = max - min
    if (std > 最大标准差) 最大标准差 = std
  }
  let 最大帧差 = 0
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1]
    const b = frames[i]
    const len = Math.min(a.length, b.length)
    if (!len) continue
    let diff = 0
    for (let j = 0; j < len; j++) diff += Math.abs(a[j] - b[j])
    const mad = diff / len
    if (mad > 最大帧差) 最大帧差 = mad
  }
  const 空白 = 最大明暗差 < 最小明暗差 || 最大标准差 < 最小标准差
  const 静止 = 最大帧差 < 最小帧差
  const 原因们 = []
  if (空白) 原因们.push(`画面几乎纯色/空白（明暗差 ${最大明暗差.toFixed(1)}，标准差 ${最大标准差.toFixed(1)}）`)
  if (静止) 原因们.push(`整段视频几乎静止（相邻抽样帧平均像素差仅 ${最大帧差.toFixed(2)}，低于 ${最小帧差}）`)
  return {
    ok: !空白 && !静止,
    空白,
    静止,
    原因: 原因们.join('；'),
    最大明暗差: Number(最大明暗差.toFixed(1)),
    最大标准差: Number(最大标准差.toFixed(2)),
    最大帧差: Number(最大帧差.toFixed(2)),
  }
}

/** 两帧等长灰度缓冲的平均像素绝对差（0～255）。 */
export function 算帧差(a, b) {
  const len = Math.min(a?.length ?? 0, b?.length ?? 0)
  if (!len) return 0
  let diff = 0
  for (let i = 0; i < len; i++) diff += Math.abs(a[i] - b[i])
  return diff / len
}

/**
 * 纯函数：判断抽样帧尾部（已避开结尾 0.3s 淡出）是否落定并停留至少 至少停秒 秒。
 * 落定最大帧差初值 1.5：允许带微弱呼吸/氛围光尘的画风通过，同时拦住一直大幅变动到结尾的画面。
 */
export function 评落定停留(frames, { fps = 4, 至少停秒 = 1.0, 最大帧差 = 1.5 } = {}) {
  if (!Array.isArray(frames) || frames.length < 2) {
    return { ok: false, 停秒: 0, 尾最大帧差: 0, 原因: '抽帧不足，无法判断落定后是否停够 1 秒' }
  }
  let steps = 0
  let 尾最大帧差 = 0
  for (let i = frames.length - 1; i >= 1; i--) {
    const mad = 算帧差(frames[i - 1], frames[i])
    if (mad <= 最大帧差) {
      steps++
      if (mad > 尾最大帧差) 尾最大帧差 = mad
    } else {
      break
    }
  }
  const 停秒 = Number((steps / fps).toFixed(2))
  const ok = steps / fps >= 至少停秒 - 1e-6
  return {
    ok,
    停秒,
    尾最大帧差: Number(尾最大帧差.toFixed(2)),
    原因: ok ? '' : `落定后停住不足 ${至少停秒} 秒（有效结尾仅稳定 ${停秒} 秒，相邻帧差需 ≤ ${最大帧差}）`,
  }
}

/**
 * 纯函数：裁掉首尾淡入淡出窗口（原平台首尾各 0.25s ≈ 8 帧）。
 * ffmpeg `-vf fps=N` 第 i 帧（0-based）的时间戳约为 i / fps，按 i / fps 与 避边秒=0.35 裁剪，
 * 彻底排除 0s、0.25s 淡入帧和 4.75s 淡出帧，防止纯静止视频靠首尾淡入淡出混过动态检查。
 */
export function 裁淡入淡出(frames, { fps = 4, 秒数 = 5, 避边秒 = 0.35 } = {}) {
  if (!Array.isArray(frames) || frames.length < 2) return frames ?? []
  const valid = frames.filter((_, i) => {
    const t = i / fps
    return t >= 避边秒 - 1e-6 && t <= 秒数 - 避边秒 + 1e-6
  })
  return valid.length >= 2 ? valid : frames
}

/**
 * 用 ffmpeg 抽缩略灰度图验证非空且真有动画。
 * - 默认（旧调用兼容）：从 15%、50%、85% 时刻各抽一帧；
 * - opts.查落定 为真（v2 5 秒检查）：单次 ffmpeg 按 fps=4 抽全段帧，丢弃首尾 0.35 秒淡入淡出，同时评动态和落定停留 ≥ 1 秒。
 */
export function 量视频动态(mp4, 秒数 = 3, opts = {}) {
  const W = 160
  const H = 90
  const size = W * H
  if (opts.查落定) {
    const fps = opts.抽帧率 ?? 4
    const r = spawnSync(
      FFMPEG,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        mp4,
        '-vf',
        `fps=${fps},scale=${W}:${H},format=gray`,
        '-f',
        'rawvideo',
        '-',
      ],
      { maxBuffer: size * Math.max(40, Math.ceil(秒数 * fps) + 10) },
    )
    const all = []
    if (r.status === 0 && r.stdout && r.stdout.length >= size) {
      const count = Math.floor(r.stdout.length / size)
      for (let i = 0; i < count; i++) {
        all.push(new Uint8Array(r.stdout.buffer, r.stdout.byteOffset + i * size, size))
      }
    }
    const frames = 裁淡入淡出(all, { fps, 秒数, 避边秒: opts.避边秒 ?? 0.35 })
    const 动态 = 评多帧动态(frames, opts)
    const 落定 = 评落定停留(frames, { fps, 至少停秒: opts.至少停秒 ?? 1.0, 最大帧差: opts.落定最大帧差 ?? 1.5 })
    return { ...动态, 落定 }
  }
  const times = [0.15, 0.5, 0.85].map((p) => Math.max(0.05, Number((秒数 * p).toFixed(2))))
  const frames = []
  for (const t of times) {
    const r = spawnSync(
      FFMPEG,
      [
        '-hide_banner',
        '-loglevel',
        'error',
        '-ss',
        String(t),
        '-i',
        mp4,
        '-frames:v',
        '1',
        '-vf',
        `scale=${W}:${H},format=gray`,
        '-f',
        'rawvideo',
        '-',
      ],
      { maxBuffer: size * 4 },
    )
    if (r.status === 0 && r.stdout && r.stdout.length >= size) {
      frames.push(new Uint8Array(r.stdout.buffer, r.stdout.byteOffset, size))
    }
  }
  return 评多帧动态(frames, opts)
}
