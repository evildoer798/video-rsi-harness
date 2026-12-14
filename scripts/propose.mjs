// Optional, local only. Use with an explicitly started llama.cpp server bound to loopback.
// Never send a user's shot, private prompt, environment, or file path. Read only bench/cases.
import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { parseArgs } from 'node:util'
import { cases } from '../bench/cases.mjs'
import { validate, check, dimensions, layout } from '../src/geometry.mjs'

const { values } = parseArgs({
  options: {
    port: { type: 'string', default: '18653' },
    out: { type: 'string', default: 'out/proposals.json' },
    model: { type: 'string', default: 'local-layout' },
    'model-sha': { type: 'string' },
    build: { type: 'string' },
  },
})
check(/^\d{4,5}$/.test(values.port) && +values.port <= 65535, 'invalid local port')
check(/^[a-f0-9]{64}$/i.test(values['model-sha'] || ''), 'provide --model-sha for the exact GGUF')
check(!!values.build, 'provide --build for the inference runtime')
const path = resolve(values.out)
await mkdir(dirname(path), { recursive: true })
const caseHash = createHash('sha256').update(JSON.stringify(cases)).digest('hex')
const prompt =
  '你是动效排版师。为一个五秒镜头选择标题组的初始位置和入场动幅。保持主体与字幕可读，避免遮挡，兼顾画面重心。标题组从指定边向内排，inset 是标题组最外缘离画面该边的距离。备选位置已经考虑常规安全边界。字幕有时会上提或下移，请依据时序和两者真实区域决定，尽量保留中央图案。仅返回 JSON，extra 是在常规距离上增加的像素，选 0、48、96、160 或 240。drift 是向外漂移的幅度，选 6、18 或 32。'
const sampling = { temperature: 0, seed: 4701, max_tokens: 72, stream: false }
const schema = {
  type: 'object',
  properties: {
    extra: { type: 'integer', enum: [0, 48, 96, 160, 240] },
    drift: { type: 'integer', enum: [6, 18, 32] },
  },
  required: ['extra', 'drift'],
  additionalProperties: false,
}
const setup = {
  caseHash,
  model: values.model,
  sha256: values['model-sha'].toLowerCase(),
  build: values.build,
  prompt,
  sampling,
  schema,
}
let rows = []
try {
  const old = JSON.parse(await readFile(path, 'utf8'))
  check(JSON.stringify(old.setup) === JSON.stringify(setup), 'refusing to mix experiments')
  rows = old.rows
  check(
    Array.isArray(rows) && rows.length <= cases.length && rows.every((r, i) => r.id === cases[i].id),
    'invalid resume file',
  )
} catch (e) {
  if (e.code !== 'ENOENT') throw e
}
for (const shot of cases.slice(rows.length)) {
  const { w, h } = dimensions(shot.ratio)
  const base = shot.anchor === 'bottom' ? (w > h ? 210 : 400) : w > h ? 130 : 150
  const { caption, label } = layout(shot, 60)
  const input = {
    尺寸: [w, h],
    标题: shot.title,
    数值: shot.value,
    指定边: shot.anchor,
    标题高度: label.h,
    常规距离: base,
    字幕: shot.caption,
    字幕上下界: shot.caption.length ? [caption.y, caption.y + caption.h] : null,
    标题帧: shot.labelTime,
    字幕帧: shot.captionTime,
  }
  const body = {
    model: setup.model,
    ...sampling,
    messages: [
      { role: 'system', content: prompt },
      { role: 'user', content: JSON.stringify(input) },
    ],
    response_format: { type: 'json_schema', json_schema: { name: 'placement', strict: true, schema } },
  }
  const response = await fetch('http://127.0.0.1:' + values.port + '/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(120000),
  })
  check(response.ok, 'local request failed: ' + response.status)
  const result = await response.json()
  const reply = result.choices?.[0]?.message?.content || ''
  const row = { id: shot.id, input, reply, tokens: result.usage?.completion_tokens ?? null }
  try {
    const { extra, drift } = JSON.parse(reply)
    check(
      schema.properties.extra.enum.includes(extra) && schema.properties.drift.enum.includes(drift),
      'bad values',
    )
    const draft = validate({ ...shot, inset: base + extra, drift })
    row.inset = draft.inset
    row.drift = draft.drift
  } catch {
    row.invalid = true
  }
  rows.push(row)
  await writeFile(path, JSON.stringify({ setup, rows }, null, 2) + '\n')
  console.log(rows.length + '/' + cases.length, shot.id, row.invalid ? 'invalid' : 'recorded')
}
