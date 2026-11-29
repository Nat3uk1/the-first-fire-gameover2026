// PYRAX, Warden of the Pyre — a 12 m ember golem built from primitives.
// Root entity (locomotion/yaw) → bodyGroup (pitch/crouch) → torso, head,
// shoulder pivots → arms. Attacks: Flame Slam, Ember Volley, Ring of Fire,
// melee Swipe. The Pyre Shield is a visual + state flag (logic in index.ts).
import {
  engine,
  Entity,
  Transform,
  Material,
  MeshRenderer,
  MaterialTransparencyMode
} from '@dcl/sdk/ecs'
import { Vector3, Quaternion } from '@dcl/sdk/math'
import {
  V3,
  box,
  sphere,
  pbr,
  hide,
  show,
  clamp,
  lerp,
  damp,
  lerpAngle,
  dist2D
} from './kit'
import {
  G,
  CENTER_X,
  CENTER_Z,
  SLAM_DMG,
  VOLLEY_DMG,
  SWIPE_DMG,
  RING_DMG
} from './state'
import { playSound } from './audio'
import { spawnBurst, spawnImpact } from './fx'
import { MAT } from './arena'

export type BossMode = 'idle' | 'combat' | 'finale' | 'down'

export interface BossHandles {
  root: Entity
  core: Entity
  shield: Entity
  parts: Set<Entity>
}

interface BossCtx {
  playerPos: Vector3
  damagePlayer: (amount: number) => void
}

// ---------------------------------------------------------------- build ---
const seamMat = () =>
  pbr([0.35, 0.1, 0.02, 1], {
    emissiveColor: { r: 1, g: 0.34, b: 0.07 },
    emissiveIntensity: 1.5,
    roughness: 0.65
  })

let H: BossHandles
let bodyGroup: Entity
let shoulderL: Entity
let shoulderR: Entity
let elbowL: Entity
let elbowR: Entity
let headE: Entity
const seams: Entity[] = []

// hit-flash bookkeeping: original material per part + flash expiry times
const partMats = new Map<Entity, ReturnType<typeof pbr>>()
const partFlashUntil = new Map<Entity, number>()

/** Brief emissive flash on a struck body part (hit feel); auto-restores. */
export function flashPart(e: Entity): void {
  const base = partMats.get(e)
  if (!base) return
  Material.setPbrMaterial(e, {
    ...base,
    emissiveColor: { r: 1, g: 0.55, b: 0.25 },
    emissiveIntensity: 1.6,
    roughness: 0.6
  })
  partFlashUntil.set(e, G.time + 0.09)
}

const CORE_HOME = { pos: V3(0, 2.75, 1.52), scale: V3(1.15, 1.15, 1.15) }
let coreParent: Entity

export function buildBoss(): BossHandles {
  const parts = new Set<Entity>()
  const root = engine.addEntity()
  Transform.create(root, {
    position: V3(CENTER_X, 0, CENTER_Z),
    rotation: Quaternion.fromEulerDegrees(0, 180, 0)
  })

  const part = (
    builder: typeof box,
    pos: Vector3,
    scale: Vector3,
    mat: ReturnType<typeof pbr>,
    parent: Entity,
    rotation?: Quaternion
  ): Entity => {
    const e = builder(pos, scale, mat, { parent, collider: true, rotation })
    parts.add(e)
    partMats.set(e, mat)
    return e
  }

  // legs & pelvis (parented to root — stay planted when the torso pitches)
  part(box, V3(-0.85, 1.5, 0), V3(0.95, 3.0, 0.95), MAT.basalt, root)
  part(box, V3(0.85, 1.5, 0), V3(0.95, 3.0, 0.95), MAT.basalt, root)
  part(box, V3(-0.85, 0.28, 0.2), V3(1.2, 0.55, 1.7), MAT.basaltLight, root)
  part(box, V3(0.85, 0.28, 0.2), V3(1.2, 0.55, 1.7), MAT.basaltLight, root)
  part(box, V3(0, 3.55, 0), V3(2.7, 1.3, 1.9), MAT.basaltLight, root)
  const pelvisSeam = box(V3(0, 3.55, 0.97), V3(2.2, 0.15, 0.06), seamMat(), {
    parent: root
  })
  seams.push(pelvisSeam)

  // body group (pitch / crouch pivot at hip height)
  bodyGroup = engine.addEntity()
  Transform.create(bodyGroup, { position: V3(0, 3.1, 0), parent: root })

  part(box, V3(0, 2.6, 0), V3(3.7, 3.0, 2.3), MAT.basalt, bodyGroup) // torso
  part(box, V3(0, 2.85, 1.18), V3(3.95, 2.3, 0.45), MAT.basaltLight, bodyGroup) // chest plate
  part(
    box,
    V3(0, 4.35, -0.9),
    V3(2.6, 0.7, 0.8),
    MAT.basalt,
    bodyGroup,
    Quaternion.fromEulerDegrees(-18, 0, 0)
  ) // shoulder yoke
  // back spikes
  for (let i = 0; i < 3; i++) {
    part(
      box,
      V3((i - 1) * 0.8, 4.6 + (i === 1 ? 0.5 : 0), -1.25),
      V3(0.42, 1.5, 0.42),
      MAT.basaltLight,
      bodyGroup,
      Quaternion.fromEulerDegrees(-28, 0, (i - 1) * 10)
    )
  }
  // torso seams
  for (const sx of [-1.05, 1.05]) {
    const s = box(V3(sx, 2.6, 1.17), V3(0.15, 2.5, 0.06), seamMat(), {
      parent: bodyGroup
    })
    seams.push(s)
  }

  // head
  headE = part(box, V3(0, 4.78, 0), V3(1.35, 1.25, 1.35), MAT.basalt, bodyGroup)
  part(box, V3(0, 4.95, 0.62), V3(1.5, 0.34, 0.42), MAT.basaltLight, bodyGroup) // brow
  for (const sx of [-0.33, 0.33]) {
    const eye = box(V3(sx, 4.82, 0.7), V3(0.2, 0.1, 0.06), seamMat(), {
      parent: bodyGroup
    })
    seams.push(eye)
  }
  for (let i = 0; i < 3; i++) {
    part(
      box,
      V3((i - 1) * 0.45, 5.75, 0),
      V3(0.26, 0.85, 0.26),
      MAT.basaltLight,
      bodyGroup,
      Quaternion.fromEulerDegrees(0, 0, (i - 1) * -16)
    )
  }

  // arms: shoulder pivot → upper arm → elbow pivot → forearm + fist
  function buildArm(side: 1 | -1): { shoulder: Entity; elbow: Entity } {
    const shoulder = engine.addEntity()
    Transform.create(shoulder, {
      position: V3(2.45 * side, 4.05, 0),
      parent: bodyGroup
    })
    part(box, V3(0, 0.18, 0), V3(1.55, 1.05, 1.55), MAT.basaltLight, shoulder) // pauldron
    part(box, V3(0, -1.45, 0), V3(0.9, 2.5, 0.9), MAT.basalt, shoulder) // upper arm
    const seam = box(V3(0, -1.45, 0.47), V3(0.12, 2.1, 0.06), seamMat(), {
      parent: shoulder
    })
    seams.push(seam)
    const elbow = engine.addEntity()
    Transform.create(elbow, { position: V3(0, -2.7, 0), parent: shoulder })
    part(box, V3(0, -1.15, 0), V3(0.8, 2.3, 0.8), MAT.basaltLight, elbow) // forearm
    part(box, V3(0, -2.62, 0), V3(1.28, 1.05, 1.28), MAT.basalt, elbow) // fist
    return { shoulder, elbow }
  }
  const armL = buildArm(-1)
  const armR = buildArm(1)
  shoulderL = armL.shoulder
  shoulderR = armR.shoulder
  elbowL = armL.elbow
  elbowR = armR.elbow

  // the core — the 2x weak point
  const core = sphere(CORE_HOME.pos, CORE_HOME.scale, coreMat(1.9, false), {
    parent: bodyGroup,
    collider: true
  })
  coreParent = bodyGroup

  // Pyre Shield bubble (hidden until P3)
  const shield = sphere(
    V3(0, 4.8, 0),
    V3(0.01, 0.01, 0.01),
    pbr([0.5, 0.16, 0.03, 0.32], {
      emissiveColor: { r: 1, g: 0.42, b: 0.1 },
      emissiveIntensity: 1.5,
      transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
      roughness: 0.35
    }),
    { parent: root, collider: 'pointerOnly' }
  )
  hide(shield)

  H = { root, core, shield, parts }
  buildAttackPools(root)
  return H
}

function coreMat(intensity: number, exposed: boolean) {
  return pbr([0.4, 0.12, 0.02, 1], {
    emissiveColor: exposed
      ? { r: 1, g: 0.82, b: 0.5 }
      : { r: 1, g: 0.44, b: 0.09 },
    emissiveIntensity: intensity,
    roughness: 0.35
  })
}

// ------------------------------------------------------------- state ------
let mode: BossMode = 'idle'
let yaw = Math.PI // facing south (the gate)
let bodyPitch = 0
let bodyY = 3.1
let shoulderLX = 0
let shoulderRX = 0
let elbowLX = -0.18
let elbowRX = -0.18
let coreFlash = 0
let corePulse = 0
let shieldFlash = 0
let shieldGrow = 0
let finaleT = -1
let coreDetached = false
let coreFloatPos = V3(CENTER_X, 6, CENTER_Z)
// material-write throttles (per-frame PBR writes are costly on mobile GPUs)
let lastCoreMatAt = -1
let lastCoreExposed = false
let lastShieldMatAt = -1
let finaleGlowApplied = false

export function setBossMode(m: BossMode): void {
  mode = m
  if (m === 'finale') finaleT = 0
}
export function getBossMode(): BossMode {
  return mode
}
export function flashCore(): void {
  coreFlash = 1
  corePulse = 1
}
export function flashShield(): void {
  shieldFlash = 1
}
export function bossPos(): Vector3 {
  return Transform.get(H.root).position
}

export function resetBoss(): void {
  mode = 'idle'
  finaleT = -1
  yaw = Math.PI
  bodyPitch = 0
  bodyY = 3.1
  const rt = Transform.getMutable(H.root)
  rt.position = V3(CENTER_X, 0, CENTER_Z)
  rt.rotation = Quaternion.fromEulerDegrees(0, 180, 0)
  // re-attach the core if the finale detached it
  if (coreDetached) {
    const ct = Transform.getMutable(H.core)
    ct.parent = coreParent
    ct.position = CORE_HOME.pos
    ct.scale = CORE_HOME.scale
    ct.rotation = Quaternion.Identity()
    coreDetached = false
  }
  shieldGrow = 0
  hide(H.shield)
  // clear hit-flash / juice state so a fresh fight starts clean
  coreFlash = 0
  corePulse = 0
  lastCoreMatAt = -1
  lastShieldMatAt = -1
  finaleGlowApplied = false
  for (const [e] of partFlashUntil) {
    const m = partMats.get(e)
    if (m) Material.setPbrMaterial(e, m)
  }
  partFlashUntil.clear()
  resetAttacks()
}

// ------------------------------------------------------- attack pools -----
interface Projectile {
  e: Entity
  active: boolean
  vx: number
  vy: number
  vz: number
}
const projectiles: Projectile[] = []
let telegraphOuter: Entity
let telegraphInner: Entity

function buildAttackPools(root: Entity): void {
  for (let i = 0; i < 12; i++) {
    const e = sphere(
      V3(0, -120, 0),
      V3(0.46, 0.46, 0.46),
      pbr([0.45, 0.13, 0.02, 1], {
        emissiveColor: { r: 1, g: 0.4, b: 0.08 },
        emissiveIntensity: 2.6,
        roughness: 0.4
      })
    )
    void root
    projectiles.push({ e, active: false, vx: 0, vy: 0, vz: 0 })
  }
  const teleMat = (a: number) =>
    pbr([0.6, 0.08, 0.03, a], {
      emissiveColor: { r: 1, g: 0.25, b: 0.08 },
      emissiveIntensity: 1.8,
      transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
      roughness: 0.6
    })
  telegraphOuter = engine.addEntity()
  Transform.create(telegraphOuter, { position: V3(0, -120, 0) })
  MeshRenderer.setCylinder(telegraphOuter)
  Material.setPbrMaterial(telegraphOuter, teleMat(0.3))
  telegraphInner = engine.addEntity()
  Transform.create(telegraphInner, { position: V3(0, -120, 0) })
  MeshRenderer.setCylinder(telegraphInner)
  Material.setPbrMaterial(telegraphInner, teleMat(0.55))

  // Ring of Fire segments: MAX_RINGS concurrent rings × RING_SEGMENTS each
  for (let i = 0; i < RING_SEGMENTS * MAX_RINGS; i++) {
    const e = box(
      V3(0, -120, 0),
      V3(2, 1.1, 0.35),
      pbr([0.45, 0.12, 0.02, 1], {
        emissiveColor: { r: 1, g: 0.38, b: 0.07 },
        emissiveIntensity: 2.6,
        roughness: 0.5
      })
    )
    ringSegments.push(e)
  }
}

// ------------------------------------------------------------- ring -------
const RING_SEGMENTS = 20
const MAX_RINGS = 3
const ringSegments: Entity[] = []
interface Ring {
  active: boolean
  slot: number
  cx: number
  cz: number
  r: number
  gap: number // centre angle of the safe gap (radians)
  gapHalf: number
  speed: number
  hitDone: boolean
}
const rings: Ring[] = []
let ringsToSpawn = 0
let ringSpawnTimer = 0

function spawnRing(cx: number, cz: number): void {
  const usedSlots = new Set(rings.filter((r) => r.active).map((r) => r.slot))
  let slot = 0
  while (usedSlots.has(slot) && slot < MAX_RINGS) slot += 1
  if (slot >= MAX_RINGS) return
  let ring = rings.find((r) => !r.active)
  if (!ring) {
    ring = {
      active: false,
      slot: 0,
      cx: 0,
      cz: 0,
      r: 0,
      gap: 0,
      gapHalf: 0.66,
      speed: 8.5,
      hitDone: false
    }
    rings.push(ring)
  }
  ring.active = true
  ring.slot = slot
  ring.cx = cx
  ring.cz = cz
  ring.r = 2.2
  ring.gap = Math.random() * Math.PI * 2
  ring.gapHalf = 0.66 // ~76° safe arc
  ring.speed = G.bossPhase >= 3 ? 10.5 : 8.5
  ring.hitDone = false
  playSound('whoosh')
  // ignition burst as the ring catches fire around the boss
  spawnBurst(V3(cx, 0.5, cz), {
    count: 4,
    color: [1, 0.45, 0.12],
    speed: 3,
    up: 2.6,
    life: 0.6,
    scale: 0.2
  })
}

function angDiff(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b))
}

function parkRingSegments(slot: number): void {
  for (let i = 0; i < RING_SEGMENTS; i++) {
    Transform.getMutable(ringSegments[slot * RING_SEGMENTS + i]).position = V3(0, -120, 0)
  }
}

let ringPlaceAcc = 0

function updateRings(dt: number, ctx: BossCtx): void {
  // sequential spawner for multi-ring casts
  if (ringsToSpawn > 0) {
    ringSpawnTimer -= dt
    if (ringSpawnTimer <= 0) {
      const bp = bossPos()
      spawnRing(bp.x, bp.z)
      ringsToSpawn -= 1
      ringSpawnTimer = G.bossPhase >= 3 ? 1.0 : 1.15
    }
  }
  // segment transforms are placed at ~20 Hz (radius + damage stay per-frame;
  // the flame wall reads identically and it cuts the heaviest write loop)
  ringPlaceAcc += dt
  const placeSegments = ringPlaceAcc >= 0.05
  if (placeSegments) ringPlaceAcc = 0
  for (const ring of rings) {
    if (!ring.active) continue
    ring.r += ring.speed * dt
    if (ring.r > 31.5) {
      ring.active = false
      parkRingSegments(ring.slot)
      continue
    }
    // damage: crossing the flame wall outside the gap, feet on the ground
    if (!ring.hitDone) {
      const d = dist2D(ring.cx, ring.cz, ctx.playerPos.x, ctx.playerPos.z)
      if (Math.abs(d - ring.r) < 1.15 && ctx.playerPos.y < 1.0) {
        const pa = Math.atan2(ctx.playerPos.z - ring.cz, ctx.playerPos.x - ring.cx)
        if (Math.abs(angDiff(pa, ring.gap)) > ring.gapHalf) {
          ring.hitDone = true
          ctx.damagePlayer(RING_DMG)
        }
      }
    }
    if (!placeSegments) continue
    // place this ring's segments (skipping the gap arc)
    for (let i = 0; i < RING_SEGMENTS; i++) {
      const e = ringSegments[ring.slot * RING_SEGMENTS + i]
      const ang = (i / RING_SEGMENTS) * Math.PI * 2
      const tr = Transform.getMutable(e)
      if (Math.abs(angDiff(ang, ring.gap)) < ring.gapHalf) {
        tr.position = V3(0, -120, 0)
        continue
      }
      const flick = 1 + Math.sin(G.time * 17 + i * 2.3) * 0.22
      const len = clamp(((2 * Math.PI * ring.r) / RING_SEGMENTS) * 0.94, 1.1, 10.5)
      tr.position = V3(
        ring.cx + Math.cos(ang) * ring.r,
        0.55 * flick,
        ring.cz + Math.sin(ang) * ring.r
      )
      tr.scale = V3(len, 1.1 * flick, 0.35)
      tr.rotation = Quaternion.fromEulerDegrees(
        0,
        (-(ang + Math.PI / 2) * 180) / Math.PI,
        0
      )
    }
  }
}

// ------------------------------------------------------- attack machine ---
type AttackKind = 'none' | 'slam' | 'volley' | 'swipe' | 'ring'
interface Attack {
  kind: AttackKind
  t: number
  tx: number // locked target (slam)
  tz: number
  slamsLeft: number
  fired: number
  struck: boolean
}
let attack: Attack = {
  kind: 'none',
  t: 0,
  tx: 0,
  tz: 0,
  slamsLeft: 0,
  fired: 0,
  struck: false
}
let nextAttackAt = 0
let swipeReadyAt = 0

function resetAttacks(): void {
  attack = { kind: 'none', t: 0, tx: 0, tz: 0, slamsLeft: 0, fired: 0, struck: false }
  nextAttackAt = 0
  for (const p of projectiles) {
    p.active = false
    Transform.getMutable(p.e).position = V3(0, -120, 0)
  }
  for (const ring of rings) {
    if (ring.active) parkRingSegments(ring.slot)
    ring.active = false
  }
  ringsToSpawn = 0
  hideTelegraph()
}

function hideTelegraph(): void {
  if (telegraphOuter) Transform.getMutable(telegraphOuter).position = V3(0, -120, 0)
  if (telegraphInner) Transform.getMutable(telegraphInner).position = V3(0, -120, 0)
}

function showTelegraph(x: number, z: number, frac: number): void {
  const o = Transform.getMutable(telegraphOuter)
  o.position = V3(x, 0.14, z)
  o.scale = V3(6.8, 0.06, 6.8)
  const inner = Math.max(0.2, 6.8 * frac)
  const i = Transform.getMutable(telegraphInner)
  i.position = V3(x, 0.17, z)
  i.scale = V3(inner, 0.06, inner)
}

function attackGap(): number {
  return G.bossPhase === 1 ? 1.7 : G.bossPhase === 2 ? 1.25 : 1.05
}

/** Weighted attack pick by phase; the shielded boss channels from range. */
function pickAttack(): AttackKind {
  const r = Math.random()
  if (G.shieldUp) return r < 0.55 ? 'volley' : 'ring'
  if (G.bossPhase === 1) return r < 0.5 ? 'slam' : 'volley'
  if (G.bossPhase === 2) return r < 0.35 ? 'slam' : r < 0.65 ? 'volley' : 'ring'
  return r < 0.3 ? 'slam' : r < 0.6 ? 'volley' : 'ring'
}

function startAttack(kind: AttackKind, ctx: BossCtx): void {
  attack = {
    kind,
    t: 0,
    tx: ctx.playerPos.x,
    tz: ctx.playerPos.z,
    slamsLeft: kind === 'slam' && G.bossPhase >= 2 ? 1 : 0,
    fired: 0,
    struck: false
  }
  if (kind === 'slam') showTelegraph(attack.tx, attack.tz, 0)
  if (kind === 'volley') playSound('whistle')
}

function endAttack(): void {
  attack.kind = 'none'
  attack.t = 0
  hideTelegraph()
  nextAttackAt = G.time + attackGap()
}

// pose targets per frame, written by the state machine, damped in update
const pose = {
  shoulderL: 0,
  shoulderR: 0,
  elbowL: -0.18,
  elbowR: -0.18,
  pitch: 0,
  crouch: 3.1
}

function updateAttacks(dt: number, ctx: BossCtx): void {
  const bp = bossPos()
  const distP = dist2D(bp.x, bp.z, ctx.playerPos.x, ctx.playerPos.z)
  const stunned = G.time < G.stunnedUntil

  if (attack.kind === 'none') {
    pose.shoulderL = 0.05 * Math.sin(G.time * 1.4)
    pose.shoulderR = 0.05 * Math.sin(G.time * 1.4 + 0.6)
    pose.elbowL = -0.18
    pose.elbowR = -0.18
    pose.pitch = 0
    pose.crouch = 3.1
    if (!stunned && G.time >= nextAttackAt) {
      if (distP < 5.6 && G.time >= swipeReadyAt && !G.shieldUp) {
        startAttack('swipe', ctx)
      } else {
        startAttack(pickAttack(), ctx)
      }
    }
    return
  }

  attack.t += dt
  const t = attack.t

  if (attack.kind === 'slam') {
    const telegraphTime = G.bossPhase === 1 ? 1.15 : 0.95
    if (t < 0.5) {
      // raise both arms high
      const k = t / 0.5
      pose.shoulderL = lerp(0, 2.35, k)
      pose.shoulderR = lerp(0, 2.35, k)
      pose.elbowL = lerp(-0.18, -0.5, k)
      pose.elbowR = lerp(-0.18, -0.5, k)
    } else if (t < 0.5 + telegraphTime) {
      pose.shoulderL = 2.35
      pose.shoulderR = 2.35
      showTelegraph(attack.tx, attack.tz, (t - 0.5) / telegraphTime)
    } else if (t < 0.5 + telegraphTime + 0.16) {
      // strike!
      if (!attack.struck) {
        attack.struck = true
        hideTelegraph()
        playSound('boom')
        spawnBurst(V3(attack.tx, 0.4, attack.tz), {
          count: 6,
          color: [1, 0.45, 0.15],
          speed: 4,
          up: 3.4,
          life: 0.7,
          scale: 0.22
        })
        const d = dist2D(attack.tx, attack.tz, ctx.playerPos.x, ctx.playerPos.z)
        if (d <= 3.4 && ctx.playerPos.y < 1.3) ctx.damagePlayer(SLAM_DMG)
        G.coreExposedUntil = Math.max(
          G.coreExposedUntil,
          G.time + (G.bossPhase === 1 ? 2.5 : 2.0)
        )
      }
      pose.shoulderL = -1.05
      pose.shoulderR = -1.05
      pose.elbowL = -0.05
      pose.elbowR = -0.05
      pose.pitch = 0.55
      pose.crouch = 2.2
    } else if (t < 0.5 + telegraphTime + 0.16 + 0.9) {
      // recover — core exposed, boss catches its breath
      pose.shoulderL = -0.4
      pose.shoulderR = -0.4
      pose.pitch = 0.25
      pose.crouch = 2.7
      hideTelegraph()
    } else {
      if (attack.slamsLeft > 0) {
        // P2 double slam: re-telegraph on the player's new position
        attack.slamsLeft -= 1
        attack.t = 0.5
        attack.struck = false
        attack.tx = ctx.playerPos.x
        attack.tz = ctx.playerPos.z
        showTelegraph(attack.tx, attack.tz, 0)
      } else {
        endAttack()
      }
    }
  } else if (attack.kind === 'volley') {
    if (t < 0.55) {
      const k = t / 0.55
      pose.shoulderL = lerp(0, 1.9, k)
      pose.shoulderR = lerp(0, 1.9, k)
      pose.elbowL = -0.7
      pose.elbowR = -0.7
    } else if (t < 1.25) {
      pose.shoulderL = -0.7
      pose.shoulderR = -0.7
      pose.elbowL = -0.1
      pose.elbowR = -0.1
      // launch 5 embers across the window
      const shouldHaveFired = Math.min(5, Math.floor((t - 0.55) / 0.14) + 1)
      while (attack.fired < shouldHaveFired) {
        attack.fired += 1
        launchEmber(ctx)
      }
    } else if (t < 1.7) {
      pose.shoulderL = -0.2
      pose.shoulderR = -0.2
    } else {
      endAttack()
    }
  } else if (attack.kind === 'swipe') {
    if (t < 0.42) {
      const k = t / 0.42
      pose.shoulderR = lerp(0, 1.15, k)
      pose.elbowR = -0.5
    } else if (t < 0.6) {
      if (!attack.struck) {
        attack.struck = true
        playSound('whoosh')
        if (distP <= 5.6 && ctx.playerPos.y < 1.6) ctx.damagePlayer(SWIPE_DMG)
      }
      pose.shoulderR = -1.35
      pose.elbowR = -0.05
    } else if (t < 1.0) {
      pose.shoulderR = -0.4
    } else {
      swipeReadyAt = G.time + 2.2
      endAttack()
    }
  } else if (attack.kind === 'ring') {
    if (t < 0.8) {
      // cast: both arms rise, braziers flare in sympathy (arena-side)
      const k = t / 0.8
      pose.shoulderL = lerp(0, 2.35, k)
      pose.shoulderR = lerp(0, 2.35, k)
      pose.elbowL = -0.55
      pose.elbowR = -0.55
      pose.pitch = -0.08
    } else {
      if (!attack.struck) {
        attack.struck = true
        // first ring now; the rest follow via the ring spawner
        const bp = bossPos()
        spawnRing(bp.x, bp.z)
        ringsToSpawn = (G.bossPhase >= 3 ? 3 : 2) - 1
        ringSpawnTimer = G.bossPhase >= 3 ? 1.0 : 1.15
      }
      pose.shoulderL = -0.9
      pose.shoulderR = -0.9
      pose.elbowL = -0.1
      pose.elbowR = -0.1
      if (t >= 2.1) endAttack()
    }
  }
}

function launchEmber(ctx: BossCtx): void {
  const p = projectiles.find((x) => !x.active)
  if (!p) return
  const bp = bossPos()
  const fx = Math.sin(yaw)
  const fz = Math.cos(yaw)
  const sx = bp.x + fx * 2.2
  const sz = bp.z + fz * 2.2
  const sy = 6.2
  // aim at the player with a little spread; flat-ish arc
  const txp = ctx.playerPos.x + (Math.random() - 0.5) * 3.2
  const tzp = ctx.playerPos.z + (Math.random() - 0.5) * 3.2
  const dist = Math.max(4, dist2D(sx, sz, txp, tzp))
  const T = dist / 15
  const g = 11
  p.vx = (txp - sx) / T
  p.vz = (tzp - sz) / T
  p.vy = (1.1 - sy + 0.5 * g * T * T) / T
  const tr = Transform.getMutable(p.e)
  tr.position = V3(sx, sy, sz)
  tr.scale = V3(0.46, 0.46, 0.46)
  p.active = true
}

function updateProjectiles(dt: number, ctx: BossCtx): void {
  const chest = V3(ctx.playerPos.x, ctx.playerPos.y + 1.3, ctx.playerPos.z)
  for (const p of projectiles) {
    if (!p.active) continue
    const tr = Transform.getMutable(p.e)
    p.vy -= 11 * dt
    const nx = tr.position.x + p.vx * dt
    const ny = tr.position.y + p.vy * dt
    const nz = tr.position.z + p.vz * dt
    tr.position = V3(nx, ny, nz)
    tr.rotation = Quaternion.fromEulerDegrees(G.time * 320, G.time * 210, 0)
    const d = Math.sqrt(
      (nx - chest.x) ** 2 + (ny - chest.y) ** 2 + (nz - chest.z) ** 2
    )
    if (d < 1.35) {
      p.active = false
      tr.position = V3(0, -120, 0)
      spawnImpact(chest, [1, 0.45, 0.15], 0.4)
      ctx.damagePlayer(VOLLEY_DMG)
    } else if (ny <= 0.2) {
      p.active = false
      tr.position = V3(0, -120, 0)
      spawnBurst(V3(nx, 0.25, nz), {
        count: 2,
        color: [1, 0.45, 0.15],
        speed: 1.6,
        up: 1.8,
        life: 0.45,
        scale: 0.15
      })
    }
  }
}

// ------------------------------------------------------------- update -----
let seamPhaseApplied = 0
function applySeamPhase(): void {
  if (seamPhaseApplied === G.bossPhase) return
  seamPhaseApplied = G.bossPhase
  const intensity = G.bossPhase === 1 ? 1.5 : G.bossPhase === 2 ? 2.2 : 3.1
  for (const s of seams) {
    Material.setPbrMaterial(
      s,
      pbr([0.35, 0.1, 0.02, 1], {
        emissiveColor: { r: 1, g: 0.34, b: 0.07 },
        emissiveIntensity: intensity,
        roughness: 0.65
      })
    )
  }
}

const PILLARS = [
  { x: CENTER_X + 9.9, z: CENTER_Z + 9.9 },
  { x: CENTER_X - 9.9, z: CENTER_Z + 9.9 },
  { x: CENTER_X + 9.9, z: CENTER_Z - 9.9 },
  { x: CENTER_X - 9.9, z: CENTER_Z - 9.9 }
]

export function updateBoss(dt: number, ctx: BossCtx): void {
  const rt = Transform.getMutable(H.root)
  const bp = rt.position
  const stunned = G.time < G.stunnedUntil
  applySeamPhase()

  // --- restore hit-flashed parts whose flash has expired ---
  if (partFlashUntil.size > 0) {
    for (const [e, until] of partFlashUntil) {
      if (G.time >= until) {
        const m = partMats.get(e)
        if (m) Material.setPbrMaterial(e, m)
        partFlashUntil.delete(e)
      }
    }
  }

  // --- core material pulse / flash / exposed ---
  coreFlash = Math.max(0, coreFlash - dt * 5)
  corePulse = Math.max(0, corePulse - dt * 5.5)
  const exposed = G.time < G.coreExposedUntil
  const pulse = 1.75 + Math.sin(G.time * 3.1) * 0.35 + coreFlash * 1.8
  if (!coreDetached) {
    // scale pop on core hits (cheap: one transform write)
    const cs = 1 + corePulse * 0.16
    Transform.getMutable(H.core).scale = V3(
      CORE_HOME.scale.x * cs,
      CORE_HOME.scale.y * cs,
      CORE_HOME.scale.z * cs
    )
    // throttle the PBR write to ~20 Hz — reads identically, costs far less
    if (G.time - lastCoreMatAt >= 0.05 || exposed !== lastCoreExposed) {
      lastCoreMatAt = G.time
      lastCoreExposed = exposed
      Material.setPbrMaterial(H.core, coreMat(pulse, exposed))
    }
  }

  // --- shield grow / pulse ---
  const shieldTarget = G.shieldUp ? 1 : 0
  shieldGrow = clamp(shieldGrow + (shieldTarget - shieldGrow) * damp(5, dt), 0, 1)
  if (shieldGrow > 0.02) {
    show(H.shield)
    shieldFlash = Math.max(0, shieldFlash - dt * 4)
    const s = shieldGrow
    const st = Transform.getMutable(H.shield)
    st.scale = V3(11.8 * s, 12.6 * s, 11.8 * s)
    const a = 0.26 + Math.sin(G.time * 2.2) * 0.05 + shieldFlash * 0.4
    // throttled to 20 Hz like the core — the grow/shrink transform stays smooth
    if (G.time - lastShieldMatAt >= 0.05) {
      lastShieldMatAt = G.time
      Material.setPbrMaterial(
        H.shield,
        pbr([0.5, 0.16, 0.03, clamp(a, 0, 0.75)], {
          emissiveColor: { r: 1, g: 0.42, b: 0.1 },
          emissiveIntensity: 1.5 + shieldFlash * 2.5,
          transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
          roughness: 0.35
        })
      )
    }
  } else if (!G.shieldUp) {
    hide(H.shield)
  }

  if (mode === 'idle') {
    // dormant: slow breathing, core pulse, facing the gate
    pose.shoulderL = 0.05 * Math.sin(G.time * 1.1)
    pose.shoulderR = 0.05 * Math.sin(G.time * 1.1 + 0.6)
    pose.elbowL = -0.18
    pose.elbowR = -0.18
    pose.pitch = 0.03 * Math.sin(G.time * 1.1)
    pose.crouch = 3.1
  } else if (mode === 'combat') {
    // face the player; advance when not attacking (rooted while shielded)
    const dx = ctx.playerPos.x - bp.x
    const dz = ctx.playerPos.z - bp.z
    const distP = Math.sqrt(dx * dx + dz * dz)
    const targetYaw = Math.atan2(dx, dz)
    const busy = attack.kind !== 'none'
    if (!busy && !stunned && !G.shieldUp) {
      yaw = lerpAngle(yaw, targetYaw, damp(2.2, dt))
      if (distP > 8) {
        const speed = G.bossPhase === 1 ? 1.15 : G.bossPhase === 2 ? 1.7 : 2.0
        let nx = bp.x + Math.sin(yaw) * speed * dt
        let nz = bp.z + Math.cos(yaw) * speed * dt
        // leash to the crater
        const dc = dist2D(nx, nz, CENTER_X, CENTER_Z)
        if (dc > 24) {
          nx = bp.x
          nz = bp.z
        }
        // don't walk through the cover pillars — slide around them
        for (const p of PILLARS) {
          const pd = dist2D(nx, nz, p.x, p.z)
          if (pd < 3.4 && pd > 0.001) {
            const push = (3.4 - pd) / pd
            nx += (nx - p.x) * push
            nz += (nz - p.z) * push
          }
        }
        rt.position = V3(nx, 0, nz)
      }
    } else {
      yaw = lerpAngle(yaw, targetYaw, damp(busy ? 1.2 : 2.2, dt))
    }
    rt.rotation = Quaternion.fromEulerDegrees(0, (yaw * 180) / Math.PI, 0)

    if (stunned) {
      pose.shoulderL = 0.3
      pose.shoulderR = 0.3
      pose.elbowL = -0.5
      pose.elbowR = -0.5
      pose.pitch = 0.34
      pose.crouch = 2.75
    } else {
      updateAttacks(dt, ctx)
    }
  } else if (mode === 'finale' || mode === 'down') {
    updateFinale(dt)
  }

  updateProjectiles(dt, ctx)
  if (mode === 'combat') updateRings(dt, ctx)

  // --- apply pose ---
  const kShoulder = damp(attack.kind !== 'none' ? 14 : 7, dt)
  shoulderLX = lerp(shoulderLX, pose.shoulderL, kShoulder)
  shoulderRX = lerp(shoulderRX, pose.shoulderR, kShoulder)
  elbowLX = lerp(elbowLX, pose.elbowL, kShoulder)
  elbowRX = lerp(elbowRX, pose.elbowR, kShoulder)
  bodyPitch = lerp(bodyPitch, pose.pitch, damp(9, dt))
  bodyY = lerp(bodyY, pose.crouch, damp(9, dt))
  Transform.getMutable(shoulderL).rotation = Quaternion.fromEulerDegrees(
    (shoulderLX * 180) / Math.PI,
    0,
    0
  )
  Transform.getMutable(shoulderR).rotation = Quaternion.fromEulerDegrees(
    (shoulderRX * 180) / Math.PI,
    0,
    0
  )
  Transform.getMutable(elbowL).rotation = Quaternion.fromEulerDegrees(
    (elbowLX * 180) / Math.PI,
    0,
    0
  )
  Transform.getMutable(elbowR).rotation = Quaternion.fromEulerDegrees(
    (elbowRX * 180) / Math.PI,
    0,
    0
  )
  const bg = Transform.getMutable(bodyGroup)
  bg.rotation = Quaternion.fromEulerDegrees((bodyPitch * 180) / Math.PI, 0, 0)
  bg.position = V3(0, bodyY, 0)
  void headE
}

// ------------------------------------------------------------- finale -----
function updateFinale(dt: number): void {
  if (finaleT < 0) finaleT = 0
  finaleT += dt
  const t = finaleT
  // kneel: torso pitches forward, body sinks, arms go limp
  const k = clamp(t / 2.2, 0, 1)
  const ease = 1 - (1 - k) * (1 - k)
  pose.shoulderL = lerp(0, 0.55, ease)
  pose.shoulderR = lerp(0, 0.55, ease)
  pose.elbowL = lerp(-0.18, 0.45, ease)
  pose.elbowR = lerp(-0.18, 0.45, ease)
  pose.pitch = lerp(0, 0.52, ease)
  pose.crouch = lerp(3.1, 1.55, ease)

  // at 0.6 s the core tears free and becomes the First Fire
  if (t >= 0.6 && !coreDetached) {
    coreDetached = true
    const bp = bossPos()
    coreFloatPos = V3(
      bp.x + Math.sin(yaw) * 1.5,
      6.4,
      bp.z + Math.cos(yaw) * 1.5
    )
    const ct = Transform.getMutable(H.core)
    ct.parent = 0 as Entity
    ct.position = V3(coreFloatPos.x, coreFloatPos.y, coreFloatPos.z)
    ct.scale = V3(1.3, 1.3, 1.3)
    spawnBurst(coreFloatPos, {
      count: 7,
      color: [1, 0.6, 0.2],
      speed: 3,
      up: 2.5,
      life: 1,
      scale: 0.2
    })
  }
  if (coreDetached) {
    // rise to 9.5 m, drift to arena centre, bob & spin, glow hard
    const rise = clamp((t - 0.6) / 2.6, 0, 1)
    const e2 = 1 - (1 - rise) * (1 - rise)
    const targetY = lerp(6.4, 9.6, e2) + Math.sin(G.time * 1.6) * 0.22
    const ct = Transform.getMutable(H.core)
    ct.position = V3(
      lerp(ct.position.x, CENTER_X, damp(1.2, dt)),
      targetY,
      lerp(ct.position.z, CENTER_Z, damp(1.2, dt))
    )
    ct.rotation = Quaternion.fromEulerDegrees(0, (G.time * 26) % 360, 0)
    const s = 1.3 + Math.sin(G.time * 2.2) * 0.08
    ct.scale = V3(s, s, s)
    // constant glow — write the material once, not per frame
    if (!finaleGlowApplied) {
      finaleGlowApplied = true
      Material.setPbrMaterial(H.core, coreMat(3.4, true))
    }
  }
  if (mode === 'finale' && t >= 3.0) mode = 'down'
}
