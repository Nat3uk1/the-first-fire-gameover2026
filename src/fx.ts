// Pooled visual effects: shot tracers, impact flashes, particle bursts,
// floating damage numbers. Everything is primitive geometry / text shapes;
// pools are parked below the arena when idle.
import {
  engine,
  Entity,
  Transform,
  MeshRenderer,
  Material,
  TextShape,
  Font
} from '@dcl/sdk/ecs'
import { Vector3, Quaternion, Color4, Color3 } from '@dcl/sdk/math'
import { V3, park } from './kit'

const PARK_Y = -120

// ---------- tracers ----------
interface Tracer {
  e: Entity
  life: number
  maxLife: number
}
const tracers: Tracer[] = []

// ---------- impact flashes ----------
interface Flash {
  e: Entity
  life: number
  maxLife: number
  baseScale: number
}
const flashes: Flash[] = []

// ---------- particles ----------
interface Particle {
  e: Entity
  life: number
  maxLife: number
  vx: number
  vy: number
  vz: number
  gravity: number
  drag: number
  spin: number
  baseScale: number
}
const particles: Particle[] = []

// ---------- damage numbers ----------
interface DmgNum {
  e: Entity
  life: number
  maxLife: number
  baseScale: number
}
const dmgNums: DmgNum[] = []
const DMG_LIFE = 0.75

function emissiveMat(r: number, g: number, b: number, intensity: number) {
  return {
    albedoColor: Color4.create(r * 0.4, g * 0.4, b * 0.4, 1),
    emissiveColor: Color4.create(r, g, b, 1),
    emissiveIntensity: intensity,
    roughness: 0.6
  }
}

// Material churn guard: setPbrMaterial replaces the component every call,
// which makes the renderer re-upload the material. Bursts repeat a handful
// of colors, so cache the last material key per pooled entity and skip the
// write when it is unchanged.
const matKeyOf = (r: number, g: number, b: number, i: number) =>
  `${Math.round(r * 20)},${Math.round(g * 20)},${Math.round(b * 20)},${Math.round(i * 10)}`
const particleMatKey = new Map<Entity, string>()
const flashMatKey = new Map<Entity, string>()

function setParticleMat(e: Entity, r: number, g: number, b: number, i: number): void {
  const key = matKeyOf(r, g, b, i)
  if (particleMatKey.get(e) === key) return
  particleMatKey.set(e, key)
  Material.setPbrMaterial(e, emissiveMat(r, g, b, i))
}
function setFlashMat(e: Entity, r: number, g: number, b: number, i: number): void {
  const key = matKeyOf(r, g, b, i)
  if (flashMatKey.get(e) === key) return
  flashMatKey.set(e, key)
  Material.setPbrMaterial(e, emissiveMat(r, g, b, i))
}

export function initFx(): void {
  for (let i = 0; i < 6; i++) {
    const e = engine.addEntity()
    Transform.create(e, { position: V3(0, PARK_Y, 0), scale: V3(0.05, 0.05, 1) })
    MeshRenderer.setBox(e)
    Material.setPbrMaterial(e, emissiveMat(0.55, 0.85, 1, 2.4))
    tracers.push({ e, life: 0, maxLife: 0.1 })
  }
  for (let i = 0; i < 6; i++) {
    const e = engine.addEntity()
    Transform.create(e, { position: V3(0, PARK_Y, 0), scale: V3(0.3, 0.3, 0.3) })
    MeshRenderer.setSphere(e)
    Material.setPbrMaterial(e, emissiveMat(1, 0.6, 0.25, 2.2))
    flashes.push({ e, life: 0, maxLife: 0.16, baseScale: 0.3 })
  }
  for (let i = 0; i < 32; i++) {
    const e = engine.addEntity()
    Transform.create(e, { position: V3(0, PARK_Y, 0), scale: V3(0.16, 0.16, 0.16) })
    MeshRenderer.setBox(e)
    Material.setPbrMaterial(e, emissiveMat(1, 0.45, 0.15, 2.0))
    particles.push({
      e,
      life: 0,
      maxLife: 1,
      vx: 0,
      vy: 0,
      vz: 0,
      gravity: 0,
      drag: 0,
      spin: 0,
      baseScale: 0.16
    })
  }
  for (let i = 0; i < 6; i++) {
    const e = engine.addEntity()
    Transform.create(e, { position: V3(0, PARK_Y, 0), scale: V3(1, 1, 1) })
    TextShape.create(e, {
      text: '',
      font: Font.F_SANS_SERIF,
      fontSize: 3,
      width: 8,
      height: 3,
      textWrapping: false,
      lineCount: 1
    })
    dmgNums.push({ e, life: 0, maxLife: DMG_LIFE, baseScale: 1 })
  }
}

/** Floating damage number at a hit point; crit = core weak-point hit. */
export function spawnDamageNumber(
  pos: Vector3,
  amount: number,
  crit: boolean
): void {
  const d = dmgNums.find((x) => x.life <= 0) ?? dmgNums[0]
  if (!d) return
  TextShape.createOrReplace(d.e, {
    text: `${amount}`,
    font: Font.F_SANS_SERIF,
    fontSize: crit ? 4.2 : 3,
    width: 8,
    height: 3,
    textWrapping: false,
    lineCount: 1,
    textColor: crit
      ? Color4.create(1, 0.8, 0.35, 1)
      : Color4.create(0.78, 0.9, 1, 1),
    outlineWidth: 0.07,
    outlineColor: Color3.create(0.08, 0.05, 0.02)
  })
  const tr = Transform.getMutable(d.e)
  tr.position = V3(
    pos.x + (Math.random() - 0.5) * 0.5,
    pos.y + 0.4,
    pos.z + (Math.random() - 0.5) * 0.5
  )
  tr.scale = V3(1, 1, 1)
  d.baseScale = crit ? 1.3 : 1
  d.maxLife = DMG_LIFE
  d.life = DMG_LIFE
}

export function spawnTracer(from: Vector3, to: Vector3): void {
  const t = tracers.find((x) => x.life <= 0) ?? tracers[0]
  const dx = to.x - from.x
  const dy = to.y - from.y
  const dz = to.z - from.z
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz)
  if (len < 0.5) return
  const mid = V3((from.x + to.x) / 2, (from.y + to.y) / 2, (from.z + to.z) / 2)
  const tr = Transform.getMutable(t.e)
  tr.position = mid
  tr.scale = V3(0.05, 0.05, len)
  tr.rotation = Quaternion.fromLookAt(V3(0, 0, 0), V3(dx, dy, dz))
  t.life = t.maxLife
}

export function spawnImpact(
  pos: Vector3,
  color: [number, number, number],
  scale = 0.34
): void {
  const f = flashes.find((x) => x.life <= 0) ?? flashes[0]
  setFlashMat(f.e, color[0], color[1], color[2], 2.6)
  const tr = Transform.getMutable(f.e)
  tr.position = V3(pos.x, pos.y, pos.z)
  tr.scale = V3(scale, scale, scale)
  f.baseScale = scale
  f.life = f.maxLife
}

export interface BurstOpts {
  count: number
  color: [number, number, number]
  speed?: number
  up?: number
  gravity?: number
  life?: number
  scale?: number
  spread?: number
}

export function spawnBurst(pos: Vector3, opts: BurstOpts): void {
  const speed = opts.speed ?? 3
  const up = opts.up ?? 2
  const life = opts.life ?? 0.8
  const scale = opts.scale ?? 0.16
  const spread = opts.spread ?? 1
  let spawned = 0
  for (const p of particles) {
    if (spawned >= opts.count) break
    if (p.life > 0) continue
    const a = Math.random() * Math.PI * 2
    const r = (0.3 + Math.random() * 0.7) * speed * spread
    setParticleMat(p.e, opts.color[0], opts.color[1], opts.color[2], 2.2)
    const tr = Transform.getMutable(p.e)
    tr.position = V3(pos.x, pos.y, pos.z)
    tr.scale = V3(scale, scale, scale)
    p.vx = Math.cos(a) * r
    p.vz = Math.sin(a) * r
    p.vy = up * (0.4 + Math.random() * 0.9)
    p.gravity = opts.gravity ?? 5
    p.drag = 0.6
    p.spin = (Math.random() - 0.5) * 9
    p.baseScale = scale
    p.maxLife = life * (0.6 + Math.random() * 0.7)
    p.life = p.maxLife
    spawned++
  }
}

export function updateFx(dt: number): void {
  if (dmgNums.length > 0) {
    const cam = Transform.get(engine.CameraEntity).position
    for (const d of dmgNums) {
      if (d.life <= 0) continue
      d.life -= dt
      const tr = Transform.getMutable(d.e)
      if (d.life <= 0) {
        tr.position = V3(tr.position.x, PARK_Y, tr.position.z)
        continue
      }
      const t = 1 - d.life / d.maxLife // 0 → 1 over the number's life
      tr.position = V3(
        tr.position.x,
        tr.position.y + dt * 1.5, // rise
        tr.position.z
      )
      // billboard toward the camera (yaw only)
      tr.rotation = Quaternion.fromEulerDegrees(
        0,
        (Math.atan2(cam.x - tr.position.x, cam.z - tr.position.z) * 180) /
          Math.PI,
        0
      )
      // pop in fast, shrink out at the end (reads as a fade)
      const pop = t < 0.15 ? 0.6 + (t / 0.15) * 0.4 : 1
      const out = t > 0.7 ? Math.max(0.05, 1 - (t - 0.7) / 0.3) : 1
      const s = d.baseScale * pop * out
      tr.scale = V3(s, s, s)
    }
  }
  for (const t of tracers) {
    if (t.life <= 0) continue
    t.life -= dt
    if (t.life <= 0) park(t.e, PARK_Y)
  }
  for (const f of flashes) {
    if (f.life <= 0) continue
    f.life -= dt
    if (f.life <= 0) {
      park(f.e, PARK_Y)
      continue
    }
    const k = f.life / f.maxLife
    const s = f.baseScale * (0.4 + 0.6 * k)
    Transform.getMutable(f.e).scale = V3(s, s, s)
  }
  // particles integrate at ~30 Hz — ballistic motion reads identically and
  // it halves the transform-write load of the busiest pool in the scene
  particleAcc += dt
  if (particleAcc < 1 / 30) return
  const pdt = particleAcc
  particleAcc = 0
  for (const p of particles) {
    if (p.life <= 0) continue
    p.life -= pdt
    const tr = Transform.getMutable(p.e)
    if (p.life <= 0) {
      tr.position = V3(tr.position.x, PARK_Y, tr.position.z)
      continue
    }
    p.vy -= p.gravity * pdt
    const dragK = Math.max(0, 1 - p.drag * pdt)
    p.vx *= dragK
    p.vz *= dragK
    tr.position = V3(
      tr.position.x + p.vx * pdt,
      Math.max(0.06, tr.position.y + p.vy * pdt),
      tr.position.z + p.vz * pdt
    )
    const k = Math.min(1, p.life / (p.maxLife * 0.4))
    const s = p.baseScale * k
    tr.scale = V3(s, s, s)
    tr.rotation = Quaternion.fromEulerDegrees(
      (p.spin * p.life * 57.3) % 360,
      (p.spin * 1.7 * p.life * 57.3) % 360,
      0
    )
  }
}

let particleAcc = 0
