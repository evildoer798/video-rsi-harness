// Full real-video pass. Render each unique plan+translation once, log all four arms.
import { parseArgs } from 'node:util'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { createHash } from 'node:crypto'
import { cases } from '../bench/cases.mjs'
import { lessons, validation } from '../src/fixtures.mjs'
import { canonical } from '../src/learn.mjs'
import { check } from '../src/geometry.mjs'
import { evaluate } from '../src/benchmark.mjs'
import { openBrowser } from './browser.mjs'
import { renderMovie } from './media.mjs'

const { values } = parseArgs({
  options: { out: { type: 'string', default: 'out/verification' }, size: { type: 'string', default: '540' } },
})
const destination = resolve(values.out)
const plans = JSON.parse(await readFile(new URL('../bench/qwen-layouts.json', import.meta.url), 'utf8'))
const report = JSON.parse(await readFile(new URL('../bench/reports/qwen.json', import.meta.url), 'utf8'))
const { provenance, sources, ...recorded } = report
const hash = (b) => createHash('sha256').update(b).digest('hex')
check(hash(canonical(plans)) === provenance.plansHash, 'wrong model replay')
const shots = cases.map((s, i) => {
  const p = plans.rows[i]
  check(!p.invalid && s.id === p.id, 'invalid plan')
  return { ...s, inset: p.inset, drift: p.drift }
})
check(
  canonical(await evaluate(lessons, validation, shots)) === canonical(recorded),
  'regenerate the paired report first',
)
await mkdir(destination, { recursive: true })
const arms = ['baseline', 'fixed', 'supplied', 'automatic']
const audit = { lock: report.lock, files: [], assignments: [], complete: false }
const save = () => writeFile(join(destination, 'media.json'), JSON.stringify(audit, null, 2) + '\n')
const ctx = await openBrowser()
try {
  for (const [i, shot] of shots.entries()) {
    const row = report.rows[i],
      byShift = new Map(),
      assigned = { id: shot.id }
    for (const arm of arms) {
      const { shift } = row[arm]
      if (!byShift.has(shift)) {
        const name = shot.id + '-' + arm + '.mp4'
        const path = join(destination, name)
        const details = await renderMovie(ctx.page, shot, shift, path, +values.size)
        const sha256 = hash(await readFile(path))
        audit.files.push({ name, sha256, ...details })
        byShift.set(shift, name)
      }
      assigned[arm] = byShift.get(shift)
    }
    audit.assignments.push(assigned)
    await save()
    console.log(i + 1 + '/' + shots.length, shot.id, 'unique exports', audit.files.length)
  }
  audit.summary = Object.fromEntries(
    arms.map((arm) => {
      const group = audit.assignments.map((row) => audit.files.find((x) => x.name === row[arm]))
      return [
        arm,
        {
          shots: group.length,
          overlapShots: group.filter((x) => x.masks.intersections > 0).length,
          overlapFrames: group.reduce((total, x) => total + x.masks.intersections, 0),
          clipped: group.reduce((total, x) => total + x.masks.clipping, 0),
          missing: group.reduce((total, x) => total + x.masks.missing, 0),
          decodedFrames: group.reduce((total, x) => total + x.decoded.frames, 0),
        },
      ]
    }),
  )
  check(
    audit.summary.automatic.overlapFrames === 0 &&
      !audit.summary.automatic.clipped &&
      !audit.summary.automatic.missing &&
      audit.assignments.length === cases.length,
    'pixel check failed',
  )
  audit.complete = true
  await save()
  console.table(audit.summary)
} finally {
  await ctx.close()
}
