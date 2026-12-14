// Extracted from the platform's render command by KoroLiu and contributors.
// Modified for a local, fixed-rate sequence. See NOTICE.
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'
import { check, FRAMES, FPS } from '../geometry.mjs'
const FFMPEG = process.env.FFMPEG || 'ffmpeg'

export function loudness(file) {
  const r = spawnSync(
    FFMPEG,
    [
      '-hide_banner',
      '-nostdin',
      '-nostats',
      '-i',
      resolve(file),
      '-vn',
      '-af',
      'ebur128=peak=true',
      '-f',
      'null',
      '-',
    ],
    {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 90000,
      maxBuffer: 1 << 26,
    },
  )
  const all = [...(r.stderr || '').matchAll(/I:\s+(-?[\d.]+) LUFS/g)]
  const v = all.length ? Number(all.at(-1)[1]) : NaN
  return Number.isFinite(v) && v > -70 ? v : null
}

export function checkDuration(out, spec) {
  const r = spawnSync(
    FFMPEG,
    ['-hide_banner', '-i', resolve(out), '-map', '0:v:0', '-c', 'copy', '-f', 'null', '-'],
    { encoding: 'utf8', windowsHide: true, timeout: 90000, maxBuffer: 1 << 26 },
  )
  const t = [...(r.stderr || '').matchAll(/frame=\s*(\d+)/g)].at(-1)
  check(!r.error && r.status === 0, 'could not read the assembled track')
  if (!t) throw new Error(`量不出成片画面多长：${(r.stderr || '').slice(-300)}`)
  const 秒 = Number(t[1]) / spec.fps
  if (秒 < spec.seconds - 2 / spec.fps)
    throw new Error(
      `成片画面只有 ${秒.toFixed(2)} 秒，说好 ${spec.seconds} 秒：转场把总长吃掉了，配音会和画面错开`,
    )
}

// The captions already exist in each verified clip. Reuse the platform loudness
// target and limiter, with a frame-locked trim to avoid accumulating AAC padding.
export function assemble(clips, destination) {
  check(Array.isArray(clips) && clips.length >= 1 && clips.length <= 24, 'expected 1–24 local clips')
  const duration = FRAMES / FPS
  const levels = clips.map(loudness)
  check(
    levels.every((v) => v !== null),
    'missing audio track',
  )
  const stages = clips.flatMap((file, i) => {
    const delta = -14.5 - levels[i]
    const gain = Math.abs(delta) >= 0.3 ? delta : 0
    return [
      '[' + i + ':v]trim=end_frame=' + FRAMES + ',setpts=PTS-STARTPTS,setsar=1[v' + i + ']',
      '[' +
        i +
        ':a]aresample=48000,volume=' +
        gain.toFixed(1) +
        'dB,alimiter=limit=0.84:level=0:latency=1,apad,atrim=end=' +
        duration +
        ',asetpts=PTS-STARTPTS[a' +
        i +
        ']',
    ]
  })
  stages.push(
    clips.map((_, i) => '[v' + i + '][a' + i + ']').join('') + 'concat=n=' + clips.length + ':v=1:a=1[v][a]',
  )
  const args = [
    '-hide_banner',
    '-loglevel',
    'error',
    '-nostdin',
    '-y',
    ...clips.flatMap((c) => ['-i', resolve(c)]),
    '-filter_complex_threads',
    '3',
    '-filter_complex',
    stages.join(';'),
    '-map',
    '[v]',
    '-map',
    '[a]',
    '-c:v',
    'libx264',
    '-crf',
    '18',
    '-preset',
    'veryfast',
    '-threads',
    '4',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    '-metadata',
    'comment=Generated with Video RSI Harness',
    resolve(destination),
  ]
  const result = spawnSync(FFMPEG, args, { encoding: 'utf8', windowsHide: true, timeout: 240000 })
  check(result.status === 0, result.error?.message || result.stderr?.slice(-700) || 'assembly failed')
  checkDuration(destination, { fps: FPS, seconds: clips.length * duration })
  return { inputLufs: levels, outputLufs: loudness(destination) }
}
