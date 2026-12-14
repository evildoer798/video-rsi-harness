import { check, validate, fixedRule, inspect, layout, FRAMES, SIDES, fixable } from './geometry.mjs'
import { auto, decide, digest, empty, fit, promote, replay, splitCheck, updatePrior } from './learn.mjs'
import { screenReport } from './platform/contract.mjs'

export async function teach(lessons, suite) {
  let book = empty()
  for (const side of SIDES) {
    const examples = lessons.filter((x) => x.shot.side === side)
    if (examples.length) book = await promote(book, examples, suite)
  }
  return book
}

export function measure(shot, shift) {
  const frameData = Array.from({ length: FRAMES }, (_, frame) => ({ ...layout(shot, frame, shift), frame }))
  const checked = screenReport(shot, frameData)
  const original = screenReport(shot, frameData, false)
  return {
    shift,
    ...inspect(shot, shift),
    platformBandFrames: original.intrusionFrames,
    adaptedBandFrames: checked.intrusionFrames,
  }
}

export function compare(shot, library) {
  validate(shot)
  const selected = auto(shot, library)
  const manual = decide(shot, library[shot.side], { force: true })
  return {
    id: shot.id,
    ratio: shot.ratio,
    side: shot.side,
    suggested: selected.matched,
    used: selected.used,
    reason: selected.reason,
    baseline: measure(shot, 0),
    fixed: measure(shot, fixedRule(shot)),
    supplied: measure(shot, manual.shift),
    automatic: measure(shot, selected.shift),
  }
}

export function summary(rows, key) {
  const count = (fn) => rows.filter((x) => fn(x[key], x.baseline)).length
  return {
    total: rows.length,
    safe: count((d) => d.safe),
    changed: count((d) => d.shift !== 0),
    overlapShots: count((d) => d.overlapFrames > 0),
    overlapFrames: rows.reduce((n, r) => n + r[key].overlapFrames, 0),
    tightFrames: rows.reduce((n, r) => n + r[key].tightFrames, 0),
    unnecessary: count((d, old) => old.safe && d.shift !== 0),
    regressions: count((d, old) => old.safe && !d.safe),
    improved: count((d, old) => !old.safe && d.safe),
    outside: count((d) => d.outside > 0),
  }
}

// One allowed hypothesis, one new teaching example. This is an experiment, not a promotion.
export function transfer(lessons, cases) {
  const previous = lessons.filter((e) => e.shot.side === 'bottom')
  const next = lessons.filter((e) => e.shot.side === 'top').slice(0, 1)
  check(next.length && previous.length >= 2, 'transfer requires bottom history and one new top example')
  const cold = fit(next)[0],
    warm = fit(next, updatePrior([previous]))[0]
  const rows = cases
    .filter((s) => s.side === 'top' && fixable(s, inspect(s)))
    .map((shot) => {
      const a = decide(shot, cold),
        b = decide(shot, warm)
      return {
        id: shot.id,
        cold: a.after.safe,
        updated: b.after.safe,
        fixed: inspect(shot, fixedRule(shot)).safe,
        coldGap: a.after.gap,
        updatedGap: b.after.gap,
      }
    })
  return {
    newEvidence: next[0].shot.id,
    priorSource: previous.map((x) => x.shot.id),
    cold,
    updated: warm,
    total: rows.length,
    coldSafe: rows.filter((x) => x.cold).length,
    updatedSafe: rows.filter((x) => x.updated).length,
    fixedSafe: rows.filter((x) => x.fixed).length,
    rows,
  }
}

export async function evaluate(lessons, suite, cases) {
  check(cases.length > 0, 'empty test set')
  splitCheck([lessons.map((x) => x.shot), suite, cases])
  const book = await teach(lessons, suite)
  const { library } = await replay(book, suite)
  const lock = {
    lessons: await digest(lessons),
    validation: await digest(suite),
    test: await digest(cases),
    rules: await digest(library),
  }
  const rows = cases.map((s) => compare(s, library))
  const scores = Object.fromEntries(
    ['baseline', 'fixed', 'supplied', 'automatic'].map((k) => [k, summary(rows, k)]),
  )
  const gain = scores.automatic.safe - scores.baseline.safe
  const pass =
    gain >= 3 && !scores.automatic.regressions && !scores.automatic.unnecessary && !scores.automatic.outside
  return { lock, scores, gain, pass, transfer: transfer(lessons, cases), rows }
}
