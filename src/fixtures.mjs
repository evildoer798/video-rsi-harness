// Original design fixtures. Distances are measured from the named edge.
// The numbers are art-direction examples, not scientific observations.
import { FRAMES, validate } from './geometry.mjs'

export function shot(id, design, ratio, side, title, value, caption, inset, lift, drift = 0, options = {}) {
  return validate({
    id,
    design,
    ratio,
    title,
    value,
    caption,
    side,
    anchor: side,
    inset,
    lift,
    drift,
    labelTime: [16, FRAMES],
    captionTime: [27, FRAMES],
    ...options,
  })
}

const H = '16:9',
  V = '9:16',
  B = 'bottom',
  T = 'top'

// Illustrative reviewer choices, stored as relative edits. They contain no test topics.
export const lessons = [
  {
    shot: shot(
      'teach-halo',
      'eclipse',
      H,
      B,
      '光环掠过',
      '04.6 s',
      ['两颗星体慢慢接近', '留意最细的一弯光'],
      262,
      156,
    ),
    shift: -138,
  },
  { shot: shot('teach-sonar', 'signal', V, B, '回声距离', '36 m', ['第二道波峰是回声'], 412, 156), shift: -79 },
  {
    shot: shot(
      'teach-tide',
      'tide',
      H,
      T,
      '水面起伏',
      '03.2 m',
      ['浅滩上，波浪渐渐堆高', '白色细线标记了水位'],
      196,
      90,
    ),
    shift: 164,
  },
  { shot: shot('teach-pass', 'ridge', V, T, '山口高度', '820 m', ['顺着等高线寻找鞍部'], 252, 86), shift: 104 },
]

export const validation = [
  shot('gate-cove', 'tide', H, B, '海湾剖面', '12 m', ['一道波抵达海湾'], 242, 126, 20),
  shot('gate-shadow', 'eclipse', V, B, '影子长度', '12 cm', ['同一根标杆', '在日落时拖出长影'], 445, 175, 15),
  shot('gate-interval', 'signal', V, T, '脉冲间隔', '10 ms', ['一束脉冲的间隔缩短了'], 238, 110, 12),
  shot(
    'gate-valley',
    'ridge',
    H,
    T,
    '谷底温度',
    '13 °C',
    ['太阳还在山背后', '山谷里的温度缓慢回升'],
    212,
    128,
    22,
  ),
  shot('gate-reflection', 'tide', V, B, '水面倒影', '01.3 s', ['远处的光亮了起来'], 548, 40, 12),
  shot('gate-quiet', 'ridge', H, T, '静默山脊', '07:15', [], 252, 110, 8),
  shot('gate-break', 'signal', V, T, '间歇采样', '24 Hz', ['记录每一次变化'], 208, 122, 30, {
    labelTime: [0, 63],
    captionTime: [66, 150],
  }),
  shot('gate-cloud', 'eclipse', H, B, '云层间隙', '24 %', ['一道光照在地面上'], 185, 130, 6, { anchor: T }),
]

export const gallery = [
  shot(
    'new-eclipse',
    'eclipse',
    H,
    B,
    '月影凌空',
    '04.8 s',
    ['月影沿着光环向右移动', '最后的光从边缘透出来'],
    258,
    152,
    17,
  ),
  shot('new-ridge', 'ridge', V, B, '山脊抬升', '1,280 m', ['层层等高线', '勾勒出远处的峰顶'], 457, 174, 12),
  shot('new-signal', 'signal', H, T, '信号延迟', '80 ms', ['两个波峰没有同时抵达'], 190, 166, 22),
  shot(
    'new-tide',
    'tide',
    V,
    T,
    '潮汐标记',
    '02.6 m',
    ['蓝色曲线标记海面的起伏', '潮峰正向右移动'],
    250,
    94,
    23,
  ),
  shot('safe-lake', 'tide', H, B, '静水流深', '09.4 m', ['风在水面留下痕迹'], 310, 4, 12),
  shot('no-sub', 'eclipse', H, B, '无声的轨迹', '05.0 s', [], 260, 132, 20),
]
