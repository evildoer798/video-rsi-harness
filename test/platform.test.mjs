import test from 'node:test'
import assert from 'node:assert/strict'
import { captionWindows, safeArea } from '../src/platform/contract.mjs'
import { extractObservations } from '../src/platform/observations.mjs'
import { 评多帧动态, 裁淡入淡出, 评落定停留 } from '../src/platform/motion.mjs'
import { serve } from '../scripts/serve.mjs'
import '../src/platform/layout.check.mjs'

test('caption timing carries gaps but never crosses the next cue', () => {
  assert.deepEqual(
    captionWindows([
      { start: 0, end: 1 },
      { start: 1.2, end: 2 },
      { start: 4, end: 5 },
    ]),
    [
      [0, 36],
      [36, 71],
      [120, 150],
    ],
  )
  assert.throws(() =>
    captionWindows([
      { start: 0, end: 2 },
      { start: 1, end: 3 },
    ]),
  )
  assert.equal(safeArea('16:9').字幕顶, 890)
  assert.equal(safeArea('9:16').字幕顶, 1550)
})
test('motion checks reject blank or unchanged pictures', () => {
  const a = Uint8Array.from([10, 20, 210, 232]),
    b = Uint8Array.from([210, 30, 10, 100])
  assert.equal(评多帧动态([a, a]).ok, false)
  assert.equal(评多帧动态([a, b]).ok, true)
  assert.equal(评多帧动态([]).ok, false)
  assert.equal(评落定停留([b, a, a, a, a, a]).ok, true)
  assert.equal(裁淡入淡出(Array(20).fill(a)).length, 17)
})
test('review leads discard raw data, unmeasured retries and unselected fixes', () => {
  const bad = { 做什么: '试渲', 结果: '能渲，量出 1 条毛病', 毛病: ['[进字幕区] private title'] }
  const good = { 做什么: '试渲', 结果: '过了' }
  const failed = { 做什么: '试渲', 结果: '过了（量没量成）' }
  const changed = { 调用: [bad, good], 结果: '现写第 2 版', 私有字段: 'private raw' }
  const log = {
    镜头: {
      '01': changed,
      '02': { ...changed, 结果: '现写第 1 版' },
      '03': { ...changed, 调用: [bad, failed] },
      '04': { ...changed, 小毛病: [{ 类: '进字幕区' }] },
      '05': { 调用: [good], 结果: '现写第 1 版' },
      系统: 'private',
    },
  }
  const r = extractObservations(log)
  assert.equal(r.count, 5)
  assert.equal(r.leads, 1)
  assert.equal(r.observations[0].disposition, 'inspect-frames-and-confirm')
  assert.ok(!JSON.stringify(r).includes('private'))
})
test('studio only serves explicitly listed assets and does not export by default', async () => {
  const s = await serve()
  try {
    for (const path of ['/', '/web/app.mjs', '/bench/reports/qwen.json']) {
      const r = await fetch(s.url + path)
      assert.equal(r.status, 200)
      await r.text()
    }
    for (const path of ['/.git/config', '/.local/book.json', '/cli.mjs', '/out/report.json', '/export.mp4']) {
      assert.equal((await fetch(s.url + path)).status, 404)
    }
  } finally {
    await s.close()
  }
})
test('local export rejects requests without matching local origin', async () => {
  const s = await serve(0, { allowExport: true })
  try {
    assert.equal((await fetch(s.url + '/export.mp4', { method: 'POST', body: '{}' })).status, 403)
    const res = await fetch(s.url + '/export.mp4', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Local-Export': '1', Origin: s.url },
      body: '{}',
    })
    assert.equal(res.status, 400)
  } finally {
    await s.close()
  }
})
