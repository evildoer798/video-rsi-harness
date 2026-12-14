// Fixed prompt set. Positioning roles and lift values are design inputs, not oracle output.
import { shot } from '../src/fixtures.mjs'

const H = '16:9',
  V = '9:16',
  B = 'bottom',
  T = 'top'
export const challenges = [
  shot('arc', 'eclipse', H, B, '弧光初现', '18 %', ['中央的光被挡住了', '弧光还在移动'], 260, 148, 26),
  shot('echo', 'signal', V, B, '电波折返', '62 ms', ['空隙中藏着第二个信号'], 432, 230, 21),
  shot('estuary', 'tide', V, T, '河口风向', '东南风', ['一道窄波穿过河口', '亮点在浪尖跳动'], 240, 130, 25),
  shot('slope', 'ridge', H, T, '坡度变化', '23°', ['同一条山路在这里变陡'], 204, 180, 15),
  shot('shadow', 'eclipse', V, B, '半影区', '28 km', ['落在半影里的地方', '只能看见一部分光'], 444, 202, 12),
  shot('peaks', 'ridge', H, B, '群山层次', '06 层', ['从远处开始数山脊'], 242, 198, 23),
  shot('crest', 'tide', H, T, '浪峰经过', '03.5 s', ['此时海面的纹路变陡', '潮峰到达观测点'], 220, 107, 31),
  shot('harmonics', 'signal', V, T, '泛音分离', '480 Hz', ['细密的波形渐渐浮现'], 243, 167, 36),
  shot('ripple', 'signal', H, B, '微弱振动', '02.9 mm', ['脉冲推开平直的线', '向两侧传开'], 270, 165, 38),
  shot('shore', 'tide', V, B, '近岸水深', '14 m', ['一条浪线掠过浅水区', '岸边的水色更亮'], 446, 151, 30),
  shot('approach', 'eclipse', H, T, '轨道交会', '02:40', ['两道轨迹短暂相交'], 212, 180, 29),
  shot('range', 'ridge', V, T, '分水岭', '3,210 m', ['一场雨落在山的两面', '水流走向两个方向'], 266, 123, 19),
]
export const controls = [
  shot('soft-light', 'eclipse', H, B, '弥散的光', '56 %', ['光晕仍在扩散'], 294, 0, 22),
  shot('harbour', 'tide', V, B, '港湾潮位', '1.8 m', ['岸边的水面落了下去'], 460, 0, 22),
  shot('carrier', 'signal', H, T, '载波频率', '25 Hz', ['观察最细的波纹'], 303, 0, 22),
  shot('summit', 'ridge', V, T, '山顶云层', '12 °C', ['山顶露出云层'], 363, 0, 18),
  shot('night', 'eclipse', V, B, '夜幕降临', '20:36', [], 421, 245, 12),
  shot('rain', 'signal', H, T, '雨声频谱', '360 Hz', [], 202, 116, 19),
  shot('bend', 'ridge', H, B, '河道转弯', '42°', ['河道在山间蜿蜒'], 252, 148, 26, {
    labelTime: [0, 60],
    captionTime: [60, 150],
  }),
  shot('break', 'tide', V, T, '潮水退去', '04:35', ['礁石逐渐显露'], 236, 122, 36, {
    labelTime: [81, 150],
    captionTime: [0, 80],
  }),
  shot('flare', 'eclipse', H, B, '边缘亮斑', '02 个', ['遥远的星光正在聚集'], 190, 155, 12, { anchor: T }),
  shot('rivers', 'ridge', V, B, '峡谷出口', '04 km', ['谷地在前方展开'], 220, 238, 30, { anchor: T }),
  shot('phase', 'signal', V, T, '相位变化', '90°', ['白色标记离开原来的位置'], 454, 105, 30, { anchor: B }),
  shot('ferry', 'tide', H, T, '水流方向', '偏东', ['涟漪从画面左侧扩散'], 242, 167, 20, { anchor: B }),
]
export const cases = [...challenges, ...controls]
