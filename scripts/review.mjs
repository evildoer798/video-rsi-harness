import { parseArgs } from 'node:util'
import { readFile, writeFile, access } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { cases } from '../bench/cases.mjs'
import { check } from '../src/geometry.mjs'
const { values } = parseArgs({ options: { dir: { type: 'string', default: 'out/verification' } } })
const folder = resolve(values.dir)
const media = JSON.parse(await readFile(join(folder, 'media.json'), 'utf8'))
check(media.complete && media.assignments.length === cases.length, 'use npm run verify first')
const clips = []
for (const [i, a] of media.assignments.entries()) {
  const shot = cases[i]
  check(shot.id === a.id, 'unexpected case')
  const row = { name: shot.title, ratio: shot.ratio }
  for (const arm of ['baseline', 'automatic', 'fixed', 'supplied']) {
    const file = a[arm]
    check(/^[a-z0-9-]+\.mp4$/.test(file), 'unexpected clip name')
    await access(join(folder, file))
    const details = media.files.find((f) => f.name === file)
    row[arm] = { file, shift: details.shift, overlap: details.masks.intersections }
  }
  clips.push(row)
}
const template = await readFile(new URL('../web/review.html', import.meta.url), 'utf8')
const marker = /\/\* DATA \*\/\s*\[\]/
check(marker.test(template), 'missing review placeholder')
await writeFile(
  join(folder, 'index.html'),
  template.replace(marker, () => JSON.stringify(clips).replaceAll('<', '\\u003c')),
)
console.log('Offline comparison: ' + join(folder, 'index.html'))
