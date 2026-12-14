import test from 'node:test'
import assert from 'node:assert/strict'
import { lessons, validation, gallery } from '../src/fixtures.mjs'
import {
  auto,
  decide,
  empty,
  fit,
  grade,
  promote,
  propose,
  replay,
  splitCheck,
  undo,
  updatePrior,
} from '../src/learn.mjs'
import { FRAMES, inspect, layout, validate, fixedRule, SAFE_GAP } from '../src/geometry.mjs'
import { evaluate, teach, transfer } from '../src/benchmark.mjs'
import { cases } from '../bench/cases.mjs'
const bottom = lessons.slice(0, 2),
  top = lessons.slice(2)
const release = async () => promote(empty(), bottom, validation)
const shifted = (edits, more) =>
  edits.map(({ shot, shift }) => ({ shot, shift: shift + Math.sign(shift) * more }))

test('learned margin is inferred from accepted edits and changes with them', () => {
  const a = fit(bottom)[0],
    b = fit(shifted(bottom, 23))[0]
  assert.equal(a.family, 'clearance')
  assert.equal(b.parameter - a.parameter, 23)
  assert.equal(a.error, 0)
  assert.ok(fit(bottom)[1].error > 0)
})
test('the fitted rule moves different stories by different amounts', async () => {
  const { library } = await replay(await release(), validation)
  assert.deepEqual(
    gallery.slice(0, 2).map((s) => auto(s, library).shift),
    [-148, -124],
  )
  assert.equal(auto(gallery[2], library).reason, 'no-skill')
  assert.equal(decide(gallery[2], library.bottom).reason, 'wrong-side')
})
test('measured plans count without rewarding a skipped skill', async () => {
  const { library } = await replay(await teach(lessons, validation), validation)
  for (const s of gallery.slice(4)) {
    const d = auto(s, library)
    assert.ok(d.matched)
    assert.equal(d.used, null)
    assert.equal(d.shift, 0)
  }
  const picked = auto(gallery[0], library)
  assert.equal(picked.used, library.bottom.id)
  assert.equal(picked.after.overlapFrames, 0)
})
test('no caption, safe original, and disjoint times are preserved', () => {
  const rule = fit(bottom)[0]
  for (const s of [gallery[4], gallery[5], { ...gallery[0], labelTime: [1, 60], captionTime: [60, 150] }]) {
    const r = decide(s, rule)
    assert.equal(r.shift, 0)
    assert.equal(r.before.safe, true)
    assert.equal(fixedRule(s), 0)
  }
})
test('catch a collision occurring only on entry', () => {
  const transient = { ...gallery[0], inset: 381, drift: 44, captionTime: [16, 150] }
  const r = inspect(transient)
  assert.ok(r.overlapFrames > 0 && r.overlapFrames < r.activeFrames)
  assert.equal(decide(transient, fit(bottom)[0]).after.safe, true)
})
test('movement leaves timing, words, font area and motion trajectory intact', () => {
  const s = gallery[0],
    original = JSON.stringify(s),
    d = decide(s, fit(bottom)[0])
  for (let f = 0; f < FRAMES; f++) {
    const a = layout(s, f),
      b = layout(s, f, d.shift)
    assert.deepEqual({ ...a.label, y: a.label.y + d.shift }, b.label)
    assert.deepEqual(a.caption, b.caption)
  }
  assert.equal(JSON.stringify(s), original)
})
test('invalid inputs cannot become teaching evidence', async () => {
  await assert.rejects(propose(bottom.slice(0, 1)), /two independent/)
  assert.throws(() => fit([{ shot: gallery[4], shift: -10 }]), /original/)
  assert.throws(() => fit([{ shot: gallery[0], shift: -3 }]), /still fails/)
  assert.throws(() => fit([bottom[0], bottom[0]]), /duplicate/)
  assert.throws(() => fit([bottom[0], top[0]]), /separately/)
  assert.throws(() => fit([{ shot: gallery[0], shift: 70 }]), /inward/)
  assert.throws(() => fit([{ shot: gallery[0], shift: -370 }]), /excessive/)
})
test('repeated geometry with a different caption topic is insufficient evidence', async () => {
  const x = structuredClone(bottom[0])
  x.shot.id = 'alias'
  x.shot.title = '换字'
  await assert.rejects(propose([bottom[0], x]), /distinct layouts/)
})
test('a missing negative set or a tiny validation set cannot release', async () => {
  const x = await propose(bottom)
  const d = await grade(x, bottom, validation.slice(0, 4))
  assert.equal(d.controls, 0)
  assert.equal(d.passed, false)
  await assert.rejects(promote(empty(), bottom, validation.slice(0, 4)), /gate rejected/)
  await assert.rejects(grade(x, bottom, validation.slice(0, 2)), /validation cases/)
})
test('conflicting targets stay inactive and do not replace an older book', async () => {
  const book = await release(),
    orig = JSON.stringify(book)
  // The two moves differ by 25 px, the two margins by 34. Neither fits within 10 px MAE.
  const off = [bottom[0], shifted(bottom, 34)[1]]
  await assert.rejects(promote(book, off, validation), /gate rejected/)
  assert.equal(JSON.stringify(book), orig)
})
test('regression evidence cannot be reused after a recipe or suite change', async () => {
  const candidate = await propose(bottom)
  await assert.rejects(grade({ ...candidate, parameter: 50 }, bottom, validation), /match evidence/)
  const book = await release()
  const updated = structuredClone(validation)
  updated[0].title = '新题'
  await assert.rejects(replay(book, updated), /stale/)
  const bad = structuredClone(book)
  bad.history[0].rule.parameter = 123
  await assert.rejects(replay(bad, validation), /digest/)
})
test('version update and undo restore the previous live rule and learning order', async () => {
  const first = await release()
  await assert.rejects(promote(first, bottom, validation), /identical/)
  const next = await promote(first, shifted(bottom, 10), validation)
  assert.equal((await replay(next, validation)).library.bottom.parameter, 46)
  const restored = await undo(next, validation)
  assert.equal((await replay(restored, validation)).library.bottom.id, first.history[0].rule.id)
  const reverted = await undo(restored, validation)
  assert.deepEqual((await replay(reverted, validation)).library, {})
  await assert.rejects(undo(reverted, validation), /nothing/)
  await assert.rejects(replay({ schema: 1, history: next.history.slice(1) }, validation), /digest/)
})
test('learning order can transfer but is not allowed to overrule the observations', () => {
  assert.equal(fit([top[0]])[0].family, 'shift')
  const prior = updatePrior([bottom])
  assert.equal(fit([top[0]], prior)[0].family, 'clearance')
  const fixed = [
    { ...bottom[0], shift: -150 },
    { ...bottom[1], shift: -150 },
  ]
  assert.equal(fit(fixed, prior)[0].family, 'shift')
})
test('bad or over-budget corrections are refused', () => {
  const s = gallery[0]
  assert.equal(decide(s, { side: 'bottom', family: 'shift', parameter: 460 }).reason, 'budget-exceeded')
  assert.equal(decide(s, { side: 'bottom', family: 'shift', parameter: 4 }).reason, 'unsafe-change')
  assert.equal(decide(s, { side: 'bottom', family: 'shift', parameter: 0 }).reason, 'no-inward-change')
  assert.throws(() => decide(s, { side: 'bottom', family: 'arbitrary' }), /unknown/)
})
test('data identity survives renaming a test case', () => {
  assert.throws(() => splitCheck([[gallery[0]], [{ ...gallery[0], id: 'disguised' }]]), /overlap/)
  assert.throws(() => splitCheck([[gallery[0]], [{ ...gallery[1], id: gallery[0].id }]]), /overlap/)
  splitCheck([lessons.map((x) => x.shot), validation, cases])
})
test('reference run uses all cases and reports the strong geometric baseline', async () => {
  const report = await evaluate(lessons, validation, cases)
  assert.equal(report.pass, true)
  assert.equal(report.scores.automatic.unnecessary, 0)
  assert.equal(report.scores.fixed.safe, 24)
  assert.equal(report.scores.automatic.safe, 24)
  assert.equal(report.scores.baseline.overlapShots, 12)
  assert.equal(report.rows.length, 24)
  const x = transfer(lessons, cases)
  assert.ok(x.updatedSafe > x.coldSafe)
  assert.equal(x.fixedSafe, x.updatedSafe)
})
test('geometric baseline reaches the minimum clearance exactly', () => {
  for (const s of cases.filter((x) => !inspect(x).safe)) {
    assert.equal(inspect(s, fixedRule(s)).gap, SAFE_GAP)
  }
})
test('reject malformed shots and unbounded user input', () => {
  for (const invalid of [
    { id: 'a/b' },
    { ratio: '4:3' },
    { title: ' ' },
    { value: 'x'.repeat(36) },
    { caption: ['a', 'b', 'c'] },
    { drift: -1 },
    { inset: NaN },
    { lift: 999 },
    { anchor: 'center' },
    { labelTime: [0, 151] },
    { captionTime: [20, 22] },
    { design: 'other' },
    { url: 'unused' },
  ]) {
    assert.throws(() => validate({ ...gallery[0], ...invalid }))
  }
})
