// The volcanic crater arena: floor, rim, cover pillars, braziers, practice
// dummy, gate stone, Frozen Heart and the Spark. All primitive geometry.
import {
  engine,
  Entity,
  Transform,
  PointerEvents,
  PointerEventType,
  InputAction,
  TextShape,
  Font,
  MaterialTransparencyMode
} from '@dcl/sdk/ecs'
import { Quaternion, Color3, Color4 } from '@dcl/sdk/math'
import { V3, box, sphere, cylinder, pbr, rng } from './kit'
import { CENTER_X, CENTER_Z, G } from './state'

// palette
export const MAT = {
  ground: pbr([0.16, 0.13, 0.13, 1], { roughness: 1 }),
  crater: pbr([0.23, 0.16, 0.14, 1], { roughness: 1 }),
  basalt: pbr([0.13, 0.12, 0.14, 1], { roughness: 0.95 }),
  basaltLight: pbr([0.24, 0.21, 0.22, 1], { roughness: 0.95 }),
  stone: pbr([0.3, 0.27, 0.26, 1], { roughness: 0.9 }),
  seam: pbr([0.35, 0.1, 0.02, 1], {
    emissiveColor: { r: 1, g: 0.32, b: 0.06 },
    emissiveIntensity: 1.6,
    roughness: 0.7
  })
}

// practice-dummy wobble state (hit feedback before the boss fight)
let dummyBase = { x: 24, y: 1.8, z: 12.52 }
let dummyRockLeft = 0
let dummyRockAge = 0

/** Rock the practice dummy's core — called when a shot lands on it. */
export function rockDummy(): void {
  dummyRockLeft = 0.35
  dummyRockAge = 0
}

export interface ArenaHandles {
  brazierFlames: Entity[]
  brazierSparkPos: { x: number; y: number; z: number }[]
  dummyCore: Entity
  dummyGlow: Entity
  gateStone: Entity
  gateGlow: Entity
  frozenHeart: Entity
  heartPos: { x: number; y: number; z: number }
  spark: Entity
  sparkGlow: Entity
}

function interact(e: Entity, hoverText: string, maxDistance = 4.5): void {
  PointerEvents.create(e, {
    pointerEvents: [
      {
        eventType: PointerEventType.PET_DOWN,
        eventInfo: {
          button: InputAction.IA_PRIMARY,
          hoverText,
          maxDistance,
          showFeedback: true
        }
      }
    ]
  })
}

function sign(pos: { x: number; z: number }, ryDeg: number, text: string): void {
  const rot = Quaternion.fromEulerDegrees(0, ryDeg, 0)
  box(V3(pos.x, 0.55, pos.z), V3(0.18, 1.1, 0.18), MAT.basalt, { rotation: rot })
  const board = box(V3(pos.x, 1.75, pos.z), V3(5.6, 1.9, 0.16), MAT.basaltLight, {
    rotation: rot
  })
  const t = engine.addEntity()
  Transform.create(t, {
    position: V3(pos.x, 1.78, pos.z),
    rotation: Quaternion.multiply(
      rot,
      Quaternion.fromEulerDegrees(0, 0, 0)
    ),
    parent: undefined
  })
  // offset the text slightly in front of the board along its facing
  const fx = Math.sin((ryDeg * Math.PI) / 180)
  const fz = Math.cos((ryDeg * Math.PI) / 180)
  const tt = Transform.getMutable(t)
  tt.position = V3(pos.x + fx * 0.12, 1.78, pos.z + fz * 0.12)
  tt.rotation = rot
  TextShape.create(t, {
    text,
    font: Font.F_SANS_SERIF,
    fontSize: 2.1,
    width: 5.2,
    height: 1.7,
    textWrapping: true,
    lineCount: 4,
    textColor: Color4.create(1, 0.92, 0.78, 1),
    outlineWidth: 0.06,
    outlineColor: Color3.create(0.1, 0.05, 0.02)
  })
  void board
}

export function buildArena(): ArenaHandles {
  const rand = rng(1337)

  // --- ground: full-parcel slab + crater disc ---
  box(V3(CENTER_X, -0.26, CENTER_Z), V3(64, 0.5, 64), MAT.ground, { collider: true })
  cylinder(V3(CENTER_X, 0.0, CENTER_Z), V3(63, 0.22, 63), MAT.crater, {
    collider: true
  })
  // molten cracks in the crater floor: thin emissive seams radiating out
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + rand() * 0.4
    const r0 = 5 + rand() * 4
    const len = 9 + rand() * 10
    const cx = CENTER_X + Math.cos(a) * (r0 + len / 2)
    const cz = CENTER_Z + Math.sin(a) * (r0 + len / 2)
    box(V3(cx, 0.12, cz), V3(0.28 + rand() * 0.3, 0.05, len), MAT.seam, {
      rotation: Quaternion.fromEulerDegrees(0, (-a * 180) / Math.PI + 90, 0)
    })
  }

  // --- rim rocks (also a physical fence at the parcel edge) ---
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2
    const r = 31.6 + rand() * 1.6
    const h = 2.2 + rand() * 2.6
    const x = CENTER_X + Math.cos(a) * r
    const z = CENTER_Z + Math.sin(a) * r
    // leave the south gate gap open
    if (Math.abs(x - CENTER_X) < 3.4 && z > CENTER_Z + 26) continue
    box(V3(x, h / 2 - 0.3, z), V3(2.6 + rand() * 1.8, h, 2.4 + rand() * 1.6), MAT.basalt, {
      rotation: Quaternion.fromEulerDegrees(
        (rand() - 0.5) * 14,
        rand() * 180,
        (rand() - 0.5) * 14
      ),
      collider: true
    })
  }

  // --- 4 cover pillars (diagonals, radius 14) ---
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2
    const x = CENTER_X + Math.cos(a) * 14
    const z = CENTER_Z + Math.sin(a) * 14
    box(V3(x, 0.7, z), V3(3.4, 1.4, 3.4), MAT.stone, { collider: true })
    box(V3(x, 3.4, z), V3(2.3, 4.2, 2.3), MAT.basaltLight, { collider: true })
    box(V3(x, 5.9, z), V3(3.1, 1.0, 3.1), MAT.stone, { collider: true })
    box(V3(x, 3.4, z), V3(2.42, 1.1, 2.42), MAT.seam, {})
  }

  // --- 4 braziers (cardinals, radius 23) ---
  const brazierFlames: Entity[] = []
  const brazierSparkPos: { x: number; y: number; z: number }[] = []
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2 // diagonals, radius 23 — clear of the Frozen Heart (north)
    const x = CENTER_X + Math.cos(a) * 23
    const z = CENTER_Z + Math.sin(a) * 23
    cylinder(V3(x, 0.55, z), V3(1.1, 1.1, 1.1), MAT.basalt, { collider: true })
    cylinder(V3(x, 1.35, z), V3(2.3, 0.6, 2.3), MAT.stone, {
      radiusBottom: 0.55,
      radiusTop: 1
    })
    const flame = sphere(
      V3(x, 1.95, z),
      V3(0.95, 1.35, 0.95),
      pbr([0.4, 0.12, 0.02, 1], {
        emissiveColor: { r: 1, g: 0.42, b: 0.08 },
        emissiveIntensity: 1.6,
        roughness: 0.5
      })
    )
    brazierFlames.push(flame)
    brazierSparkPos.push({ x, y: 3.1, z })
  }

  // --- practice dummy (south-west of the gate path) ---
  const dx = 24
  const dz = 12
  box(V3(dx, 0.5, dz), V3(1.7, 1.0, 1.7), MAT.stone, { collider: true })
  box(V3(dx, 1.75, dz), V3(1.15, 1.6, 0.85), MAT.basaltLight, { collider: true })
  box(V3(dx, 2.85, dz), V3(0.72, 0.66, 0.72), MAT.basalt, { collider: true })
  dummyBase = { x: dx, y: 1.8, z: dz + 0.52 }
  const dummyGlow = sphere(
    V3(dx, 1.8, dz + 0.52),
    V3(0.52, 0.52, 0.52),
    pbr([0.4, 0.13, 0.02, 1], {
      emissiveColor: { r: 1, g: 0.4, b: 0.08 },
      emissiveIntensity: 2.0,
      roughness: 0.4
    }),
    { collider: 'pointerOnly' }
  )

  // --- gate (south edge): two posts + challenge stone ---
  box(V3(28.6, 1.7, 4.6), V3(0.9, 3.4, 0.9), MAT.basalt, { collider: true })
  box(V3(35.4, 1.7, 4.6), V3(0.9, 3.4, 0.9), MAT.basalt, { collider: true })
  box(V3(32, 3.7, 4.6), V3(7.6, 0.8, 1.1), MAT.basaltLight, { collider: true })
  const gateStone = box(V3(32, 1.05, 6.4), V3(1.25, 2.1, 0.7), MAT.stone, {
    collider: true
  })
  const gateGlow = box(
    V3(32, 1.35, 6.02),
    V3(0.5, 1.1, 0.1),
    pbr([0.2, 0.08, 0.02, 1], {
      emissiveColor: { r: 1, g: 0.38, b: 0.08 },
      emissiveIntensity: 0.35,
      roughness: 0.5
    })
  )
  interact(gateStone, 'Challenge PYRAX', 5)

  // --- Frozen Heart (north edge) ---
  const hx = 32
  const hz = 57.5
  cylinder(V3(hx, 0.5, hz), V3(2.6, 1.0, 2.6), MAT.stone, { collider: true })
  cylinder(V3(hx, 1.2, hz), V3(1.7, 0.5, 1.7), MAT.basaltLight, { collider: true })
  const frozenHeart = box(
    V3(hx, 2.6, hz),
    V3(1.25, 2.0, 1.25),
    pbr([0.1, 0.35, 0.5, 1], {
      emissiveColor: { r: 0.35, g: 0.85, b: 1 },
      emissiveIntensity: 1.5,
      roughness: 0.25,
      metallic: 0.2
    }),
    {
      rotation: Quaternion.fromEulerDegrees(18, 45, 18),
      collider: true
    }
  )
  interact(frozenHeart, 'Plunge the Spark', 5)

  // --- the Spark (hidden until P3) ---
  const spark = sphere(
    V3(0, -120, 0),
    V3(0.55, 0.55, 0.55),
    pbr([0.5, 0.25, 0.05, 1], {
      emissiveColor: { r: 1, g: 0.62, b: 0.2 },
      emissiveIntensity: 3.0,
      roughness: 0.3
    }),
    { collider: 'pointerOnly' }
  )
  const sparkGlow = sphere(
    V3(0, -120, 0),
    V3(1.15, 1.15, 1.15),
    pbr([0.5, 0.2, 0.03, 0.35], {
      emissiveColor: { r: 1, g: 0.5, b: 0.12 },
      emissiveIntensity: 1.6,
      transparencyMode: MaterialTransparencyMode.MTM_ALPHA_BLEND,
      roughness: 0.4
    })
  )
  interact(spark, 'Take the Spark', 5)

  // --- onboarding signs (facing the spawn, south side) ---
  sign(
    { x: 27.5, z: 9.5 },
    180 + 18,
    'CLICK / TAP to fire frostshards.\nAim for a glowing CORE — it takes double damage.'
  )
  sign(
    { x: 32, z: 13.5 },
    180,
    'Shoot the practice dummy\'s CORE\nto unseal the gate.'
  )
  sign(
    { x: 36.5, z: 9.5 },
    180 - 18,
    'Tap the gate stone or press E\nto face PYRAX, Warden of the Pyre.'
  )

  return {
    brazierFlames,
    brazierSparkPos,
    dummyCore: dummyGlow,
    dummyGlow,
    gateStone,
    gateGlow,
    frozenHeart,
    heartPos: { x: hx, y: 2.6, z: hz },
    spark,
    sparkGlow
  }
}

/** Per-frame arena life: brazier flicker scaled by boss phase, heart spin. */
export function updateArena(handles: ArenaHandles, dt: number): void {
  const phaseBoost = G.bossPhase === 1 ? 1 : G.bossPhase === 2 ? 1.5 : 2.1
  for (let i = 0; i < handles.brazierFlames.length; i++) {
    const f = handles.brazierFlames[i]
    const flick =
      1 + Math.sin(G.time * 11 + i * 1.7) * 0.13 + Math.sin(G.time * 23 + i) * 0.07
    const tr = Transform.getMutable(f)
    const s = (0.72 + 0.28 * phaseBoost) * flick
    tr.scale = V3(0.95 * s, 1.35 * s, 0.95 * s)
  }
  // Frozen Heart slow spin
  const ht = Transform.getMutable(handles.frozenHeart)
  ht.rotation = Quaternion.fromEulerDegrees(
    18,
    (G.time * 24) % 360,
    18 + Math.sin(G.time * 1.3) * 6
  )
  ht.position = V3(
    handles.heartPos.x,
    handles.heartPos.y + Math.sin(G.time * 1.3) * 0.12,
    handles.heartPos.z
  )
  // practice dummy wobble: a decaying rock so early shots feel physical
  if (dummyRockLeft > 0) {
    dummyRockLeft -= dt
    dummyRockAge += dt
    const decay = Math.max(0, dummyRockLeft / 0.35)
    const wob = Math.sin(dummyRockAge * 42) * decay
    const dg = Transform.getMutable(handles.dummyGlow)
    const s = 0.52 * (1 + 0.22 * Math.abs(wob))
    dg.scale = V3(s, s, s)
    dg.position = V3(dummyBase.x, dummyBase.y, dummyBase.z + wob * 0.06)
    if (dummyRockLeft <= 0) {
      dg.scale = V3(0.52, 0.52, 0.52)
      dg.position = V3(dummyBase.x, dummyBase.y, dummyBase.z)
    }
  }
}
