import { parseArgs } from 'node:util'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { gallery, lessons, validation } from '../src/fixtures.mjs'
import { teach } from '../src/benchmark.mjs'
import { replay, auto, empty } from '../src/learn.mjs'
import { check, validate } from '../src/geometry.mjs'
import { openBrowser } from './browser.mjs'
import { renderMovie } from './media.mjs'

const { values } = parseArgs({
  options: {
    shot: { type: 'string' },
    book: { type: 'string' },
    example: { type: 'string', default: 'new-eclipse' },
    out: { type: 'string', default: 'out' },
    size: { type: 'string', default: '720' },
    'allow-unsafe': { type: 'boolean', default: false },
    'demo-book': { type: 'boolean', default: false },
  },
})
const shot = validate(
  values.shot ? JSON.parse(await readFile(values.shot, 'utf8')) : gallery.find((s) => s.id === values.example),
)
const book = values.book
  ? JSON.parse(await readFile(values.book, 'utf8'))
  : values.shot && !values['demo-book']
    ? empty()
    : await teach(lessons, validation)
const { library } = await replay(book, validation)
const decision = auto(shot, library)
const path = resolve(values.out, shot.id)
const ctx = await openBrowser()
try {
  const raw = await renderMovie(ctx.page, shot, 0, path + '-before.mp4', +values.size)
  let final = null
  if (decision.after.safe || values['allow-unsafe'])
    final = await renderMovie(ctx.page, shot, decision.shift, path + '-after.mp4', +values.size)
  const result = { shot, decision, raw, final }
  await writeFile(path + '-result.json', JSON.stringify(result, null, 2) + '\n')
  console.log(JSON.stringify(result, null, 2))
  check(
    final,
    'needs review: draft saved; no approved correction. Pass --book or explicitly choose --demo-book',
  )
} finally {
  await ctx.close()
}
