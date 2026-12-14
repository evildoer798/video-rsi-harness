import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { once } from 'node:events'

const assets = new Set([
  'web/index.html',
  'web/app.mjs',
  'web/studio.css',
  'web/frame.html',
  'web/frame.mjs',
  'src/illustrations.mjs',
  'src/paint.mjs',
  'src/geometry.mjs',
  'src/learn.mjs',
  'src/fixtures.mjs',
  'src/platform/contract.mjs',
  'src/platform/layout.mjs',
  'src/benchmark.mjs',
  'bench/reports/qwen.json',
  'bench/reports/fixtures.json',
  'bench/cases.mjs',
  'bench/qwen-layouts.json',
])
const types = { html: 'text/html', mjs: 'text/javascript', css: 'text/css', json: 'application/json' }
export async function serve(port = 0, { allowExport = false } = {}) {
  const server = createServer(async (req, res) => {
    const name = req.url === '/' ? 'web/index.html' : req.url.split('?')[0].slice(1)
    const address = server.address()
    if (!['127.0.0.1:' + address.port, 'localhost:' + address.port].includes(req.headers.host)) {
      res.writeHead(403)
      res.end('Loopback only')
      return
    }
    if (allowExport && name === 'export.mp4') {
      const { exportClip } = await import('./export.mjs')
      return exportClip(req, res)
    }
    if (!['GET', 'HEAD'].includes(req.method) || !assets.has(name)) {
      res.writeHead(404)
      res.end('Not found')
      return
    }
    try {
      const body = await readFile(new URL('../' + name, import.meta.url))
      res.writeHead(200, {
        'Content-Type': types[name.split('.').at(-1)] + '; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        'Content-Security-Policy':
          "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      })
      res.end(req.method === 'HEAD' ? undefined : body)
    } catch {
      res.writeHead(404)
      res.end('Not found')
    }
  })
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
  return {
    url: 'http://127.0.0.1:' + server.address().port,
    close: () => new Promise((resolve) => server.close(resolve)),
  }
}
