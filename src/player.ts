// Player kit: click-to-shoot frostshards via a continuous camera raycast,
// health / regen / death / instant respawn at the gate.
import {
  engine,
  Entity,
  Transform,
  Raycast,
  RaycastResult,
  RaycastQueryType,
  inputSystem,
  InputAction,
  PointerEventType
} from '@dcl/sdk/ecs'
import { Vector3 } from '@dcl/sdk/math'
import { V3 } from './kit'
import {
  G,
  PLAYER_MAX_HP,
  PLAYER_REGEN,
  REGEN_DELAY,
  FIRE_INTERVAL
} from './state'
import { playSound } from './audio'
import { spawnTracer, spawnImpact, spawnBurst } from './fx'
import { movePlayerTo } from '~system/RestrictedActions'

export interface ShotHit {
  entityId: Entity // 0 means "no entity" (hit scenery without a collider id)
  position: Vector3
}

type ShotCallback = (hit: ShotHit | null) => void
type DeathCallback = () => void

let raycastProxy: Entity = 0 as Entity
let onShot: ShotCallback = () => {}
let onDeath: DeathCallback = () => {}
let lastShotAt = -99
let dead = false
let deathAt = 0

export function playerPos(): Vector3 {
  return Transform.get(engine.PlayerEntity).position
}
export function playerChestPos(): Vector3 {
  const p = playerPos()
  return V3(p.x, p.y + 1.3, p.z)
}

export function initPlayer(shotCb: ShotCallback, deathCb: DeathCallback): void {
  onShot = shotCb
  onDeath = deathCb
  raycastProxy = engine.addEntity()
  Transform.create(raycastProxy, { position: V3(32, 2, 10) })
  Raycast.create(raycastProxy, {
    direction: { $case: 'localDirection', localDirection: Vector3.Forward() },
    maxDistance: 140,
    queryType: RaycastQueryType.RQT_HIT_FIRST,
    continuous: true
  })
}

export function damagePlayer(amount: number): void {
  if (dead || G.phase !== 'fight') return
  G.playerHp -= amount
  G.lastHurtAt = G.time
  G.hurtFlash = 1
  if (G.playerHp <= 0) {
    G.playerHp = 0
    die()
  } else {
    playSound('hurt')
  }
}

function die(): void {
  dead = true
  deathAt = G.time
  G.deaths += 1
  G.deathFade = 1
  playSound('death')
  onDeath()
  // instant respawn at the gate — retry must take < 5 s end to end
  void movePlayerTo({
    newRelativePosition: { x: 32, y: 0, z: 7 },
    cameraTarget: { x: 32, y: 3, z: 32 }
  })
  G.playerHp = PLAYER_MAX_HP
  G.lastHurtAt = G.time
}

export function isDead(): boolean {
  return dead
}

export function updatePlayer(dt: number): void {
  // death fade clears shortly after respawn
  if (dead && G.time - deathAt > 0.9) dead = false
  G.deathFade = Math.max(0, G.deathFade - dt * 1.4)
  G.hurtFlash = Math.max(0, G.hurtFlash - dt * 2.4)

  // keep the raycast proxy glued to the camera
  const cam = Transform.get(engine.CameraEntity)
  const proxy = Transform.getMutable(raycastProxy)
  proxy.position = V3(cam.position.x, cam.position.y, cam.position.z)
  proxy.rotation = cam.rotation

  // regen after REGEN_DELAY seconds without damage
  if (
    G.phase === 'fight' &&
    G.playerHp > 0 &&
    G.playerHp < PLAYER_MAX_HP &&
    G.time - G.lastHurtAt > REGEN_DELAY
  ) {
    G.playerHp = Math.min(PLAYER_MAX_HP, G.playerHp + PLAYER_REGEN * dt)
  }

  // shooting
  const canShoot =
    !dead &&
    !G.carrying &&
    (G.phase === 'onboarding' || G.phase === 'ready' || G.phase === 'fight')
  if (
    canShoot &&
    G.time - lastShotAt >= FIRE_INTERVAL &&
    inputSystem.isTriggered(InputAction.IA_POINTER, PointerEventType.PET_DOWN)
  ) {
    lastShotAt = G.time
    fireShard(cam.position)
  }
}

function fireShard(camPos: Vector3): void {
  playSound('shoot')
  const result = RaycastResult.getOrNull(raycastProxy)
  const origin = V3(camPos.x, camPos.y, camPos.z)
  // muzzle point: a little below the camera (hand height)
  const muzzle = V3(origin.x, origin.y - 0.25, origin.z)
  // muzzle burst — a single frost spark at the hand, even on a skyward miss
  spawnBurst(muzzle, {
    count: 1,
    color: [0.55, 0.85, 1],
    speed: 0.9,
    up: 0.2,
    gravity: 0,
    life: 0.28,
    scale: 0.09
  })
  if (!result || result.hits.length === 0 || !result.hits[0].position) {
    onShot(null)
    return
  }
  const hit = result.hits[0]
  const pos = hit.position as Vector3
  spawnTracer(muzzle, pos)
  const entityId = (hit.entityId ?? 0) as Entity
  if (entityId === (0 as Entity)) {
    spawnImpact(pos, [0.5, 0.5, 0.55], 0.22)
  }
  onShot({ entityId, position: pos })
}
