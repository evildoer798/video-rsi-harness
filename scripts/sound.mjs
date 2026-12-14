// Original procedural score. Gentle pitched pulses accent entry, reveal and settlement.
export function score(design, seconds = 5) {
  const hz = 48000,
    frames = hz * seconds
  const size = frames * 4,
    buffer = Buffer.alloc(size + 44)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(size + 36, 4)
  buffer.write('WAVEfmt ', 8)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(2, 22)
  buffer.writeUInt32LE(hz, 24)
  buffer.writeUInt32LE(hz * 4, 28)
  buffer.writeUInt16LE(4, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(size, 40)
  const root = { eclipse: 146.832, tide: 164.814, ridge: 130.813, signal: 195.998 }[design]
  const TAU = 2 * Math.PI
  const pitches = [1, 1.5, 2, 2.25, 3, 2.25, 1.5, 2]
  const starts = [0, 0.53, 0.9, 1.55, 2.25, 2.95, 3.52, 4.06]
  for (let i = 0; i < frames; i++) {
    const t = i / hz
    const fade = Math.min(1, t / 0.32, Math.max(0, seconds - t) / 0.78)
    for (let ch = 0; ch < 2; ch++) {
      let sound = 0
      for (const f of [0.5, 0.75, 1, 1.5]) {
        const drift = ch * 0.18 * f + 0.08 * Math.sin(t * 1.24 + f + ch)
        sound += 0.05 * Math.sin(TAU * root * f * t + drift) * Math.min(1, t / 0.75)
      }
      for (let j = 0; j < starts.length; j++) {
        const dt = t - starts[j]
        if (dt < 0) break
        const note = dt * root * pitches[j] * TAU
        const pan = (j + ch) % 2 === 0 ? 0.86 : 1
        sound +=
          pan *
          0.19 *
          (1 - Math.exp(-dt * 100)) *
          Math.exp(-dt * 2.6) *
          (Math.sin(note) + 0.27 * Math.sin(note * 2.005) + 0.09 * Math.sin(note * 3.98))
      }
      buffer.writeInt16LE(Math.round(Math.tanh(sound * 1.42) * fade * 30800), 44 + i * 4 + ch * 2)
    }
  }
  return buffer
}
