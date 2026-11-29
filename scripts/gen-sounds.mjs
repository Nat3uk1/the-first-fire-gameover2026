// Synthesizes all SFX for THE FIRST FIRE from scratch (no external audio).
// Run: node scripts/gen-sounds.mjs  → writes sounds/*.wav (22050 Hz, 16-bit mono)
import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const SR = 22050
const outDir = dirname(fileURLToPath(import.meta.url)) + '/../sounds'
mkdirSync(outDir, { recursive: true })

// deterministic noise
function lcg(seed) {
  let a = seed >>> 0
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0
    return a / 4294967296 - 0.5
  }
}

function make(dur) {
  return new Float32Array(Math.ceil(SR * dur))
}
function addTone(buf, { f0 = 440, f1 = f0, t0 = 0, dur = 0.2, vol = 0.5, type = 'sine', wobble = 0 }) {
  const start = Math.floor(t0 * SR)
  const n = Math.floor(dur * SR)
  let phase = 0
  for (let i = 0; i < n && start + i < buf.length; i++) {
    const t = i / SR
    const frac = i / n
    const f = f0 + (f1 - f0) * frac + (wobble ? Math.sin(2 * Math.PI * wobble * t) * f0 * 0.06 : 0)
    phase += (2 * Math.PI * f) / SR
    let s = Math.sin(phase)
    if (type === 'square') s = Math.sign(s) * 0.6
    if (type === 'saw') s = ((phase / Math.PI) % 2) - 1
    const env = Math.min(1, i / (SR * 0.008)) * Math.pow(1 - frac, 1.6)
    buf[start + i] += s * vol * env
  }
}
function addNoise(buf, { seed = 7, t0 = 0, dur = 0.3, vol = 0.5, decay = 2, sweep = 0 }) {
  const rand = lcg(seed)
  const start = Math.floor(t0 * SR)
  const n = Math.floor(dur * SR)
  let lp = 0
  for (let i = 0; i < n && start + i < buf.length; i++) {
    const frac = i / n
    const raw = rand() * 2
    const alpha = sweep ? 0.05 + 0.5 * frac : 0.35
    lp += alpha * (raw - lp)
    const env = Math.min(1, i / (SR * 0.01)) * Math.pow(1 - frac, decay)
    buf[start + i] += lp * vol * env * 2
  }
}
function write(name, buf) {
  const n = buf.length
  const out = Buffer.alloc(44 + n * 2)
  out.write('RIFF', 0)
  out.writeUInt32LE(36 + n * 2, 4)
  out.write('WAVE', 8)
  out.write('fmt ', 12)
  out.writeUInt32LE(16, 16)
  out.writeUInt16LE(1, 20)
  out.writeUInt16LE(1, 22)
  out.writeUInt32LE(SR, 24)
  out.writeUInt32LE(SR * 2, 28)
  out.writeUInt16LE(2, 32)
  out.writeUInt16LE(16, 34)
  out.write('data', 36)
  out.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) {
    const s = Math.max(-1, Math.min(1, buf[i]))
    out.writeInt16LE(Math.round(s * 30000), 44 + i * 2)
  }
  writeFileSync(`${outDir}/${name}.wav`, out)
  console.log(name, `${(out.length / 1024).toFixed(1)} KB`)
}

// frostshard shot — icy zap
{
  const b = make(0.12)
  addTone(b, { f0: 920, f1: 240, dur: 0.1, vol: 0.32, type: 'square' })
  addTone(b, { f0: 1800, f1: 700, dur: 0.07, vol: 0.16 })
  write('shoot', b)
}
// body hit tick — light and crisp, stays out of the way at 3 shots/s
{
  const b = make(0.06)
  addNoise(b, { seed: 11, dur: 0.035, vol: 0.38, decay: 3.5 })
  addTone(b, { f0: 300, f1: 220, dur: 0.035, vol: 0.26 })
  write('tick', b)
}
// core hit — bright ping over a punchy thock layer (weak-point impact)
{
  const b = make(0.22)
  addTone(b, { f0: 1320, dur: 0.14, vol: 0.4 })
  addTone(b, { f0: 1980, dur: 0.1, vol: 0.2 })
  // thock: low sine drop for body + a woody mid knock + attack crack
  addTone(b, { f0: 170, f1: 68, dur: 0.13, vol: 0.6 })
  addTone(b, { f0: 460, f1: 230, dur: 0.06, vol: 0.22, type: 'square' })
  addNoise(b, { seed: 13, dur: 0.03, vol: 0.42, decay: 4 })
  write('coretick', b)
}
// slam boom
{
  const b = make(0.6)
  addTone(b, { f0: 110, f1: 36, dur: 0.55, vol: 0.9 })
  addNoise(b, { seed: 23, dur: 0.4, vol: 0.5, decay: 2.4 })
  write('boom', b)
}
// volley whistle (rising)
{
  const b = make(0.5)
  addTone(b, { f0: 480, f1: 1560, dur: 0.48, vol: 0.26, wobble: 30 })
  write('whistle', b)
}
// ring whoosh
{
  const b = make(0.5)
  addNoise(b, { seed: 31, dur: 0.48, vol: 0.55, decay: 1.2, sweep: 1 })
  write('whoosh', b)
}
// player hurt
{
  const b = make(0.2)
  addTone(b, { f0: 170, f1: 85, dur: 0.18, vol: 0.5, type: 'saw' })
  write('hurt', b)
}
// shield hit — metallic clink
{
  const b = make(0.16)
  addTone(b, { f0: 2430, dur: 0.13, vol: 0.3 })
  addTone(b, { f0: 3170, dur: 0.09, vol: 0.2 })
  addTone(b, { f0: 1740, dur: 0.15, vol: 0.18 })
  write('shieldhit', b)
}
// spark pickup — sparkle arpeggio
{
  const b = make(0.34)
  addTone(b, { f0: 660, t0: 0, dur: 0.12, vol: 0.35 })
  addTone(b, { f0: 880, t0: 0.08, dur: 0.12, vol: 0.35 })
  addTone(b, { f0: 1320, t0: 0.16, dur: 0.16, vol: 0.35 })
  write('pickup', b)
}
// shield shatter — steam burst
{
  const b = make(0.75)
  addNoise(b, { seed: 47, dur: 0.7, vol: 0.8, decay: 1.4, sweep: 1 })
  addTone(b, { f0: 900, f1: 180, dur: 0.5, vol: 0.25 })
  write('shatter', b)
}
// boss roar
{
  const b = make(0.95)
  addTone(b, { f0: 66, f1: 52, dur: 0.9, vol: 0.75, type: 'saw', wobble: 9 })
  addTone(b, { f0: 99, f1: 74, dur: 0.9, vol: 0.4, type: 'saw', wobble: 7 })
  addNoise(b, { seed: 53, dur: 0.85, vol: 0.3, decay: 1.1 })
  write('roar', b)
}
// stun wobble
{
  const b = make(0.5)
  addTone(b, { f0: 820, f1: 190, dur: 0.48, vol: 0.35, wobble: 14 })
  write('stun', b)
}
// victory arpeggio
{
  const b = make(1.0)
  const notes = [523, 659, 784, 1046]
  notes.forEach((f, i) => addTone(b, { f0: f, t0: i * 0.13, dur: 0.4, vol: 0.34 }))
  write('victory', b)
}
// death sting
{
  const b = make(0.65)
  addTone(b, { f0: 392, f1: 58, dur: 0.6, vol: 0.5 })
  write('death', b)
}
// gate chime
{
  const b = make(0.55)
  addTone(b, { f0: 196, dur: 0.5, vol: 0.4 })
  addTone(b, { f0: 294, dur: 0.45, vol: 0.3 })
  write('gate', b)
}
// ambient music loop — dark volcanic drone pad, 8 s, seamless:
// every partial completes a whole number of cycles in the buffer and the
// tremolo periods divide the loop length, so it tiles without a click.
{
  const DUR = 8
  const b = make(DUR)
  const partials = [
    { f: 73.375, v: 0.34 }, // ~D2 root
    { f: 110.0, v: 0.22 }, // A2 fifth
    { f: 174.625, v: 0.13 }, // ~F3 minor third — unease
    { f: 220.0, v: 0.08 },
    { f: 293.625, v: 0.05 } // ~D4 shimmer
  ]
  for (let i = 0; i < b.length; i++) {
    const t = i / SR
    const trem = 0.82 + 0.18 * Math.sin(2 * Math.PI * 0.25 * t)
    const trem2 = 0.9 + 0.1 * Math.sin(2 * Math.PI * 0.5 * t + 1.3)
    let s = 0
    for (const p of partials) s += Math.sin(2 * Math.PI * p.f * t) * p.v
    b[i] = s * trem * trem2
  }
  write('music', b)
}
console.log('done')
