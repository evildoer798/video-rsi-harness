import { mkdtemp, readFile, rmdir, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { validate, inspect, check } from '../src/geometry.mjs'
import { renderMovie } from './media.mjs'

let busy = false
// Optional loopback-only export. No path, command, JS, URL or environment originates in the request.
export async function exportClip(req, res) {
  const fail = (status, message) => {
    if (!res.headersSent)
      res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(message)
  }
  if (
    req.method !== 'POST' ||
    req.headers.origin !== 'http://' + req.headers.host ||
    req.headers['content-type'] !== 'application/json' ||
    req.headers['x-local-export'] !== '1'
  )
    return fail(403, '只接受本地工作台请求')
  if (busy) return fail(409, '正在导出另一条片子')
  const length = Number(req.headers['content-length'])
  if (!Number.isSafeInteger(length) || length <= 0 || length > 8192) return fail(413, '镜头数据过大')
  let shot, shift
  try {
    const chunks = []
    let count = 0
    for await (const chunk of req) {
      count += chunk.length
      check(count <= 8192, 'too large')
      chunks.push(chunk)
    }
    const input = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    shot = validate(input.shot)
    shift = input.shift
    check(Number.isInteger(shift) && inspect(shot, shift).safe, 'unsafe layout')
  } catch {
    return fail(400, '排版仍需检查，或数据不完整')
  }
  if (busy) return fail(409, '请等待当前视频导出')
  busy = true
  let ctx, folder
  try {
    const { openBrowser } = await import('./browser.mjs')
    ctx = await openBrowser()
    folder = await mkdtemp(join(tmpdir(), 'video-rsi-export-'))
    const movie = join(folder, 'clip.mp4')
    await renderMovie(ctx.page, shot, shift, movie, 720)
    const bytes = await readFile(movie)
    res.writeHead(200, {
      'Content-Type': 'video/mp4',
      'Content-Length': bytes.length,
      'Cache-Control': 'no-store',
      'Content-Disposition': 'attachment; filename="' + shot.id + '.mp4"',
    })
    res.end(bytes)
  } catch (e) {
    console.error('Export failed:', e.message)
    fail(500, '请检查本机 Chromium、FFmpeg、ffprobe 和字体，详见终端提示')
  } finally {
    await ctx?.close().catch(() => {})
    if (folder) {
      await unlink(join(folder, 'clip.mp4')).catch(() => {})
      await rmdir(folder).catch(() => {})
    }
    busy = false
  }
}
