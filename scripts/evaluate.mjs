import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { cases } from '../bench/cases.mjs'
import { lessons, validation } from '../src/fixtures.mjs'
import { canonical } from '../src/learn.mjs'
import { check, validate } from '../src/geometry.mjs'
import { evaluate } from '../src/benchmark.mjs'
const { values } = parseArgs({
  options: {
    plans: { type: 'string' },
    out: { type: 'string', default: 'out/report.json' },
    check: { type: 'boolean', default: false },
  },
})
const sha = (data) => createHash('sha256').update(data).digest('hex')
let drafts = cases
let provenance = { source: 'fixtures' }
if (values.plans) {
  const raw = await readFile(values.plans, 'utf8')
  const { setup, rows } = JSON.parse(raw)
  check(setup.caseHash === sha(JSON.stringify(cases)), 'case digest mismatch')
  check(rows.length === cases.length, 'incomplete run')
  const invalid = []
  drafts = cases.map((s, i) => {
    const row = rows[i]
    check(row.id === s.id, 'unexpected case order')
    if (row.invalid) {
      invalid.push(s.id)
      return s
    }
    const reply = JSON.parse(row.reply)
    const base = s.anchor === 'bottom' ? (s.ratio === '16:9' ? 210 : 400) : s.ratio === '16:9' ? 130 : 150
    check(
      [0, 48, 96, 160, 240].includes(reply.extra) &&
        [6, 18, 32].includes(reply.drift) &&
        row.inset === base + reply.extra &&
        row.drift === reply.drift,
      'proposal replay mismatch',
    )
    return validate({ ...s, inset: row.inset, drift: row.drift })
  })
  provenance = {
    source: 'recorded',
    model: setup.model,
    sha256: setup.sha256,
    build: setup.build,
    plansHash: sha(canonical({ setup, rows })),
    invalid,
  }
}
const inputs = [
  'src/geometry.mjs',
  'src/fixtures.mjs',
  'src/platform/layout.mjs',
  'src/platform/contract.mjs',
  'src/learn.mjs',
  'src/benchmark.mjs',
  'bench/cases.mjs',
  'scripts/evaluate.mjs',
  'scripts/propose.mjs',
  'docs/protocol.md',
]
const sources = {}
for (const file of inputs) {
  const url = new URL('../' + file, import.meta.url)
  sources[file] = sha((await readFile(fileURLToPath(url), 'utf8')).replaceAll('\r\n', '\n'))
}
const report = { provenance, sources, ...(await evaluate(lessons, validation, drafts)) }
if (provenance.invalid?.length) report.pass = false
const path = resolve(values.out)
if (values.check) {
  check(
    canonical(JSON.parse(await readFile(path, 'utf8'))) === canonical(report),
    'results differ from the saved report',
  )
} else {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, JSON.stringify(report, null, 2) + '\n')
}
console.table(report.scores)
const t = report.transfer
console.log('Gained', report.gain, '/ gate', report.pass ? 'PASS' : 'FAIL')
console.log('Single example: cold', t.coldSafe, 'prior', t.updatedSafe, 'geometric', t.fixedSafe, 'of', t.total)
if (!report.pass) process.exitCode = 1
