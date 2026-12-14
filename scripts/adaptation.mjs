import { parseArgs } from 'node:util'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { edits, probe } from '../bench/conditional.mjs'
import { validation } from '../src/fixtures.mjs'
import { decide, propose, grade, splitCheck, canonical } from '../src/learn.mjs'
import { check, inspect, fixedRule, direction } from '../src/geometry.mjs'
const { values } = parseArgs({
  options: {
    out: { type: 'string', default: 'out/adaptation.json' },
    check: { type: 'boolean', default: false },
  },
})
const output = resolve(values.out)
splitCheck([edits.map((x) => x.shot), validation, probe])
const results = []
for (const n of [2, 4]) {
  const sample = edits.slice(0, n)
  const rule = await propose(sample)
  const gate = await grade(rule, sample, validation)
  const rows = probe.map((s) => {
    const d = decide(s, rule)
    const target = s.ratio === '16:9' ? 24 : 68
    const manual = sample.find((x) => x.shot.ratio === s.ratio)
    const inferred = inspect(manual.shot, manual.shift).gap
    const direct = inspect(s, direction(s) * (inferred - inspect(s).gap))
    const fixed = inspect(s, fixedRule(s))
    return {
      id: s.id,
      ratio: s.ratio,
      target,
      actual: d.after.gap,
      accepted: d.after.safe,
      match: d.after.gap === target,
      fixedSafe: fixed.safe,
      fixedMatch: fixed.gap === target,
      perRatioMatch: direct.gap === target,
    }
  })
  results.push({
    examples: n,
    rule,
    gate,
    rows,
    acceptable: rows.filter((x) => x.accepted).length,
    exact: rows.filter((x) => x.match).length,
    fixedSafe: rows.filter((x) => x.fixedSafe).length,
    fixedMatch: rows.filter((x) => x.fixedMatch).length,
    onePerRatioMatch: rows.filter((x) => x.perRatioMatch).length,
  })
}
console.table(
  results.map((x) => ({
    examples: x.examples,
    fit: x.rule.family,
    stressFailures: x.gate.stress.failures.length,
    promoted: x.gate.passed,
    safe: x.acceptable,
    preference: x.exact,
    onePerRatio: x.onePerRatioMatch,
  })),
)
if (values.check)
  check(
    canonical(results) === canonical(JSON.parse(await readFile(output, 'utf8'))),
    'conditional experiment changed',
  )
else {
  await mkdir(dirname(output), { recursive: true })
  await writeFile(output, JSON.stringify(results, null, 2) + '\n')
}
