import test from 'node:test'
import assert from 'node:assert/strict'
import { edits, probe } from '../bench/conditional.mjs'
import { lessons, validation } from '../src/fixtures.mjs'
import { auto, empty, promote, propose, grade, replay, splitCheck, undo } from '../src/learn.mjs'
import { inspect, fixedRule } from '../src/geometry.mjs'

test('one book learns a different gap per aspect ratio and can restore its earlier policy', async () => {
  splitCheck([edits.map((x) => x.shot), validation, probe])
  const old = await promote(empty(), lessons.slice(0, 2), validation)
  await assert.rejects(promote(old, edits.slice(0, 2), validation), /gate rejected/)
  const next = await promote(old, edits, validation)
  const { library } = await replay(next, validation)
  assert.equal(library.bottom.family, 'ratio')
  assert.deepEqual(library.bottom.parameter, { '16:9': 24, '9:16': 68 })
  for (const s of probe) {
    const result = auto(s, library)
    const target = s.ratio === '16:9' ? 24 : 68
    assert.equal(result.after.gap, target)
    assert.equal(inspect(s, fixedRule(s)).gap, 16)
    const one = edits.find((e) => e.shot.ratio === s.ratio)
    assert.equal(inspect(one.shot, one.shift).gap, target)
  }
  const restored = await replay(await undo(next, validation), validation)
  assert.equal(restored.library.bottom.parameter, 36)
})
test('do not split on a lone example of a new ratio', async () => {
  assert.notEqual((await propose(edits.slice(0, 3))).family, 'ratio')
})
test('both aspect ratios must have a target in the independent gate', async () => {
  const candidate = await propose(edits)
  const incomplete = [validation[0], probe[0], ...validation.slice(4)]
  const result = await grade(candidate, edits, incomplete)
  assert.equal(result.targets, 2)
  assert.equal(result.passed, false)
})
