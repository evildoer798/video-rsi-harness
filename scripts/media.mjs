import { spawn, spawnSync } from 'node:child_process'
import { mkdir, writeFile, rename, unlink, mkdtemp, rmdir } from 'node:fs/promises'
import { once } from 'node:events'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { FRAMES, FPS, check, inspect } from '../src/geometry.mjs'
import { 量视频动态 } from '../src/platform/motion.mjs'
import { score } from './sound.mjs'

const ff = process.env.FFMPEG || 'ffmpeg'
const fp = process.env.FFPROBE || 'ffprobe'
const run = (file, args) => {
  const r = spawnSync(file, args, { encoding: 'utf8', timeout: 90000, windowsHide: true })
  if (r.error || r.status !== 0) throw new Error(r.error?.message || r.stderr.slice(-700))
  return r.stdout
}

export function verifyMovie(path, width, height, frames = FRAMES) {
  const file = resolve(path)
  const metadata = JSON.parse(
    run(fp, [
      '-v',
      'error',
      '-show_entries',
      'stream=codec_type,codec_name,width,height,nb_frames,r_frame_rate,duration,sample_rate,channels,pix_fmt',
      '-of',
      'json',
      file,
    ]),
  )
  const video = metadata.streams.find((s) => s.codec_type === 'video')
  const audio = metadata.streams.find((s) => s.codec_type === 'audio')
  check(
    video?.codec_name === 'h264' &&
      video.pix_fmt === 'yuv420p' &&
      video.width === width &&
      video.height === height,
    'wrong video format: ' + JSON.stringify(video),
  )
  check(
    video.r_frame_rate === FPS + '/1' &&
      +video.nb_frames === frames &&
      Math.abs(+video.duration - frames / FPS) < 0.01,
    'incorrect timeline',
  )
  check(
    audio?.codec_name === 'aac' &&
      +audio.sample_rate === 48000 &&
      audio.channels === 2 &&
      Math.abs(+audio.duration - frames / FPS) < 0.09,
    'bad audio',
  )
  run(ff, [
    '-nostdin',
    '-v',
    'error',
    '-xerror',
    '-i',
    file,
    '-map',
    '0:v:0',
    '-map',
    '0:a:0',
    '-f',
    'null',
    '-',
  ])
  const motion = 量视频动态(file, frames / FPS, { 查落定: true })
  check(motion.ok, 'blank or static video: ' + motion.原因)
  return {
    width,
    height,
    frames,
    fps: FPS,
    seconds: +video.duration,
    video: video.codec_name,
    audio: audio.codec_name,
    maxFrameDiff: motion.最大帧差,
    maxContrast: motion.最大明暗差,
  }
}

export async function renderMovie(page, shot, shift, path, shortSide = 720) {
  check([360, 540, 720, 1080].includes(shortSide), 'short side must be 360, 540, 720 or 1080')
  const before = inspect(shot, shift)
  const width = shot.ratio === '9:16' ? shortSide : Math.round((shortSide * 16) / 9 / 2) * 2
  const [, height] = await page.evaluate((x) => window.loadShot(x), { shot, shift, width })
  const masks = await page.evaluate(() => window.checkMasks())
  check(!masks.clipping && !masks.missing, 'unreadable, clipped or missing text in ' + shot.id)
  if (before.safe) check(masks.intersections === 0, 'unexpected overlap in painted frames')
  const output = resolve(path)
  await mkdir(dirname(output), { recursive: true })
  const scratch = await mkdtemp(join(tmpdir(), 'video-rsi-'))
  const wav = join(scratch, 'music.wav')
  const pending = output + '.' + process.pid + '.pending.mp4'
  try {
    await writeFile(wav, score(shot.design))
    const enc = spawn(
      ff,
      [
        '-y',
        '-nostdin',
        '-v',
        'error',
        '-f',
        'image2pipe',
        '-framerate',
        String(FPS),
        '-c:v',
        'mjpeg',
        '-i',
        'pipe:0',
        '-i',
        wav,
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
        '-c:v',
        'libx264',
        '-crf',
        '17',
        '-preset',
        'veryfast',
        '-threads',
        '4',
        '-vf',
        'scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
        '-color_range',
        'tv',
        '-colorspace',
        'bt709',
        '-color_primaries',
        'bt709',
        '-color_trc',
        'bt709',
        '-c:a',
        'aac',
        '-b:a',
        '160k',
        '-movflags',
        '+faststart',
        pending,
      ],
      { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true },
    )
    let detail = '',
      inputFailure
    enc.stderr.on('data', (data) => {
      detail = (detail + data).slice(-1300)
    })
    enc.stdin.on('error', (err) => {
      inputFailure = err
    })
    const done = once(enc, 'close').then(
      ([code]) => code,
      (err) => {
        inputFailure = err
        return 1
      },
    )
    try {
      for (let f = 0; f < FRAMES; f++) {
        const { pixels } = await page.evaluate((i) => window.capture(i), f)
        if (inputFailure) throw inputFailure
        if (!enc.stdin.write(Buffer.from(pixels, 'base64'))) {
          await Promise.race([
            once(enc.stdin, 'drain'),
            done.then(() => {
              throw new Error(detail || 'encoder closed')
            }),
          ])
        }
      }
      enc.stdin.end()
      check(
        (await done) === 0 && !inputFailure,
        detail || 'encoder failed: ' + (inputFailure?.message || 'check FFmpeg'),
      )
    } catch (e) {
      enc.stdin.destroy()
      if (enc.exitCode === null) enc.kill()
      await done
      throw e
    }
    const decoded = verifyMovie(pending, width, height)
    await rename(pending, output)
    return { id: shot.id, shift, overlapFrames: before.overlapFrames, masks, decoded }
  } finally {
    await unlink(pending).catch(() => {})
    await unlink(wav).catch(() => {})
    await rmdir(scratch)
  }
}
