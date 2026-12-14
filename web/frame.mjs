import { paint } from '../src/paint.mjs'
import { dimensions, FRAMES } from '../src/geometry.mjs'

const canvas = document.getElementById('frame')
let scene
window.loadShot = async ({ shot, shift, width }) => {
  scene = { shot, shift }
  const { w, h } = dimensions(shot.ratio)
  canvas.width = width
  canvas.height = Math.round((width * h) / w / 2) * 2
  await document.fonts.ready
  return [canvas.width, canvas.height]
}
window.capture = (frame, format = 'jpeg') => {
  const info = paint(canvas, scene.shot, frame, scene.shift)
  return { info, pixels: canvas.toDataURL('image/' + format, 0.96).split(',')[1] }
}

// Independently scan painted layer masks. At each frame use the visible pixel extents of
// both plates (not the learner's signed-gap calculation) so boundary-only failures count.
window.checkMasks = () => {
  const { shot, shift } = scene
  const oldWidth = canvas.width,
    oldHeight = canvas.height
  const { w, h } = dimensions(shot.ratio)
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  const extent = (f, mask) => {
    const { label, caption, title, lines } = paint(canvas, shot, f, shift, { mask })
    const layer = mask === 'label' ? label : caption
    if (layer.opacity <= 0) return null
    const pixels = ctx.getImageData(w / 2, 0, 1, h).data
    let start = h,
      end = -1
    for (let y = 0; y < h; y++) {
      const i = y * 4
      if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 0) {
        start = Math.min(y, start)
        end = y + 1
      }
    }
    const boxes = [...title, ...lines]
    const clipped = boxes.some(
      (b) =>
        b.left < layer.x - 1 ||
        b.right > layer.x + layer.w + 1 ||
        b.top < layer.y - 1 ||
        b.bottom > layer.y + layer.h + 1 ||
        b.fontSize < 28,
    )
    return { start, end, clipped, empty: end <= start }
  }
  let intersections = 0,
    missing = 0,
    clipping = 0,
    closest = null
  for (let f = 0; f < FRAMES; f++) {
    const a = extent(f, 'label'),
      b = extent(f, 'caption')
    if (a?.clipped || b?.clipped) clipping++
    if (a?.empty || b?.empty) missing++
    if (!a || !b) continue
    const distance = Math.max(b.start - a.end, a.start - b.end)
    if (distance < 0) intersections++
    closest = Math.min(closest ?? Infinity, distance)
  }
  canvas.width = oldWidth
  canvas.height = oldHeight
  return { frames: FRAMES, intersections, clipping, missing, closest }
}
