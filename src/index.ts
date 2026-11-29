// THE FIRST FIRE — Pyrax, Warden of the Pyre.
// A ~5 minute final-boss encounter for GAME OVER 2026 (Decentraland SDK7).
// Game flow: onboarding (practice dummy) → gate challenge → 3-phase boss
// fight → Pyre Shield / Spark carry twist → finale & instant rematch.
import {
  engine,
  Transform,
  Material,
  inputSystem,
  InputAction,
  PointerEventType
} from '@dcl/sdk/ecs'
import { V3, hide, show } from './kit'
import {
  G,
  showBanner,
  BOSS_MAX_HP,
  P2_THRESHOLD,
  P3_THRESHOLD,
  SHARD_DMG,
  CORE_DMG,
  CHANNEL_SECONDS
} from './state'
import { initAudio, playSound } from './audio'
import {
  initFx,
  updateFx,
  spawnBurst,
  spawnImpact,
  spawnDamageNumber
} from './fx'
import { buildArena, updateArena, rockDummy, ArenaHandles } from './arena'
import {
  buildBoss,
  updateBoss,
  setBossMode,
  resetBoss,
  flashCore,
  flashShield,
  flashPart,
  bossPos,
  BossHandles
} from './boss'
import {
  initPlayer,
  updatePlayer,
  damagePlayer,
  playerPos,
  ShotHit
} from './player'
import { initUi } from './ui'

let arena: ArenaHandles
let boss: BossHandles

// spark state machine: hidden → waiting (at a brazier / dropped) → carried
type SparkMode = 'hidden' | 'waiting' | 'carried'
let sparkMode: SparkMode = 'hidden'
let sparkPos = { x: 0, y: -120, z: 0 }
let finaleT = -1
let emberTimer = 0
// hit-stop (core weak-point hits only): freeze boss progression for a
// beat, rate-limited to once per second — feel only, no numbers change
let hitStopUntil = -1
let nextHitStopAt = -1
let fireworkTimer = 0

// ------------------------------------------------------------ spark -------
function placeSpark(x: number, y: number, z: number): void {
  sparkPos = { x, y, z }
  Transform.getMutable(arena.spark).position = V3(x, y, z)
  Transform.getMutable(arena.sparkGlow).position = V3(x, y, z)
}

function spawnSpark(): void {
  const idx = Math.floor(Math.random() * arena.brazierSparkPos.length)
  const p = arena.brazierSparkPos[idx]
  sparkMode = 'waiting'
  show(arena.spark)
  show(arena.sparkGlow)
  placeSpark(p.x, p.y, p.z)
  spawnBurst(V3(p.x, p.y, p.z), {
    count: 4,
    color: [1, 0.62, 0.2],
    speed: 1.6,
    up: 2.4,
    life: 0.8,
    scale: 0.16
  })
}

function hideSpark(): void {
  sparkMode = 'hidden'
  G.carrying = false
  placeSpark(0, -120, 0)
  hide(arena.spark)
  hide(arena.sparkGlow)
}

function dropSpark(): void {
  const p = playerPos()
  sparkMode = 'waiting'
  G.carrying = false
  show(arena.spark)
  show(arena.sparkGlow)
  placeSpark(p.x, 0.55, p.z)
}

function updateSpark(): void {
  if (sparkMode === 'hidden') return
  if (sparkMode === 'carried') {
    const p = playerPos()
    placeSpark(p.x, p.y + 2.35, p.z)
  } else {
    // gentle bob wherever it waits
    const bob = Math.sin(G.time * 2.4) * 0.16
    Transform.getMutable(arena.spark).position = V3(
      sparkPos.x,
      sparkPos.y + bob,
      sparkPos.z
    )
    Transform.getMutable(arena.sparkGlow).position = V3(
      sparkPos.x,
      sparkPos.y + bob,
      sparkPos.z
    )
  }
}

/** Boss damage routed through here so a hit can knock the Spark loose. */
function bossDamagePlayer(amount: number): void {
  const before = G.playerHp
  damagePlayer(amount)
  if (G.playerHp < before && G.carrying && G.phase === 'fight') {
    dropSpark()
    showBanner('THE SPARK SLIPS FROM YOUR HANDS!', 'Pick it up again — quickly!', 2)
  }
}

// ------------------------------------------------------------ flow --------
function startFight(): void {
  G.phase = 'fight'
  if (G.fightStartAt === 0) G.fightStartAt = G.time
  setBossMode('combat')
  playSound('roar')
  playSound('gate')
  showBanner('LITTLE THIEF.', 'THAT FIRE IS NOT YOURS.', 3.4)
}

function resetFightToReady(): void {
  resetBoss()
  G.bossHp = BOSS_MAX_HP
  G.bossPhase = 1
  G.shieldUp = false
  G.shieldBroken = false
  G.shieldHintShown = false
  G.channelLeft = 0
  G.stunnedUntil = 0
  G.coreExposedUntil = 0
  hideSpark()
  G.phase = 'ready'
  showBanner('THE FIRE WAITS.', 'Tap the gate stone (or press E) to try again.', 3.2)
}

function onPlayerDeath(): void {
  if (G.phase === 'fight' || G.phase === 'finale') {
    finaleT = -1
    resetFightToReady()
  }
}

function startFinale(): void {
  G.phase = 'finale'
  finaleT = 0
  fireworkTimer = 0.45
  G.clearTime = G.time - G.fightStartAt
  G.carrying = false
  hideSpark()
  setBossMode('finale')
  playSound('roar')
  // opening eruption as the golem falls to his knees
  const bp = bossPos()
  spawnBurst(V3(bp.x, 5, bp.z), {
    count: 8,
    color: [1, 0.62, 0.2],
    speed: 4.5,
    up: 4,
    life: 1.1,
    scale: 0.22
  })
}

function fullRematch(): void {
  resetBoss()
  G.bossHp = BOSS_MAX_HP
  G.bossPhase = 1
  G.shieldUp = false
  G.shieldBroken = false
  G.shieldHintShown = false
  G.channelLeft = 0
  G.stunnedUntil = 0
  G.coreExposedUntil = 0
  G.playerHp = 100
  G.deaths = 0
  G.fightStartAt = 0
  G.clearTime = 0
  finaleT = -1
  hideSpark()
  G.phase = 'ready'
  showBanner('ONCE MORE.', 'Tap the gate stone (or press E).', 2.6)
}

// ------------------------------------------------------------ shots -------
function onShot(hit: ShotHit | null): void {
  if (!hit || (hit.entityId as unknown as number) === 0) return
  const id = hit.entityId
  const pos = hit.position

  // practice dummy (onboarding)
  if (id === arena.dummyCore) {
    spawnImpact(pos, [1, 0.62, 0.2], 0.42)
    rockDummy()
    spawnBurst(pos, {
      count: 2,
      color: [0.55, 0.85, 1],
      speed: 1.8,
      up: 1.2,
      life: 0.45,
      scale: 0.12
    })
    if (G.phase === 'onboarding' && !G.dummyDone) {
      G.dummyDone = true
      playSound('coretick')
      playSound('gate')
      // dummy core goes cold; the gate rune flares open
      Material.setPbrMaterial(arena.dummyGlow, {
        albedoColor: { r: 0.2, g: 0.25, b: 0.3, a: 1 },
        emissiveColor: { r: 0.3, g: 0.5, b: 0.7 },
        emissiveIntensity: 0.5,
        roughness: 0.6
      })
      Material.setPbrMaterial(arena.gateGlow, {
        albedoColor: { r: 0.3, g: 0.12, b: 0.03, a: 1 },
        emissiveColor: { r: 1, g: 0.45, b: 0.1 },
        emissiveIntensity: 2.6,
        roughness: 0.5
      })
      spawnBurst(pos, {
        count: 4,
        color: [1, 0.62, 0.2],
        speed: 2.2,
        up: 2,
        life: 0.7,
        scale: 0.16
      })
      showBanner('THE GATE IS UNSEALED.', 'Tap the gate stone (or press E) to face PYRAX.', 3.4)
    } else {
      playSound('tick')
    }
    return
  }

  if (G.phase !== 'fight') return

  // Pyre Shield eats everything while it is up
  if (G.shieldUp && (id === boss.shield || id === boss.core || boss.parts.has(id))) {
    flashShield()
    playSound('shieldhit')
    spawnImpact(pos, [1, 0.55, 0.2], 0.4)
    spawnBurst(pos, {
      count: 2,
      color: [1, 0.55, 0.2],
      speed: 2,
      up: 1,
      life: 0.4,
      scale: 0.13
    })
    if (!G.shieldHintShown) {
      G.shieldHintShown = true
      showBanner(
        'THE PYRE SHIELD TURNS YOUR SHARDS ASIDE.',
        'Grab the Spark at a brazier — carry it to the Frozen Heart!',
        4
      )
    }
    return
  }

  if (id === boss.core) {
    G.bossHp -= CORE_DMG
    flashCore()
    playSound('coretick')
    spawnImpact(pos, [1, 0.72, 0.3], 0.46)
    // weak-point juice: heavy burst, gold damage number, a beat of hit-stop
    spawnBurst(pos, {
      count: 5,
      color: [1, 0.8, 0.45],
      speed: 3.4,
      up: 2.2,
      life: 0.7,
      scale: 0.17
    })
    spawnDamageNumber(pos, CORE_DMG, true)
    if (G.time >= nextHitStopAt) {
      hitStopUntil = G.time + 0.08
      nextHitStopAt = G.time + 1
    }
  } else if (boss.parts.has(id)) {
    G.bossHp -= SHARD_DMG
    flashPart(id)
    playSound('tick')
    spawnImpact(pos, [0.95, 0.5, 0.25], 0.34)
    spawnBurst(pos, {
      count: 3,
      color: [0.55, 0.85, 1],
      speed: 2.4,
      up: 1.4,
      life: 0.5,
      scale: 0.13
    })
    spawnDamageNumber(pos, SHARD_DMG, false)
  } else {
    // scenery — small dust puff (player.ts already adds one for entity 0)
    spawnImpact(pos, [0.55, 0.5, 0.48], 0.2)
    return
  }

  if (G.bossHp <= 0) {
    G.bossHp = 0
    startFinale()
  }
}

// ------------------------------------------------------------ interact ----
function pollInteract(): void {
  // gate stone
  if (
    inputSystem.isTriggered(
      InputAction.IA_PRIMARY,
      PointerEventType.PET_DOWN,
      arena.gateStone
    )
  ) {
    if (G.phase === 'onboarding') {
      if (G.dummyDone) startFight()
      else {
        playSound('tick')
        showBanner('THE GATE IS SEALED.', "Shoot the practice dummy's core first.", 2.6)
      }
    } else if (G.phase === 'ready') {
      startFight()
    }
  }

  // spark pickup
  if (
    sparkMode === 'waiting' &&
    inputSystem.isTriggered(
      InputAction.IA_PRIMARY,
      PointerEventType.PET_DOWN,
      arena.spark
    )
  ) {
    sparkMode = 'carried'
    G.carrying = true
    playSound('pickup')
    showBanner('YOU CARRY THE FIRST FIRE.', 'To the Frozen Heart — north edge. Do not get hit!', 3)
  }

  // deliver the spark
  if (
    G.carrying &&
    inputSystem.isTriggered(
      InputAction.IA_PRIMARY,
      PointerEventType.PET_DOWN,
      arena.frozenHeart
    )
  ) {
    shatterShield()
  }
}

function shatterShield(): void {
  G.shieldUp = false
  G.shieldBroken = true
  G.channelLeft = 0
  G.carrying = false
  hideSpark()
  G.stunnedUntil = G.time + 8
  G.coreExposedUntil = G.time + 8
  playSound('shatter')
  playSound('stun')
  const hp = arena.heartPos
  spawnBurst(V3(hp.x, hp.y, hp.z), {
    count: 8,
    color: [0.85, 0.93, 1],
    speed: 3.4,
    up: 3,
    life: 0.9,
    scale: 0.2
  })
  // and the shield itself shatters around the boss: flash + ember-glass burst
  flashShield()
  const bp = bossPos()
  spawnBurst(V3(bp.x, 5, bp.z), {
    count: 7,
    color: [1, 0.62, 0.25],
    speed: 5,
    up: 2.5,
    life: 0.9,
    scale: 0.2
  })
  spawnImpact(V3(bp.x, 5, bp.z), [1, 0.65, 0.3], 1.4)
  showBanner('PLEASE... LITTLE THIEF...', '...IT IS ALL I HAVE. — The shield is shattered!', 4.2)
}

// ------------------------------------------------------------ phases ------
function checkPhases(dt: number): void {
  if (G.phase !== 'fight') return
  const newPhase = G.bossHp > P2_THRESHOLD ? 1 : G.bossHp > P3_THRESHOLD ? 2 : 3
  if (newPhase > G.bossPhase) {
    G.bossPhase = newPhase
    // the phase change reads as an event: ember eruption off his chest
    const bp = bossPos()
    spawnBurst(V3(bp.x, 4.2, bp.z), {
      count: 9,
      color: [1, 0.5, 0.15],
      speed: 6,
      up: 3.4,
      life: 1,
      scale: 0.24
    })
    spawnBurst(V3(bp.x, 4.2, bp.z), {
      count: 4,
      color: [1, 0.8, 0.5],
      speed: 3,
      up: 5,
      life: 1.2,
      scale: 0.18
    })
    spawnImpact(V3(bp.x, 4.2, bp.z), [1, 0.6, 0.2], 1.6)
    flashCore()
    if (newPhase === 2) {
      playSound('roar')
      showBanner('YOU SCRATCH THE STONE.', 'THE FIRE STIRS. — Pyrax is Kindled!', 3.4)
    } else if (newPhase === 3 && !G.shieldBroken && !G.shieldUp) {
      G.shieldUp = true
      G.channelLeft = CHANNEL_SECONDS
      playSound('roar')
      spawnSpark()
      showBanner(
        'NO. THE FIRE STAYS.',
        'The Pyre Shield is up — and he is channeling an incineration!',
        4.4
      )
    }
  }
  // incineration channel
  if (G.shieldUp) {
    G.channelLeft -= dt
    if (G.channelLeft <= 0) {
      G.channelLeft = 0
      // the channel completes: instant kill (death flow resets the fight)
      damagePlayer(99999)
    }
  }
}

function checkFinale(dt: number): void {
  if (G.phase !== 'finale' || finaleT < 0) return
  finaleT += dt
  // embers rain upward around the kneeling golem
  emberTimer -= dt
  if (emberTimer <= 0) {
    emberTimer = 0.3
    const a = Math.random() * Math.PI * 2
    const r = 4 + Math.random() * 16
    spawnBurst(V3(32 + Math.cos(a) * r, 0.3, 32 + Math.sin(a) * r), {
      count: 1,
      color: [1, 0.55, 0.18],
      speed: 0.5,
      up: 2.6,
      gravity: -0.6,
      life: 1.8,
      scale: 0.14
    })
  }
  // celebration fireworks bursting over the crater while he kneels
  fireworkTimer -= dt
  if (fireworkTimer <= 0) {
    fireworkTimer = 0.9
    const a = Math.random() * Math.PI * 2
    const r = 3 + Math.random() * 9
    const colors: [number, number, number][] = [
      [1, 0.62, 0.2],
      [1, 0.8, 0.45],
      [0.85, 0.93, 1]
    ]
    spawnBurst(
      V3(32 + Math.cos(a) * r, 7.5 + Math.random() * 2.5, 32 + Math.sin(a) * r),
      {
        count: 5,
        color: colors[Math.floor(Math.random() * colors.length)],
        speed: 2.6,
        up: 0.6,
        gravity: 3.2,
        life: 1.1,
        scale: 0.16
      }
    )
  }
  if (finaleT >= 3.0) {
    G.phase = 'victory'
    playSound('victory')
    finaleT = -1
  }
}

// ------------------------------------------------------------ main --------
export function main(): void {
  initAudio()
  initFx()
  arena = buildArena()
  boss = buildBoss()
  initPlayer(onShot, onPlayerDeath)
  initUi()
  G.onRematch = fullRematch
  hideSpark()

  engine.addSystem((dt: number) => {
    G.time += dt
    updatePlayer(dt)
    updateArena(arena, dt)
    // hit-stop: during the freeze the boss gets dt = 0 — his attacks,
    // projectiles, rings and poses hold while the player keeps moving
    const bossDt = G.time < hitStopUntil ? 0 : dt
    updateBoss(bossDt, { playerPos: playerPos(), damagePlayer: bossDamagePlayer })
    updateSpark()
    pollInteract()
    checkPhases(dt)
    checkFinale(dt)
    updateFx(dt)
  })

  showBanner('THE FIRST FIRE', 'Steal the flame from its keeper. Five minutes. One boss.', 4.5)
}
