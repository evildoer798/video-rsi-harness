// Exploratory evaluation decided after the first geometric comparison.
// Two synthetic reviewers choose different gaps. This is a behavior test, not a human study.
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { dirname, resolve } from 'node:path'
import { lessons, validation, shot } from '../src/fixtures.mjs'
import { auto, replay, splitCheck, canonical } from '../src/learn.mjs'
import { check, inspect, fixedRule, direction } from '../src/geometry.mjs'
import { teach } from '../src/benchmark.mjs'

const { values } = parseArgs({
  options: {
    out: { type: 'string', default: 'out/preferences.json' },
    check: { type: 'boolean', default: false },
  },
})
const path = resolve(values.out)
const panels = [
  { name: 'compact', target: 24, edits: [-126, -67, 152, 92] },
  { name: 'spacious', target: 68, edits: [-170, -111, 196, 136] },
]
const fresh = [
  shot('paper', 'ridge', '16:9', 'top', '纸上山川', '08 层', ['每一层剪影都有不同的速度'], 238, 104, 40),
  shot(
    'pool',
    'tide',
    '9:16',
    'bottom',
    '流动光斑',
    '01 组',
    ['水面随风摆动', '亮点沿着波峰前进'],
    464,
    124,
    12,
  ),
  shot('quiet', 'signal', '9:16', 'top', '起伏节拍', '96 BPM', ['听见节奏里的空隙'], 230, 162, 55),
  shot('rim', 'eclipse', '16:9', 'bottom', '弯月边缘', '01 秒', ['一道亮边短暂出现'], 222, 122, 10),
  shot('angle', 'ridge', '9:16', 'bottom', '山谷宽度', '19 m', ['山谷越来越宽'], 405, 129, 51),
  shot('arrival', 'signal', '16:9', 'top', '到达时刻', '06:12', ['远处的声音', '沿着曲线抵达'], 256, 153, 14),
  shot('sky', 'eclipse', '9:16', 'top', '月亮一侧', '02.3 s', ['光从暗面后方出现'], 210, 105, 31),
  shot(
    'lake',
    'tide',
    '16:9',
    'bottom',
    '一圈涟漪',
    '03 层',
    ['岸边传回了微波', '水面留下三个波峰'],
    233,
    96,
    28,
  ),
]
splitCheck([lessons.map((x) => x.shot), validation, fresh])
const result = []
for (const panel of panels) {
  const examples = lessons.map((e, i) => ({ shot: e.shot, shift: panel.edits[i] }))
  const { library } = await replay(await teach(examples, validation), validation)
  const rows = fresh.map((s) => {
    const autoGap = auto(s, library).after.gap
    const fixedGap = inspect(s, fixedRule(s)).gap
    // Explicit lower-complexity control estimated directly from one same-edge example.
    const first = examples.find((e) => e.shot.side === s.side)
    const learnedMargin = inspect(first.shot, first.shift).gap
    const calibrated = inspect(s, direction(s) * (learnedMargin - inspect(s).gap)).gap
    return { id: s.id, autoGap, fixedGap, calibrated }
  })
  const mae = (k) => rows.reduce((n, r) => n + Math.abs(r[k] - panel.target), 0) / rows.length
  result.push({
    ...panel,
    mae: { automatic: mae('autoGap'), fixed: mae('fixedGap'), oneExampleGeometry: mae('calibrated') },
    rows,
  })
}
console.table(result.map((r) => ({ reviewer: r.name, ...r.mae })))
if (values.check)
  check(canonical(result) === canonical(JSON.parse(await readFile(path, 'utf8'))), 'preference report changed')
else {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, JSON.stringify(result, null, 2) + '\n')
}
