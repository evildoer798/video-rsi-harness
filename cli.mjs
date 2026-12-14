#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { readFile, writeFile, mkdir, rename, unlink, open } from 'node:fs/promises'
import { dirname, resolve, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import { empty, replay, undo, promote, auto, methodNames } from './src/learn.mjs'
import { lessons, validation, gallery } from './src/fixtures.mjs'
import { check, inspect, validate } from './src/geometry.mjs'
import { teach } from './src/benchmark.mjs'
import { serve } from './scripts/serve.mjs'
import { extractObservations } from './src/platform/observations.mjs'

const help = [
  'Video RSI Harness · local commands',
  '  node cli.mjs studio [--port 4173]',
  '  node cli.mjs demo [--out out/demo]',
  '  node cli.mjs review --input ledger.json [--out leads.json]',
  '  node cli.mjs learn --input corrections.json [--book .local/book.json]',
  '  node cli.mjs plan --shot shot.json [--book .local/book.json] [--out result.json]',
  '  node cli.mjs inspect [--book .local/book.json]',
  '  node cli.mjs rollback [--book .local/book.json]',
  '  npm run render -- --shot shot.json --book .local/book.json',
].join('\n')

async function readJSON(path) {
  check(typeof path === 'string' && path.length > 0, 'a JSON input path is required')
  const data = await readFile(path, 'utf8')
  check(data.length <= 5_000_000, 'input too large')
  return JSON.parse(data.replace(/^\uFEFF/, ''))
}
async function writeJSON(path, value) {
  await mkdir(dirname(path), { recursive: true })
  const tmp = path + '.' + randomUUID() + '.tmp'
  try {
    await writeFile(tmp, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' })
    await rename(tmp, path)
  } finally {
    await unlink(tmp).catch(() => {})
  }
}
async function update(path, change) {
  await mkdir(dirname(path), { recursive: true })
  const lock = path + '.lock'
  const handle = await open(lock, 'wx')
  try {
    let old
    try {
      old = await readJSON(path)
    } catch (e) {
      if (e.code !== 'ENOENT') throw e
      old = empty()
    }
    const next = await change(old)
    const state = await replay(next, validation)
    await writeJSON(path, next)
    return state
  } finally {
    await handle.close()
    await unlink(lock)
  }
}
function overview({ library, head, prior, stack }) {
  return {
    head,
    versions: stack.length,
    prior,
    active: Object.values(library).map((r) => ({
      side: r.side,
      method: methodNames[r.family],
      parameter: r.parameter,
      id: r.id,
      sources: r.sources,
    })),
  }
}
const log = (obj) => console.log(JSON.stringify(obj, null, 2))

async function main() {
  const { values: v, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      input: { type: 'string' },
      out: { type: 'string' },
      port: { type: 'string', default: '4173' },
      book: { type: 'string', default: '.local/book.json' },
      shot: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  const action = positionals[0]
  if (!action || v.help) {
    console.log(help)
    return
  }
  check(positionals.length === 1, 'one command at a time')
  const path = resolve(v.book)
  if (action === 'review') {
    const leads = extractObservations(await readJSON(v.input))
    if (v.out) {
      check(![resolve(v.input), path].includes(resolve(v.out)), 'use a separate output path')
      await writeJSON(resolve(v.out), leads)
    }
    log(leads)
    return
  }
  if (action === 'studio') {
    check(/^\d{1,5}$/.test(v.port) && +v.port < 65536, 'invalid port')
    const s = await serve(+v.port, { allowExport: true })
    console.log('Video RSI Harness · ' + s.url + ' · Ctrl+C to stop')
    process.once('SIGINT', () => s.close())
    process.once('SIGTERM', () => s.close())
    return
  }
  if (action === 'demo') {
    const folder = resolve(v.out || 'out/demo')
    const book = await teach(lessons, validation)
    const state = await replay(book, validation)
    await writeJSON(join(folder, 'book.json'), book)
    for (const shot of gallery) {
      await writeJSON(join(folder, shot.id + '.json'), shot)
      await writeJSON(join(folder, shot.id + '-plan.json'), auto(shot, state.library))
    }
    for (const side of ['bottom', 'top'])
      await writeJSON(
        join(folder, side + '-edits.json'),
        lessons.filter((x) => x.shot.side === side),
      )
    console.table(
      gallery.map((shot) => {
        const d = auto(shot, state.library)
        return { shot: shot.id, before: d.before.gap, after: d.after.gap, shift: d.shift, decision: d.reason }
      }),
    )
    console.log('Saved example book and decisions in ' + folder)
    return
  }
  if (action === 'learn') {
    const input = await readJSON(v.input)
    check(Array.isArray(input), 'expected an array of accepted corrections')
    check(resolve(v.input) !== path, 'use a separate book path')
    log(overview(await update(path, (old) => promote(old, input, validation))))
    return
  }
  if (action === 'rollback') {
    log(overview(await update(path, (old) => undo(old, validation))))
    return
  }
  if (action === 'inspect') {
    log(overview(await replay(await readJSON(path), validation)))
    return
  }
  if (action === 'plan') {
    const shot = validate(await readJSON(v.shot))
    const state = await replay(await readJSON(path), validation)
    const result = auto(shot, state.library)
    if (v.out) {
      check(![resolve(v.shot), path].includes(resolve(v.out)), 'do not overwrite the input or book')
      await writeJSON(resolve(v.out), result)
    }
    log(result)
    if (!inspect(shot, result.shift).safe) process.exitCode = 2
    return
  }
  throw new Error('unknown command\n' + help)
}
main().catch((e) => {
  console.error(e.message)
  process.exitCode = 1
})
