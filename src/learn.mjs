// The learner only sees approved position edits. No code execution, prompt or scoring edits.
import {
  check,
  validate,
  inspect,
  direction,
  fixable,
  fixedRule,
  MAX_MOVE,
  SIDES,
  SAFE_GAP,
} from './geometry.mjs'

export const families = ['shift', 'anchor', 'clearance']
export const methodNames = {
  shift: '相同位移',
  anchor: '相同边距',
  clearance: '跟随字幕留白',
  ratio: '按画幅分别留白',
}
const algorithm = 'layout-fit/1'
const median = (values) => {
  const xs = values.toSorted((a, b) => a - b)
  const mid = Math.floor(xs.length / 2)
  return xs.length % 2 ? xs[mid] : Math.round((xs[mid - 1] + xs[mid]) / 2)
}

export const canonical = (x) =>
  JSON.stringify(x, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  )

export async function digest(data) {
  const raw = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(data)))
  return Array.from(new Uint8Array(raw), (x) => x.toString(16).padStart(2, '0')).join('')
}

export function sceneKey(shot) {
  const { id, ...content } = shot
  return canonical(content)
}

function observe({ shot, shift }) {
  validate(shot)
  const before = inspect(shot),
    after = inspect(shot, shift)
  check(Number.isInteger(shift) && shift * direction(shot) > 0, 'expected an inward correction')
  check(fixable(shot, before), 'original must have a visible caption conflict')
  check(after.safe && after.gap !== null, 'correction still fails validation')
  check(after.gap <= 140, 'excessive margin: check the correction')
  return { shot, move: Math.abs(shift), gap: before.gap, clearance: after.gap }
}

function moveFor(rule, shot, measurement) {
  switch (rule.family) {
    case 'shift':
      return rule.parameter
    case 'anchor':
      return rule.parameter - shot.inset
    case 'clearance':
      return rule.parameter - measurement.gap
    case 'ratio':
      return rule.parameter[shot.ratio] - measurement.gap
    default:
      throw new Error('unknown learner family')
  }
}

// Estimate each transform directly from accepted edits. Measure fit in output pixels.
// A prior learned from completed exercises may break ties; it cannot override a better fit.
export function fit(examples, prior = families) {
  check(Array.isArray(examples) && examples.length >= 1 && examples.length <= 32, 'expected 1–32 examples')
  check(
    Array.isArray(prior) && prior.length === families.length && families.every((x) => prior.includes(x)),
    'invalid prior',
  )
  const seen = new Set(),
    shapes = new Set(),
    scenes = examples.map(observe)
  const side = scenes[0].shot.side
  for (const { shot } of scenes) {
    check(shot.side === side, 'teach each subtitle edge separately')
    check(!seen.has(shot.id) && !shapes.has(sceneKey(shot)), 'duplicate teaching shot')
    seen.add(shot.id)
    shapes.add(sceneKey(shot))
  }
  const candidates = prior
    .map((family) => {
      const parameter = median(
        scenes.map((x) =>
          family === 'shift' ? x.move : family === 'anchor' ? x.shot.inset + x.move : x.clearance,
        ),
      )
      const rule = { side, family, parameter }
      const error = scenes.reduce((sum, x) => sum + Math.abs(moveFor(rule, x.shot, x) - x.move), 0)
      return { ...rule, error }
    })
    .sort((a, b) => a.error - b.error)
  // Only split after a simple model fails the preset fit threshold. Each leaf
  // needs two meaningfully different layouts, never two renamed copies.
  if (candidates[0].error > 10 * scenes.length) {
    const ratios = ['16:9', '9:16']
    const groups = ratios.map((r) => scenes.filter((x) => x.shot.ratio === r))
    if (groups.every((g) => new Set(g.map((x) => canonical([x.shot.inset, x.gap]))).size >= 2)) {
      const parameter = Object.fromEntries(groups.map((g, i) => [ratios[i], median(g.map((x) => x.clearance))]))
      const error = scenes.reduce((n, x) => n + Math.abs(x.clearance - parameter[x.shot.ratio]), 0)
      candidates.push({ side, family: 'ratio', parameter, error })
      candidates.sort((a, b) => a.error - b.error)
    }
  }
  return candidates
}

// Used only in the one-example transfer comparison, never to bypass promotion.
export function updatePrior(history) {
  if (!history.length) return [...families]
  const loss = Object.fromEntries(families.map((x) => [x, 0]))
  for (const examples of history) {
    check(examples.length >= 2, 'need more than one observation to learn a prior')
    for (const fitRule of fit(examples))
      if (families.includes(fitRule.family)) loss[fitRule.family] += fitRule.error / examples.length
  }
  return families.toSorted((a, b) => loss[a] - loss[b])
}

export async function propose(examples, prior = families) {
  check(examples.length >= 2, 'two independent corrections required for release')
  const ranked = fit(examples, prior)
  // Changing only the words cannot distinguish constant motion from a responsive margin.
  const geometries = examples.map(({ shot }) => canonical([shot.inset, inspect(shot).gap]))
  check(new Set(geometries).size >= 2, 'need distinct layouts, not different text alone')
  const best = ranked[0]
  const recipe = {
    algorithm,
    side: best.side,
    family: best.family,
    parameter: best.parameter,
    sources: examples.map((e) => e.shot.id),
    examplesHash: await digest(examples),
    prior: [...prior],
    ranked,
  }
  return { ...recipe, id: await digest(recipe) }
}

export function decide(shot, rule, { force = false } = {}) {
  const before = inspect(shot)
  const skip = (reason, attempted = 0) => ({
    reason,
    attempted,
    shift: 0,
    applied: false,
    before,
    after: before,
  })
  if (!rule) return skip('no-skill')
  if (rule.side !== shot.side) return skip('wrong-side')
  if (before.gap === null) return skip('not-concurrent')
  if (shot.side !== shot.anchor) return skip('another-edge')
  if (!force && !fixable(shot, before)) return skip(before.safe ? 'already-safe' : 'needs-review')
  const amount = moveFor(rule, shot, before)
  if (!Number.isInteger(amount) || amount <= 0) return skip('no-inward-change')
  const shift = direction(shot) * amount
  if (amount > MAX_MOVE) return skip('budget-exceeded', shift)
  const after = inspect(shot, shift)
  if (!after.safe || after.activeFrames !== before.activeFrames || after.gap > 140)
    return skip('unsafe-change', shift)
  return { reason: 'applied', attempted: shift, shift, applied: true, before, after }
}

export function auto(shot, library) {
  validate(shot)
  const rule = library[shot.side]
  const choice = decide(shot, rule)
  return { ...choice, matched: rule?.id ?? null, used: choice.applied ? rule.id : null }
}

export function splitCheck(groups) {
  const ids = new Set(),
    contents = new Set()
  for (const shots of groups)
    for (const shot of shots) {
      validate(shot)
      const key = sceneKey(shot)
      check(!ids.has(shot.id) && !contents.has(key), 'data overlap on ' + shot.id)
      ids.add(shot.id)
      contents.add(key)
    }
}

// Perturb the development layouts only. Never accept a scene-dependent regression
// on a solvable variant just because the handful of seed examples were all easy.
function stressCheck(rule, suite) {
  const checks = []
  for (const base of suite) {
    if (base.side !== rule.side || !fixable(base, inspect(base))) continue
    for (const lift of [0, 52, 104, 156, 208, 260]) {
      for (const lines of [1, 2]) {
        const s = { ...base, lift, caption: lines === 1 ? ['短字幕'] : ['第一行', '第二行'] }
        const raw = inspect(s)
        if (!raw.safe && fixedRule(s) === 0) continue
        const d = decide(s, rule)
        checks.push({ seed: s.id, lift, lines, ok: d.after.safe && (!raw.safe || d.shift === 0) })
      }
    }
  }
  return { count: checks.length, failures: checks.filter((x) => !x.ok) }
}

export async function grade(rule, examples, suite) {
  check(Array.isArray(suite) && suite.length >= 4 && suite.length <= 128, 'expected validation cases')
  const rebuilt = await propose(examples, rule.prior)
  check(canonical(rebuilt) === canonical(rule), 'candidate does not match evidence')
  splitCheck([examples.map((e) => e.shot), suite])
  const results = suite.map((shot) => {
    const d = decide(shot, rule)
    const target = shot.side === rule.side && fixable(shot, d.before)
    return {
      id: shot.id,
      target,
      safeBefore: d.before.safe,
      safeAfter: d.after.safe,
      active: d.applied,
      shift: d.shift,
      why: d.reason,
      gap: d.after.gap,
    }
  })
  const targets = results.filter((x) => x.target)
  const controls = results.filter((x) => x.safeBefore)
  const fixed = targets.filter((x) => x.active && x.safeAfter).length
  const regressions = results.filter((x) => (!x.target && x.active) || (x.safeBefore && !x.safeAfter)).length
  const maxError = rule.ranked[0].error / examples.length
  const coverage =
    rule.family !== 'ratio' ||
    ['16:9', '9:16'].every((r) => suite.some((shot, i) => shot.ratio === r && results[i].target))
  const approved = examples.every((e) => decide(e.shot, rule).after.safe)
  const stress = stressCheck(rule, suite)
  const passed =
    coverage &&
    approved &&
    targets.length >= 2 &&
    controls.length >= 2 &&
    fixed === targets.length &&
    regressions === 0 &&
    maxError <= 10 &&
    !stress.failures.length
  return {
    algorithm,
    ruleId: rule.id,
    suiteHash: await digest(suite),
    safeGap: SAFE_GAP,
    targets: targets.length,
    controls: controls.length,
    fixed,
    regressions,
    meanFitError: maxError,
    stress,
    passed,
    results,
  }
}

export function empty() {
  return { schema: 1, history: [] }
}

// Rebuild the decision chain on each import, including the original gates. Hashing gives
// reproducibility, not authentication. An untrusted JSON file is never an authority.
export async function replay(book, suite) {
  check(
    book?.schema === 1 && Array.isArray(book.history) && book.history.length <= 64,
    'invalid or too long history',
  )
  const stack = []
  let previous = null
  for (const event of book.history) {
    const { hash, ...entry } = event
    check(hash === (await digest(entry)) && entry.previous === previous, 'history digest mismatch')
    if (entry.action === 'promote') {
      const prior = updatePrior(stack.map((item) => item.examples))
      check(canonical(entry.rule.prior) === canonical(prior), 'unexpected learning order')
      const evidence = await grade(entry.rule, entry.examples, suite)
      check(evidence.passed && canonical(evidence) === canonical(entry.evidence), 'gate is stale or failed')
      check(!stack.some((x) => x.rule.id === entry.rule.id), 'duplicate promotion')
      checkOlderVersions(stack, entry.rule)
      stack.push(entry)
    } else {
      check(
        entry.action === 'rollback' && stack.length && entry.target === stack.at(-1).rule.id,
        'rollback target mismatch',
      )
      stack.pop()
    }
    previous = hash
  }
  const library = {}
  for (const item of stack) {
    check(SIDES.includes(item.rule.side), 'invalid edge')
    library[item.rule.side] = item.rule
  }
  return { library, stack, head: previous, prior: updatePrior(stack.map((item) => item.examples)) }
}

async function append(book, entry) {
  check(book.history.length < 64, 'history is full; start a new local book')
  const event = { ...structuredClone(entry), hash: await digest(entry) }
  return { schema: 1, history: [...book.history, event] }
}

function checkOlderVersions(stack, rule) {
  const same = stack.filter((x) => x.rule.side === rule.side)
  check(
    !same.some((x) => x.rule.examplesHash === rule.examplesHash),
    'identical teaching evidence already active',
  )
  const all = same.flatMap((x) => x.examples)
  check(
    all.every((e) => decide(e.shot, rule).after.safe),
    'new version breaks a previous correction',
  )
}

export async function promote(book, examples, suite) {
  const state = await replay(book, suite)
  const rule = await propose(examples, state.prior)
  const evidence = await grade(rule, examples, suite)
  check(
    evidence.passed,
    'gate rejected candidate: ' +
      evidence.fixed +
      '/' +
      evidence.targets +
      ' corrected, ' +
      evidence.regressions +
      ' regressions, ' +
      evidence.stress.failures.length +
      ' stress failures, fit MAE ' +
      evidence.meanFitError,
  )
  checkOlderVersions(state.stack, rule)
  return append(book, { previous: state.head, action: 'promote', rule, examples, evidence })
}

export async function undo(book, suite) {
  const { stack, head } = await replay(book, suite)
  check(stack.length, 'nothing to roll back')
  return append(book, { previous: head, action: 'rollback', target: stack.at(-1).rule.id })
}
