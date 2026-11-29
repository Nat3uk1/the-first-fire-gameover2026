// THE FIRST FIRE — shared game state & tuning constants.
// Single-player, per-visitor local state (no server), per DESIGN.md.

export const CENTER_X = 32
export const CENTER_Z = 32
export const ARENA_RADIUS = 30

// --- Tuning (DESIGN.md targets a 4–5 minute first clear) ---
export const BOSS_MAX_HP = 2400
export const P2_THRESHOLD = Math.floor(BOSS_MAX_HP * 0.66) // 1584
export const P3_THRESHOLD = Math.floor(BOSS_MAX_HP * 0.33) // 792
export const SHARD_DMG = 10
export const CORE_DMG = 20
export const FIRE_INTERVAL = 0.33 // ~3 shots / second cap
export const PLAYER_MAX_HP = 100
export const PLAYER_REGEN = 8 // hp per second after 5 s without damage
export const REGEN_DELAY = 5

export const SLAM_DMG = 25
export const VOLLEY_DMG = 12
export const RING_DMG = 15
export const SWIPE_DMG = 15
export const CHANNEL_SECONDS = 45 // P3 incineration channel

export type GamePhase = 'onboarding' | 'ready' | 'fight' | 'finale' | 'victory'

export const G = {
  phase: 'onboarding' as GamePhase,
  time: 0, // scene-local clock, seconds since load

  // player
  playerHp: PLAYER_MAX_HP,
  lastHurtAt: -99,
  deaths: 0,
  hurtFlash: 0, // 0..1 red vignette strength (UI)
  deathFade: 0, // 0..1 black fade (UI)

  // boss
  bossHp: BOSS_MAX_HP,
  bossPhase: 1,
  shieldUp: false,
  shieldBroken: false, // once shattered it never returns this fight
  stunnedUntil: 0,
  coreExposedUntil: 0,
  channelLeft: 0,
  shieldHintShown: false,

  // spark / onboarding
  carrying: false,
  dummyDone: false,

  // timing
  fightStartAt: 0, // first challenge press of this run (0 = not started)
  clearTime: 0,

  // UI text
  bannerText: '',
  bannerSub: '',
  bannerFrom: 0,
  bannerUntil: 0,

  // wired by index.ts
  onRematch: (): void => {}
}

export function showBanner(text: string, sub = '', dur = 3.4): void {
  G.bannerText = text
  G.bannerSub = sub
  G.bannerFrom = G.time
  G.bannerUntil = G.time + dur
}

export function fmtTime(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}
