import { readFile, writeFile, rename, mkdir, unlink } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { parseArgs } from 'node:util'
import { auto, empty, replay } from '../src/learn.mjs'
import { FRAMES, validate, check } from '../src/geometry.mjs'
import { lessons, validation } from '../src/fixtures.mjs'
import { teach } from '../src/benchmark.mjs'
import { assemble } from '../src/platform/assemble.mjs'
import { openBrowser } from './browser.mjs'
import { renderMovie, verifyMovie } from './media.mjs'

const { values } = parseArgs({
  options: {
    input: { type: 'string' },
    book: { type: 'string' },
    out: { type: 'string', default: 'out/film' },
    size: { type: 'string', default: '720' },
    'demo-book': { type: 'boolean', default: false },
  },
})
const read = async (path) => JSON.parse((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''))
const scenes = await read(values.input ?? new URL('../examples/sequence.json', import.meta.url))
check(Array.isArray(scenes) && scenes.length >= 1 && scenes.length <= 24, 'expected a list of 1–24 shots')
scenes.forEach(validate)
check(
  scenes.every((s) => s.ratio === scenes[0].ratio),
  'all shots need the same aspect ratio',
)
check(new Set(scenes.map((s) => s.id)).size === scenes.length, 'duplicate shot ID')
const book = values.book
  ? await read(values.book)
  : values.input && !values['demo-book']
    ? empty()
    : await teach(lessons, validation)
const { library } = await replay(book, validation)
const plan = scenes.map((s) => ({ id: s.id, ...auto(s, library) }))
const blocked = plan.filter((x) => !x.after.safe)
check(!blocked.length, 'Review these shots before assembly: ' + blocked.map((x) => x.id).join(', '))
const folder = resolve(values.out)
await mkdir(folder, { recursive: true })
const clips = [],
  verified = []
const ctx = await openBrowser()
try {
  for (const [i, shot] of scenes.entries()) {
    const clip = join(folder, String(i + 1).padStart(2, '0') + '-' + shot.id + '.mp4')
    verified.push(await renderMovie(ctx.page, shot, plan[i].shift, clip, +values.size))
    clips.push(clip)
    console.log(shot.id, plan[i].reason, plan[i].shift)
  }
} finally {
  await ctx.close()
}
const pending = join(folder, 'film-' + process.pid + '.pending.mp4')
try {
  const mix = assemble(clips, pending)
  const { width, height } = verified[0].decoded
  const movie = verifyMovie(pending, width, height, FRAMES * clips.length)
  await rename(pending, join(folder, 'film.mp4'))
  await writeFile(join(folder, 'report.json'), JSON.stringify({ plan, verified, mix, movie }, null, 2) + '\n')
  console.log('Film verified', movie, mix)
} finally {
  await unlink(pending).catch(() => {})
}
