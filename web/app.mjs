import { FPS, FRAMES, SAFE_GAP, inspect, validate, fixedRule, fixable, direction } from '../src/geometry.mjs'
import { gallery, lessons, validation } from '../src/fixtures.mjs'
import { empty, promote, undo, replay, auto, methodNames, sceneKey, fit } from '../src/learn.mjs'
import { teach } from '../src/benchmark.mjs'
import { paint } from '../src/paint.mjs'
import { cases } from '../bench/cases.mjs'

const $ = (id) => document.getElementById(id)
const all = (selector) => [...document.querySelectorAll(selector)]
const actions = { auto: '自动复用', fixed: '固定避让', manual: '手动修正' }
const storeKey = 'video-rsi-harness:v1'
const defaults = await teach(lessons, validation)
let personal = empty(),
  waiting = { top: [], bottom: [] }
let shelf = 'demo',
  state,
  mode = 'auto',
  selected = gallery[0],
  current,
  currentShift = 0,
  manual = 0
let step = 80,
  playing = false,
  started = 0,
  raf,
  timer,
  exporting = false,
  valid = true
const edgeName = (side) => (side === 'bottom' ? '底部' : '顶部')
const displacement = (d) => (d === 0 ? '保持原位' : (d > 0 ? '下移 ' : '上移 ') + Math.abs(d) + ' px')

function show(message) {
  clearTimeout(timer)
  $('toast').textContent = message
  $('toast').hidden = false
  timer = setTimeout(() => ($('toast').hidden = true), 4800)
}
function el(type, txt, className) {
  const n = document.createElement(type)
  if (txt !== undefined) n.textContent = txt
  if (className) n.className = className
  return n
}
function fileDownload(blob, name) {
  const a = el('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
const jsonDownload = (obj, name) =>
  fileDownload(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }), name)
function showPage(id) {
  if (id !== 'compare') pause()
  all('main>section').forEach((s) => {
    s.hidden = s.id !== id
  })
  all('[data-page]').forEach((b) =>
    b.dataset.page === id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'),
  )
  if (id === 'library') showBook()
  window.scrollTo({ top: 0 })
}
function persist(next, queue = waiting) {
  localStorage.setItem(storeKey, JSON.stringify({ book: next, waiting: queue }))
  personal = next
  waiting = queue
}
async function useShelf(name) {
  const next = await replay(name === 'demo' ? defaults : personal, validation)
  shelf = name
  state = next
  $('source').value = shelf
  all('[data-shelf]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.shelf === shelf)))
  setMode('auto')
  showBook()
}

function thumbnails() {
  gallery.forEach((s, i) => {
    const b = el('button')
    b.dataset.id = s.id
    const canvas = el('canvas')
    canvas.width = s.ratio === '16:9' ? 240 : 135
    canvas.height = s.ratio === '16:9' ? 135 : 240
    canvas.setAttribute('aria-hidden', 'true')
    paint(canvas, s, 12)
    const label = el('span', s.title)
    label.append(el('small', String(i + 1).padStart(2, '0') + ' / ' + s.ratio))
    b.append(canvas, label)
    b.onclick = () => select(s)
    $('strip').append(b)
  })
}
function select(s) {
  valid = true
  selected = s
  current = structuredClone(s)
  for (const k of ['title', 'value', 'ratio', 'side']) $(k).value = current[k]
  $('caption').value = current.caption.join('\n')
  all('#strip button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === s.id)))
  pause()
  step = 80
  manual = 0
  setMode('auto')
}
function draw() {
  if (!current) return
  for (const [id, shift] of [
    ['before', 0],
    ['after', currentShift],
  ]) {
    const v = current.ratio === '9:16',
      target = $(id)
    if (target.width !== (v ? 540 : 960)) {
      target.width = v ? 540 : 960
      target.height = v ? 960 : 540
    }
    paint(target, current, step, shift, { guides: $('guides').checked })
  }
  $('scrub').value = step
  $('timer').textContent = (step / FPS).toFixed(2).padStart(5, '0')
}
function start() {
  if (playing) return
  if (step >= FRAMES - 1) step = 0
  playing = true
  started = performance.now() - (step / FPS) * 1000
  $('play').setAttribute('aria-label', '暂停')
  $('playIcon').setAttribute('d', 'M6 4h4v16H6zM14 4h4v16h-4z')
  const tick = (now) => {
    if (!playing) return
    const f = Math.min(FRAMES - 1, Math.floor(((now - started) * FPS) / 1000))
    if (f !== step) {
      step = f
      draw()
    }
    if (step >= FRAMES - 1) pause()
    else raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
}
function pause() {
  cancelAnimationFrame(raf)
  playing = false
  $('play').setAttribute('aria-label', '播放')
  $('playIcon').setAttribute('d', 'M6 3L21 12 6 21Z')
}
function setMetric(id, report) {
  $(id).classList.toggle('bad', !report.safe)
  $(id).textContent = report.outside
    ? '超出画面'
    : report.gap === null
      ? '无同时显示'
      : report.overlapFrames
        ? '相交 ' + report.overlapFrames + ' 帧'
        : report.tightFrames
          ? '进入预留区'
          : '最小留白 ' + report.gap + ' px'
}
function setMode(name) {
  if (name === 'manual' && mode !== 'manual') manual = currentShift
  mode = name
  all('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)))
  refresh()
}

function refresh() {
  if (!state || !current) return
  const result = auto(current, state.library)
  const before = result.before
  currentShift = mode === 'manual' ? manual : mode === 'fixed' ? fixedRule(current) : result.shift
  const after = inspect(current, currentShift)
  $('stage').classList.toggle('portrait', current.ratio === '9:16')
  $('afterName').textContent = actions[mode]
  setMetric('rawLabel', before)
  setMetric('newLabel', after)
  const side = current.side,
    count = waiting[side].length
  const error = !after.safe
  const label = displacement(currentShift)
  document.querySelector('.signal').classList.toggle('problem', error)
  $('verdict').textContent = error
    ? '标题组仍需调整'
    : currentShift
      ? label + '，留白 ' + after.gap + ' px'
      : '当前镜头无需移动'
  const method = state.library[side]
  $('reason').textContent =
    mode === 'manual'
      ? '只移动标题组，字幕、字号和时长保持不变。'
      : mode === 'fixed'
        ? '固定规则按字幕实际占位预留 ' + SAFE_GAP + ' px。'
        : result.applied
          ? '使用' +
            edgeName(side) +
            '字幕经验，来自 ' +
            method.sources.length +
            ' 次修订。位置按每帧动画计算。'
          : before.safe
            ? '现有位置合格，未执行修正。'
            : result.reason === 'no-skill'
              ? '这本经验库还没有' + edgeName(side) + '字幕经验。切到手动修正，记录两个不同镜头。'
              : '经验超出适用范围，请手动检查。'
  $('move').value = currentShift
  $('amount').textContent = label
  $('shape').textContent = current.ratio + ' · ' + edgeName(side) + '字幕'
  const canTeach =
    valid &&
    mode === 'manual' &&
    fixable(current, before) &&
    !error &&
    after.gap <= 140 &&
    currentShift * direction(current) > 0
  $('accept').disabled = !canTeach
  $('shotJson').disabled = !valid
  $('export').disabled = exporting || !valid || error
  $('teachHint').textContent = !valid
    ? '输入不合法，预览保留上一份有效内容。'
    : mode !== 'manual'
      ? '想让系统记住你的留白偏好？拖动位移滑杆，在两个不同镜头上确认修正。'
      : before.safe
        ? '原稿已合格。为避免误学，这条不进入修订库。'
        : '我的' +
          edgeName(side) +
          '经验已记录 ' +
          count +
          (count < 2 ? '/2' : '') +
          ' 条。' +
          (canTeach ? '可以确认这次调整。' : '请让标题组与字幕间保留 16 至 140 px。')
  draw()
}
function edit() {
  const copy = { ...current }
  for (const k of ['title', 'value', 'ratio', 'side']) copy[k] = $(k).value.trim()
  copy.caption = $('caption')
    .value.split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
  if (copy.side !== current.side || copy.ratio !== current.ratio) {
    copy.anchor = copy.side
    copy.inset =
      copy.side === 'bottom' ? (copy.ratio === '16:9' ? 258 : 450) : copy.ratio === '16:9' ? 198 : 240
    manual = 0
  }
  try {
    validate(copy)
    valid = true
    current = copy
  } catch {
    valid = false
  }
  refresh()
}
async function accept() {
  if ($('accept').disabled) return
  const side = current.side,
    p = waiting[side]
  const shot = structuredClone(current)
  if (p.some((x) => sceneKey(x.shot) === sceneKey(shot)))
    return show('已经记录过这个镜头。请换一个内容和布局。')
  if (p.length >= 8) return show('已有 8 个待复核样本。请先在经验库清理不适用的样本。')
  shot.id = 'edit-' + crypto.randomUUID().slice(0, 12)
  const next = [...p, { shot, shift: currentShift }]
  if (next.length === 1) {
    persist(personal, { ...waiting, [side]: next })
    refresh()
    show('已记录第一个修订。请换另一个' + edgeName(side) + '字幕镜头。')
    return
  }
  try {
    const book = await promote(personal, next, validation)
    persist(book, { ...waiting, [side]: [] })
    await useShelf('personal')
    show('独立检查通过，已启用你的新经验。')
  } catch (e) {
    if (e.message.includes('gate rejected')) {
      persist(personal, { ...waiting, [side]: next })
      refresh()
      show('统一规则还不可靠，保留原版。横竖屏各积累两种不同布局后，会尝试分画幅学习。')
    } else
      show(
        e.message.includes('distinct layouts')
          ? '只换文字不能验证排版经验。请换另一种布局。'
          : '修订未通过检查，已保留旧版本。请核对样本。',
      )
  }
}
function showBook() {
  if (!state) return
  $('rules').replaceChildren()
  for (const side of ['bottom', 'top']) {
    const r = state.library[side]
    const card = el('article', undefined, 'rule')
    card.append(el('h2', edgeName(side) + '字幕'))
    if (r) {
      const item = state.stack.findLast((x) => x.rule.id === r.id)
      card.append(el('div', r.id.slice(0, 12) + ' / 已启用', 'mono'))
      const ranking = el('ol')
      for (const h of r.ranked)
        ranking.append(
          el(
            'li',
            methodNames[h.family] + ' · 示范平均误差 ' + (h.error / r.sources.length).toFixed(1) + ' px',
          ),
        )
      const param =
        r.family === 'ratio' ? '横屏 ' + r.parameter['16:9'] + ' px、竖屏 ' + r.parameter['9:16'] : r.parameter
      card.append(
        ranking,
        el(
          'p',
          '采用' +
            methodNames[r.family] +
            '，参数 ' +
            param +
            ' px。开发检查修正了 ' +
            item.evidence.fixed +
            ' 个目标镜头，新增问题 ' +
            item.evidence.regressions +
            ' 个。',
        ),
      )
      card.append(el('p', '教学内容　' + item.examples.map((e) => e.shot.title).join(' / ')))
    } else card.append(el('p', '尚未学到可用经验。请在对照页手动修正两个不同的冲突镜头。'))
    if (shelf === 'personal' && waiting[side].length) {
      for (const pending of waiting[side]) {
        const remove = el('button', '移除此样本', 'link')
        remove.onclick = () => {
          persist(personal, { ...waiting, [side]: waiting[side].filter((x) => x !== pending) })
          showBook()
          refresh()
        }
        card.append(
          el(
            'p',
            '待复核　' + pending.shot.title + ' · ' + pending.shot.ratio + ' · ' + displacement(pending.shift),
          ),
          remove,
        )
      }
    }
    $('rules').append(card)
  }
  const history = shelf === 'personal' ? personal.history : defaults.history
  $('events').replaceChildren(
    ...history.map((e, i) =>
      el(
        'li',
        String(i + 1).padStart(2, '0') +
          '　' +
          (e.action === 'promote'
            ? '启用' +
              edgeName(e.rule.side) +
              '经验　' +
              methodNames[e.rule.family] +
              '　' +
              e.rule.id.slice(0, 12)
            : '回退版本　' + e.target.slice(0, 12)),
      ),
    ),
  )
  if (!history.length) $('events').append(el('li', '暂无已启用的记录', 'empty'))
  $('undo').disabled = shelf !== 'personal' || !state.stack.length
}
async function results() {
  const [report, plans, { cases }] = await Promise.all([
    fetch('/bench/reports/qwen.json').then((r) => r.json()),
    fetch('/bench/qwen-layouts.json').then((r) => r.json()),
    import('/bench/cases.mjs'),
  ])
  for (const [key, name] of Object.entries({
    baseline: '模型原稿',
    fixed: '固定避让',
    supplied: '指定经验',
    automatic: '自动复用',
  })) {
    const score = report.scores[key],
      block = el('div', undefined, 'metric')
    block.append(
      el('h2', name),
      el('b', score.safe + '/' + score.total),
      el('span', '相交 ' + score.overlapFrames + ' 帧 · 误改 ' + score.unnecessary + ' 条'),
    )
    $('totals').append(block)
  }
  for (const [i, row] of report.rows.entries()) {
    const shot = { ...cases[i], inset: plans.rows[i].inset, drift: plans.rows[i].drift }
    const tr = el('tr'),
      name = el('button', shot.title, 'link')
    name.onclick = async () => {
      valid = true
      await useShelf('demo')
      select(shot)
      showPage('compare')
    }
    tr.append(el('td'))
    tr.firstChild.append(name)
    for (const x of [
      row.ratio,
      row.baseline.overlapFrames,
      row.automatic.overlapFrames,
      displacement(row.automatic.shift),
    ])
      tr.append(el('td', x))
    $('resultsTable').append(tr)
  }
}
$('play').onclick = () => (playing ? pause() : start())
$('scrub').oninput = () => {
  pause()
  step = +$('scrub').value
  draw()
}
$('guides').onchange = draw
$('reset').onclick = () => {
  valid = true
  select(selected)
}
$('move').oninput = () => {
  mode = 'manual'
  manual = +$('move').value
  setMode('manual')
}
$('source').onchange = () => useShelf($('source').value)
$('accept').onclick = () => accept().catch((e) => show(e.message))
$('detail').onclick = () => showPage('library')
$('undo').onclick = async () => {
  try {
    persist(await undo(personal, validation))
    await useShelf('personal')
    show('个人经验已回退。')
  } catch (e) {
    show(e.message)
  }
}
$('bookJson').onclick = () => jsonDownload(shelf === 'demo' ? defaults : personal, 'video-rsi-book.json')
$('shotJson').onclick = () => jsonDownload(current, current.id + '.json')
$('import').onclick = () => $('file').click()
$('file').onchange = async () => {
  try {
    const f = $('file').files[0]
    if (!f || f.size > 5_000_000) throw Error('bad size')
    const book = JSON.parse(await f.text())
    await replay(book, validation)
    if (personal.history.length && !confirm('用导入的经验替换当前个人经验？建议先导出留存。')) return
    persist(book)
    await useShelf('personal')
    show('经验已重新校验并载入。')
  } catch {
    show('导入失败，请核对文件和验证版本。原经验未改动。')
  } finally {
    $('file').value = ''
  }
}
$('export').onclick = async () => {
  if (exporting) return
  exporting = true
  pause()
  refresh()
  const btn = $('export'),
    name = current.id
  const caption = btn.lastChild
  const original = caption.textContent
  caption.textContent = '正在出片…'
  try {
    const res = await fetch('/export.mp4', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Local-Export': '1' },
      body: JSON.stringify({ shot: current, shift: currentShift }),
    })
    if (!res.ok) throw Error(await res.text())
    fileDownload(await res.blob(), name + '.mp4')
    show('已生成 5 秒 MP4，包含合成音轨。')
  } catch (e) {
    show(e.message)
  } finally {
    caption.textContent = original
    exporting = false
    refresh()
  }
}
for (const k of ['title', 'value', 'caption', 'side', 'ratio']) $(k).oninput = edit
all('[data-page]').forEach((b) => (b.onclick = () => showPage(b.dataset.page)))
all('[data-mode]').forEach((b) => (b.onclick = () => setMode(b.dataset.mode)))
all('[data-shelf]').forEach((b) => (b.onclick = () => useShelf(b.dataset.shelf)))
all('.back').forEach((b) => (b.onclick = () => showPage('compare')))
document.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !$('compare').hidden && e.target === document.body) {
    e.preventDefault()
    $('play').click()
  }
})
try {
  const data = JSON.parse(localStorage.getItem(storeKey) || 'null')
  if (data) {
    await replay(data.book, validation)
    for (const side of ['bottom', 'top']) {
      const queue = data.waiting[side]
      if (!Array.isArray(queue) || queue.length > 8) throw Error('bad queue')
      if (queue.length) fit(queue)
    }
    personal = data.book
    waiting = data.waiting
  }
} catch {
  show('本地记录未通过校验，保留原记录并使用示例。')
}
thumbnails()
await useShelf(personal.history.length ? 'personal' : 'demo')
select(gallery[0])
await results()
