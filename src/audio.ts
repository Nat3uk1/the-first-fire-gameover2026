// One-shot SFX playback. All clips are synthesized locally (scripts/gen-sounds.mjs).
import { engine, Entity, AudioSource, Transform } from '@dcl/sdk/ecs'
import { V3 } from './kit'

const FILES: Record<string, { url: string; volume: number }> = {
  shoot: { url: 'sounds/shoot.wav', volume: 0.55 },
  tick: { url: 'sounds/tick.wav', volume: 0.8 },
  coretick: { url: 'sounds/coretick.wav', volume: 0.9 },
  boom: { url: 'sounds/boom.wav', volume: 1.0 },
  whistle: { url: 'sounds/whistle.wav', volume: 0.8 },
  whoosh: { url: 'sounds/whoosh.wav', volume: 0.8 },
  hurt: { url: 'sounds/hurt.wav', volume: 0.9 },
  shieldhit: { url: 'sounds/shieldhit.wav', volume: 0.8 },
  pickup: { url: 'sounds/pickup.wav', volume: 0.9 },
  shatter: { url: 'sounds/shatter.wav', volume: 1.0 },
  roar: { url: 'sounds/roar.wav', volume: 1.0 },
  stun: { url: 'sounds/stun.wav', volume: 0.9 },
  victory: { url: 'sounds/victory.wav', volume: 1.0 },
  death: { url: 'sounds/death.wav', volume: 0.9 },
  gate: { url: 'sounds/gate.wav', volume: 0.9 }
}

const voices = new Map<string, Entity[]>()
const voiceIdx = new Map<string, number>()

export function initAudio(): void {
  // ambient drone loop (synthesized, seamless)
  const music = engine.addEntity()
  Transform.create(music, { position: V3(32, 3, 32) })
  AudioSource.create(music, {
    audioClipUrl: 'sounds/music.wav',
    playing: true,
    loop: true,
    global: true,
    volume: 0.34
  })
  for (const [name, def] of Object.entries(FILES)) {
    const pool: Entity[] = []
    // two voices for the rapid-fire clips, one for the rest
    const count = name === 'tick' || name === 'coretick' || name === 'shoot' ? 3 : 1
    for (let i = 0; i < count; i++) {
      const e = engine.addEntity()
      Transform.create(e, { position: V3(32, 3, 32) })
      AudioSource.create(e, {
        audioClipUrl: def.url,
        playing: false,
        loop: false,
        global: true,
        volume: def.volume
      })
      pool.push(e)
    }
    voices.set(name, pool)
    voiceIdx.set(name, 0)
  }
}

export function playSound(name: string): void {
  const pool = voices.get(name)
  if (!pool || pool.length === 0) return
  const idx = (voiceIdx.get(name) ?? 0) % pool.length
  voiceIdx.set(name, idx + 1)
  const def = FILES[name]
  // createOrReplace restarts the clip reliably
  AudioSource.createOrReplace(pool[idx], {
    audioClipUrl: def.url,
    playing: true,
    loop: false,
    global: true,
    volume: def.volume,
    currentTime: 0
  })
}
