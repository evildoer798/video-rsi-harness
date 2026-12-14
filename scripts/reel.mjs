// Recompose four verified comparisons into a 20-second local screening reel.
// Font stays on the rendering machine, the video contains only rendered pixels.
import { existsSync, readFileSync, mkdirSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { resolve, join } from 'node:path'
import { parseArgs } from 'node:util'
import { check } from '../src/geometry.mjs'
import { cases } from '../bench/cases.mjs'
import { verifyMovie } from './media.mjs'
const { values } = parseArgs({
  options: {
    dir: { type: 'string', default: 'out/verification' },
    out: { type: 'string', default: 'out/reel.mp4' },
  },
})
const font = process.env.CJK_FONT
check(font && existsSync(font), 'Set CJK_FONT to a local Simplified Chinese font file.')
const fontfile = resolve(font).replaceAll('\\', '/').replace(':', '\\:')
check(!fontfile.includes("'"), 'Use a font path without apostrophes.')
const dir = resolve(values.dir),
  target = resolve(values.out)
mkdirSync(resolve(target, '..'), { recursive: true })
const data = JSON.parse(readFileSync(join(dir, 'media.json'), 'utf8'))
check(data.complete, 'verify videos before composing')
const order = ['arc', 'shore', 'carrier', 'soft-light']
const args = ['-nostdin', '-y', '-hide_banner', '-loglevel', 'error']
const graph = []
const text = (str, x, y, sz, color = 'eaf0ed') =>
  "drawtext=fontfile='" +
  fontfile +
  "':text='" +
  str +
  "':expansion=none:x=" +
  x +
  ':y=' +
  y +
  ':fontsize=' +
  sz +
  ':fontcolor=0x' +
  color +
  ':bordercolor=0x' +
  color +
  ':borderw=' +
  (sz > 40 ? 2 : 1)
const rect = (x, y, w, h, color) =>
  'drawbox=x=' + x + ':y=' + y + ':w=' + w + ':h=' + h + ':c=0x' + color + ':t=fill'
for (const [i, id] of order.entries()) {
  const a = data.assignments.find((x) => x.id === id)
  const shot = cases.find((x) => x.id === id)
  const raw = data.files.find((x) => x.name === a.baseline)
  const result = data.files.find((x) => x.name === a.automatic)
  const portrait = shot.ratio === '9:16'
  for (const k of ['baseline', 'automatic']) {
    check(/^[a-z0-9-]+\.mp4$/.test(a[k]), 'invalid source')
    args.push('-i', join(dir, a[k]))
  }
  const width = portrait ? 414 : 896,
    height = portrait ? 736 : 504,
    y = portrait ? 176 : 268
  const left = portrait ? 510 : 48,
    right = portrait ? 996 : 976
  const titleY = portrait ? 44 : 78,
    labelY = y - 62
  const move =
    result.shift === 0
      ? '原稿合格，保持原位'
      : (result.shift < 0 ? '整体上移 ' : '整体下移 ') + Math.abs(result.shift) + ' px'
  const headline = [
    '数值说明被字幕盖住了',
    '换成竖屏，还能让出字幕区吗？',
    '字幕换到顶部，修正方向也跟着变',
    '安全的原稿，保持原样',
  ][i]
  const small = 'VIDEO RSI     /     0' + (i + 1) + '     /     ' + shot.title
  const overlays = [
    text(headline, 54, titleY, portrait ? 45 : 55),
    text(small, 'w-tw-54', titleY + 12, 27, 'efae7d'),
    text('A    原稿', left, labelY, 34, 'e9e8df'),
    text('相交 ' + raw.masks.intersections + ' 帧', left + width + '-tw', labelY + 3, 28, 'ffae90'),
    text('B    自动复用', right, labelY, 34, 'e9e8df'),
    text('相交 ' + result.masks.intersections + ' 帧', right + width + '-tw', labelY + 3, 28, '88dfc6'),
    text(move, '(w-tw)/2', portrait ? 949 : 829, 39, '93e1c7'),
    text(
      i === 3
        ? '24 个测试镜头中，自动复用和固定避让都通过了 24 个。'
        : '共用同一份模型原稿，保持文字、字号、动画和时长。',
      '(w-tw)/2',
      portrait ? 1012 : 923,
      28,
      'a9bac1',
    ),
    rect(0, 1070, 1920, 10, '33424b'),
    rect(0, 1070, 480 * (i + 1), 10, 'e79763'),
  ]
  graph.push('color=c=0x10181f:s=1920x1080:r=30:d=5[bg' + i + ']')
  for (const k of [0, 1])
    graph.push(
      '[' +
        (i * 2 + k) +
        ':v]setpts=PTS-STARTPTS,scale=' +
        width +
        ':' +
        height +
        ':flags=lanczos,setsar=1[' +
        (k ? 'r' : 'l') +
        i +
        ']',
    )
  graph.push('[bg' + i + '][l' + i + ']overlay=' + left + ':' + y + ':shortest=1[plate' + i + ']')
  graph.push(
    '[plate' +
      i +
      '][r' +
      i +
      ']overlay=' +
      right +
      ':' +
      y +
      ':shortest=1,' +
      overlays.join(',') +
      ',format=yuv420p[v' +
      i +
      ']',
  )
  graph.push('[' + i * 2 + ':a]atrim=duration=5,asetpts=PTS-STARTPTS[a' + i + ']')
}
graph.push(
  order.map((_, i) => '[v' + i + '][a' + i + ']').join('') + 'concat=n=' + order.length + ':v=1:a=1[v][a]',
)
args.push(
  '-filter_complex_threads',
  '3',
  '-filter_complex',
  graph.join(';'),
  '-map',
  '[v]',
  '-map',
  '[a]',
  '-c:v',
  'libx264',
  '-crf',
  '17',
  '-threads',
  '4',
  '-preset',
  'medium',
  '-pix_fmt',
  'yuv420p',
  '-c:a',
  'aac',
  '-b:a',
  '160k',
  '-movflags',
  '+faststart',
  target,
)
const result = spawnSync(process.env.FFMPEG || 'ffmpeg', args, {
  encoding: 'utf8',
  windowsHide: true,
  timeout: 180000,
})
check(result.status === 0, result.stderr?.slice(-1300) ?? 'FFmpeg failed')
console.log(verifyMovie(target, 1920, 1080, order.length * 150))
