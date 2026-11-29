// Small builder helpers shared by arena.ts and boss.ts.
import {
  engine,
  Entity,
  Transform,
  MeshRenderer,
  MeshCollider,
  Material,
  VisibilityComponent,
  ColliderLayer
} from '@dcl/sdk/ecs'
import { Vector3, Quaternion, Color4 } from '@dcl/sdk/math'

export type PbrParams = Parameters<typeof Material.setPbrMaterial>[1]

export const V3 = (x: number, y: number, z: number) => Vector3.create(x, y, z)

export function pbr(
  albedo: [number, number, number, number],
  opts: Partial<PbrParams> = {}
): PbrParams {
  return {
    albedoColor: Color4.create(albedo[0], albedo[1], albedo[2], albedo[3]),
    roughness: 0.92,
    metallic: 0.05,
    ...opts
  }
}

interface PartOpts {
  parent?: Entity
  rotation?: Quaternion
  collider?: boolean | 'pointerOnly'
  castShadow?: boolean
}

function finish(e: Entity, mat: PbrParams, opts: PartOpts): Entity {
  Material.setPbrMaterial(e, mat)
  if (opts.collider === true) {
    // default layers: physics + pointer (blocks avatar and shots)
    if (MeshRenderer.has(e)) {
      const kind = (MeshRenderer.get(e).mesh as { $case?: string })?.$case
      if (kind === 'sphere') MeshCollider.setSphere(e)
      else if (kind === 'cylinder') MeshCollider.setCylinder(e)
      else if (kind === 'plane') MeshCollider.setPlane(e)
      else MeshCollider.setBox(e)
    }
  } else if (opts.collider === 'pointerOnly') {
    const kind = (MeshRenderer.get(e).mesh as { $case?: string })?.$case
    if (kind === 'sphere') MeshCollider.setSphere(e, ColliderLayer.CL_POINTER)
    else if (kind === 'cylinder') MeshCollider.setCylinder(e, undefined, undefined, ColliderLayer.CL_POINTER)
    else MeshCollider.setBox(e, ColliderLayer.CL_POINTER)
  }
  return e
}

export function box(
  pos: Vector3,
  scale: Vector3,
  mat: PbrParams,
  opts: PartOpts = {}
): Entity {
  const e = engine.addEntity()
  Transform.create(e, {
    position: pos,
    scale,
    rotation: opts.rotation ?? Quaternion.Identity(),
    parent: opts.parent
  })
  MeshRenderer.setBox(e)
  return finish(e, mat, opts)
}

export function sphere(
  pos: Vector3,
  scale: Vector3,
  mat: PbrParams,
  opts: PartOpts = {}
): Entity {
  const e = engine.addEntity()
  Transform.create(e, {
    position: pos,
    scale,
    rotation: opts.rotation ?? Quaternion.Identity(),
    parent: opts.parent
  })
  MeshRenderer.setSphere(e)
  return finish(e, mat, opts)
}

export function cylinder(
  pos: Vector3,
  scale: Vector3,
  mat: PbrParams,
  opts: PartOpts & { radiusBottom?: number; radiusTop?: number } = {}
): Entity {
  const e = engine.addEntity()
  Transform.create(e, {
    position: pos,
    scale,
    rotation: opts.rotation ?? Quaternion.Identity(),
    parent: opts.parent
  })
  MeshRenderer.setCylinder(e, opts.radiusBottom, opts.radiusTop)
  return finish(e, mat, opts)
}

export function hide(e: Entity): void {
  VisibilityComponent.createOrReplace(e, { visible: false })
}
export function show(e: Entity): void {
  VisibilityComponent.createOrReplace(e, { visible: true })
}
export function isShown(e: Entity): boolean {
  return !VisibilityComponent.has(e) || VisibilityComponent.get(e).visible !== false
}

/** Park an entity far below the arena (pooled objects). */
export function park(e: Entity, y = -120): void {
  const t = Transform.getMutable(e)
  t.position = V3(t.position.x, y, t.position.z)
}

/** Deterministic pseudo-random generator (seeded) for set dressing. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}
/** Frame-rate independent damping factor. */
export function damp(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt)
}
/** Shortest-arc angle lerp (radians). */
export function lerpAngle(a: number, b: number, t: number): number {
  let d = (b - a) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return a + d * t
}
export function dist2D(
  ax: number,
  az: number,
  bx: number,
  bz: number
): number {
  const dx = ax - bx
  const dz = az - bz
  return Math.sqrt(dx * dx + dz * dz)
}
