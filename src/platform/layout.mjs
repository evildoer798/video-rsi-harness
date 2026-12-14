// Adapted from the short-video platform by KoroLiu and contributors.
// Modified for standalone use by the Video RSI Harness contributors. See NOTICE.
// 门槛的出处：字高 ≥ 画面短边 2.6%、3 秒不动、一行字停留不够读，照 HyperFrames 的 check；读字速度「字数 ÷ 4.5 + 1.5 秒」照 explainroo 的 readcheck；
// 明暗比 3 照 WCAG 大字的底线；贴边按当前画幅的安全区。

export const 默认门槛 = {
  字高: 0.026, // 字号至少是画面短边的这么多（竖屏 1080 宽约 28 像素）
  明暗比: 3, // 字和它底下的底色，亮的比暗的至少这么多倍（WCAG 大字的底线）
  每秒字数: 4.5, // 读字速度
  读字加秒: 1.5, // 再加这么多秒才算读得完
  不动秒: 3, // 画面连着这么多秒一点没变算「不动」
  贴边容差: 4, // 字出了安全区这么多像素以内不算
  压住占比: 0.2, // 一块字被盖住的取样点占这么多以上算「压住」
  最多几条: 10, // 一个镜头最多报几条（先报重的）
}

const 次序 = ['出画', '进字幕区', '压住', '字太小', '看不清', '贴边', '读不完', '不动']
const 秒 = (frame, fps) => Math.round((frame / fps) * 10) / 10
const 引 = (t) => `「${String(t).slice(0, 16)}${String(t).length > 16 ? '…' : ''}」`

function 并(boxes) {
  const x = Math.min(...boxes.map((b) => b[0]))
  const y = Math.min(...boxes.map((b) => b[1]))
  const r = Math.max(...boxes.map((b) => b[0] + b[2]))
  const d = Math.max(...boxes.map((b) => b[1] + b[3]))
  return [x, y, r - x, d - y]
}
const 面积 = (b) => Math.max(0, b[2]) * Math.max(0, b[3])
function 交(a, b) {
  const x = Math.max(a[0], b[0])
  const y = Math.max(a[1], b[1])
  const r = Math.min(a[0] + a[2], b[0] + b[2])
  const d = Math.min(a[1] + a[3], b[1] + b[3])
  return r > x && d > y ? [x, y, r - x, d - y] : null
}
const 在哪 = (b) => `（左上角 ${b[0]},${b[1]}，${b[2]}×${b[3]}）`

/** 亮度 0~255（灰度图的值，近似 sRGB）→ 相对亮度 0~1（WCAG 的算法）。 */
function 相对亮度(v) {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

/**
 * 一块字和底色的明暗比：在字的框里取样，中位数当底色，离它远的那头（亮的 3% 或暗的 3%）当字，算 WCAG 的对比度。
 * gray：这一帧的灰度像素（Buffer，W×H 个字节）。框里取不到像素返回 null。
 */
export function 明暗比(gray, W, H, boxes) {
  const vals = []
  for (const [x, y, w, h] of boxes) {
    const x0 = Math.max(0, Math.round(x))
    const y0 = Math.max(0, Math.round(y))
    const x1 = Math.min(W, Math.round(x + w))
    const y1 = Math.min(H, Math.round(y + h))
    const step = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 4000)))
    for (let yy = y0; yy < y1; yy += step) for (let xx = x0; xx < x1; xx += step) vals.push(gray[yy * W + xx])
  }
  if (vals.length < 20) return null
  vals.sort((a, b) => a - b)
  const at = (p) => vals[Math.min(vals.length - 1, Math.floor(p * vals.length))]
  const mid = at(0.5)
  const lo = at(0.03)
  const hi = at(0.97)
  const far = hi - mid >= mid - lo ? hi : lo
  const [a, b] = [相对亮度(mid), 相对亮度(far)]
  return Math.round(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)) * 10) / 10
}

/**
 * 判截图那几帧（细量）。frames：[{帧, W, H, 安全, 字:[{字,框,透明,字号,点,盖,垫}], 图形:[{是,框}]}]；
 * grays：{帧号: 灰度 Buffer}（没有就不查明暗）；交回 [{类, 键, 说, 帧}]（还没合并）。
 */
export function 判细(frames, grays, 门槛, fps) {
  const g = { ...默认门槛, ...门槛 }
  const out = []
  const add = (类, 键, 说, 帧, 总说 = '') => out.push({ 类, 键: `${类}|${键}`, 说, 帧, 总说 })
  for (const m of frames) {
    if (!m || m.出错 || !m.字) continue
    const { W, H, 安全 } = m
    const 画面 = [0, 0, W, H]
    const 最小字号 = g.字高 * Math.min(W, H)
    for (const t of m.字) {
      if (!(t.透明 >= 0.5) || !t.框.length) continue
      const b = 并(t.框)
      const 屏上 = 交(b, 画面)
      if (!屏上) continue
      // 出画：字的框伸出画面
      const 左 = -b[0]
      const 右 = b[0] + b[2] - W
      const 上 = -b[1]
      const 下 = b[1] + b[3] - H
      const 出 = Math.max(左, 右, 上, 下)
      if (出 > 2) {
        const 边 = 出 === 左 ? '左' : 出 === 右 ? '右' : 出 === 上 ? '上' : '下'
        add('出画', t.字, `字${引(t.字)}伸出画面${边}边约 ${Math.round(出)} 像素，被切掉了${在哪(b)}`, m.帧)
      } else if (
        b[0] < 安全.x0 - g.贴边容差 ||
        b[0] + b[2] > 安全.x1 + g.贴边容差 ||
        b[1] < 安全.y0 - g.贴边容差
      ) {
        const 边 =
          b[0] < 安全.x0 - g.贴边容差
            ? `左边（安全区从 x=${安全.x0} 起）`
            : b[0] + b[2] > 安全.x1 + g.贴边容差
              ? `右边（安全区到 x=${安全.x1}）`
              : `上边（安全区从 y=${安全.y0} 起）`
        add('贴边', t.字, `字${引(t.字)}出了安全区，贴着${边}${在哪(b)}`, m.帧)
      }
      // 字幕区：字幕顶往下留给字幕
      if (b[1] + b[3] > 安全.字幕顶 + g.贴边容差) {
        add(
          '进字幕区',
          t.字,
          `字${引(t.字)}伸进了字幕区（y=${安全.字幕顶} 往下留给字幕），下沿到 y=${b[1] + b[3]}${在哪(b)}`,
          m.帧,
        )
      }
      // 压住：被别的东西盖住、或一半压在图形上
      // 一样的字叠两层是做发光、描边的常用法，不算；压在下面的只算字（压在色块、图形上多半是故意的，量出来错报太多，11-16 拿彩票 10 个镜头试过）
      const 同字 = (x) => x && x.是 === `字「${t.字.slice(0, 14)}」`
      // 两块字叠在几乎同一个框里（重合 80% 以上）也是故意的：辉光管十个数字电极叠在一根管里、翻牌的前后两面
      // 同一位置的数字可能用多层实现。
      const 原地叠 = (o) => {
        if (o === t || o.框.length !== 1 || t.框.length !== 1) return false
        const 叠 = 交(t.框[0], o.框[0])
        return Boolean(叠) && 面积(叠) >= 0.8 * Math.max(面积(t.框[0]), 面积(o.框[0]))
      }
      const 叠在原地 = (x) =>
        Boolean(x?.是.startsWith('字「')) &&
        m.字.some((o) => x.是 === `字「${o.字.slice(0, 14)}」` && 原地叠(o))
      const 底层 = m.字.some(原地叠) // 一叠里没点亮的那几个本来就暗，不报看不清
      if (t.点 >= 2 && t.盖 && !同字(t.盖) && !叠在原地(t.盖) && t.盖.点 / t.点 >= g.压住占比) {
        add(
          '压住',
          t.字,
          `字${引(t.字)}被${t.盖.是}盖住了约 ${Math.round((100 * t.盖.点) / t.点)}%${在哪(b)}`,
          m.帧,
        )
      } else if (
        t.点 >= 2 &&
        t.垫 &&
        t.垫.是.startsWith('字「') &&
        !同字(t.垫) &&
        t.垫.点 / t.点 >= g.压住占比 &&
        t.垫.点 / t.点 <= 1 - g.压住占比
      ) {
        add('压住', t.字, `字${引(t.字)}一半压在${t.垫.是}上，两块字叠在一起${在哪(b)}`, m.帧)
      }
      // 字太小（留半个像素：渲出来 28 和门槛 28.08 不算小）
      if (t.字号 < 最小字号 - 0.5 && t.字.replace(/\s/g, '').length > 0) {
        add(
          '字太小',
          t.字,
          `字${引(t.字)}约 ${t.字号} 像素`,
          m.帧,
          `小于 ${Math.round(最小字号)} 像素（画面短边的 ${(g.字高 * 100).toFixed(1)}%）`,
        )
      }
      // 看不清：字和底色差太少
      const gray = grays?.[m.帧]
      if (gray && !底层 && t.字号 >= 最小字号 * 0.6) {
        const ratio = 明暗比(gray, W, H, t.框.map((x) => 交(x, 画面)).filter(Boolean))
        if (ratio !== null && ratio < g.明暗比) {
          add(
            '看不清',
            t.字,
            `字${引(t.字)}明暗比 ${ratio}${在哪(b)}`,
            m.帧,
            `和底色差太少，看不清（明暗比要 ${g.明暗比} 以上）`,
          )
        }
      }
    }
    for (const s of m.图形 || []) {
      const b = s.框
      const a = 面积(b)
      if (!a) continue
      const 里 = 交(b, 画面)
      const 外占 = 1 - (里 ? 面积(里) : 0) / a
      if (里 && 外占 >= 0.15) add('出画', s.是, `${s.是}有 ${Math.round(外占 * 100)}% 在画面外，被切掉了`, m.帧)
      // 11-29 Koro 拍板方案 A：图形/插画/卡片允许铺满延展到字幕背后（字幕自带衬底/黑影），不再把图形判成「进字幕区」，仅拦文字撞字幕
    }
  }
  return out
}

/** 一段字要读多少个「字」：汉字一个算一个，连着的字母数字每 4 个算一个（一个数、一个词读得快）。 */
export function 字数(t) {
  const s = String(t).replace(/\s+/g, '')
  const han = (s.match(/[㐀-鿿豈-﫿]/g) || []).length
  const runs = s.match(/[A-Za-z0-9.,%/:+\-×=]+/g) || []
  return han + runs.reduce((n, r) => n + Math.ceil(r.length / 4), 0)
}

/**
 * 判不截图的那些帧（粗量）：读不完、几秒不动。frames：[{帧, 字:[{位,字,在}], 指纹, 画布看不清}]，按帧号排好；
 * total：这个镜头一共几帧。交回 [{类, 键, 说, 帧}]。
 */
export function 判粗(frames, 门槛, fps, total) {
  const g = { ...默认门槛, ...门槛 }
  const list = frames.filter((m) => m && !m.出错 && Array.isArray(m.字)).sort((a, b) => a.帧 - b.帧)
  const out = []
  if (list.length < 2) return out
  const step = list.length > 1 ? list[1].帧 - list[0].帧 : 1
  // 读不完：同一块字连着在屏上的那段够不够读。认「同一块」：字一样（数字不算，滚动的数还是同一块），
  // 或者位置一样、字只是变长变短（打字机效果）。只按位置认不行：前面插进一块字，后面的位置全变了
  const 认 = (t) => String(t).replace(/[\d.,]+/g, '#')
  const runs = []
  let 开着 = []
  for (const m of list) {
    const next = []
    for (const t of m.字) {
      if (!t.在) continue
      const k = 认(t.字)
      const r = 开着.find(
        (x) =>
          !next.includes(x) &&
          (x.键 === k || (x.位 === t.位 && (t.字.startsWith(x.字) || x.字.startsWith(t.字)))),
      )
      if (r) {
        Object.assign(r, { 到: m.帧, 字: t.字, 键: k, 位: t.位 })
        next.push(r)
      } else {
        const fresh = { 从: m.帧, 到: m.帧, 字: t.字, 键: k, 位: t.位 }
        runs.push(fresh)
        next.push(fresh)
      }
    }
    开着 = next
  }
  for (const r of runs) {
    const n = 字数(r.字)
    if (n < 2) continue // 单个字（滚动的数字位、硬币上的「正」）不算
    const 停 = (r.到 - r.从 + step) / fps
    if (停 >= (0.9 * total) / fps) continue // 整个镜头都在：是镜头太短，不是字走得快
    const 要 = n / g.每秒字数 + g.读字加秒
    if (停 < 要) {
      add(
        out,
        '读不完',
        r.字,
        `字${引(r.字)}只在屏上约 ${停.toFixed(1)} 秒（第 ${秒(r.从, fps)}～${秒(r.到, fps)} 秒），${n} 个字要 ${要.toFixed(1)} 秒才读得完`,
        r.从,
      )
    }
  }
  // 几秒不动：指纹连着一样的那段
  if (!list.some((m) => m.画布看不清)) {
    let from = 0
    for (let i = 1; i <= list.length; i++) {
      if (i < list.length && list[i].指纹 === list[from].指纹) continue
      const a = list[from].帧
      const b = list[i - 1].帧
      const 长 = (b - a) / fps
      if (长 >= g.不动秒)
        add(
          out,
          '不动',
          `${a}`,
          `第 ${秒(a, fps)}～${秒(b, fps)} 秒（约 ${长.toFixed(1)} 秒）画面一点没变，超过 ${g.不动秒} 秒；这段要有点动静（推近、高亮、下一个元素进来都行）`,
          a,
        )
      from = i
    }
  }
  return out
}

function add(out, 类, 键, 说, 帧) {
  out.push({ 类, 键: `${类}|${键}`, 说, 帧 })
}

/**
 * 同一块东西同一种毛病，多帧只报一次（记下在哪几秒）。「字太小」「看不清」常常是一排同样的小字（号码球、刻度），
 * 一种合成一条、列出是哪几块；别的每种最多报 3 条。按轻重排、最多报 最多几条。交回 [{类, 说, 秒: [第几秒…]}]。
 */
export function 合并(items, 门槛, fps) {
  const g = { ...默认门槛, ...门槛 }
  const by = new Map()
  for (const it of items) {
    const hit = by.get(it.键)
    if (hit) hit.帧.add(it.帧)
    else by.set(it.键, { 类: it.类, 说: it.说, 总说: it.总说, 帧: new Set([it.帧]) })
  }
  const 秒们 = (set) => [...set].sort((a, b) => a - b).map((f) => 秒(f, fps))
  const out = []
  for (const 类 of 次序) {
    const same = [...by.values()].filter((x) => x.类 === 类)
    if (!same.length) continue
    if (same[0].总说) {
      const all = new Set(same.flatMap((x) => [...x.帧]))
      const listed = same
        .slice(0, 8)
        .map((x) => x.说)
        .join('；')
      const more = same.length > 8 ? `……共 ${same.length} 块` : ''
      out.push({ 类, 说: `这些字${same[0].总说}：${listed}${more}`, 秒: 秒们(all) })
    } else {
      for (const x of same.slice(0, 3)) out.push({ 类, 说: x.说, 秒: 秒们(x.帧) })
    }
  }
  return out.slice(0, g.最多几条)
}

/** 一条毛病写成交给模型的一句话。 */
export const 一句 = (f) => `[${f.类}] ${f.说}（第 ${f.秒.join('、')} 秒）`
