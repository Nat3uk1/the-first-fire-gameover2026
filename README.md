# THE FIRST FIRE — Pyrax, Warden of the Pyre

A ~5-minute final boss fight built in **Decentraland (SDK7)** for the
**GAME OVER 2026: The Final Boss Fight** game jam by DCL Regenesis Labs.

You are the fire-thief. The First Fire burns at the centre of a volcanic
crater, and its keeper — **PYRAX**, a 12-metre ember golem — refuses to let
humanity have it. Crack his glowing chest core, survive his flame, and when
his Pyre Shield makes him invulnerable, stop shooting: grab the **Spark**,
carry it through the fire, and plunge it into the **Frozen Heart** to shatter
the shield. Steal the fire.

## How to play

The fight is designed to be finished in about 5 minutes, onboarding included.
Death is cheap: you respawn at the gate in seconds and the boss resets — try
again immediately.

| Input | Action |
|---|---|
| **W A S D** | Move |
| **Mouse** | Look / aim |
| **Left click** | Shoot frostshards — aim for the glowing chest core (2× damage) |
| **E** | Interact: open the gate, pick up / deliver the Spark |
| **Space** | Jump |
| **Shift** | Sprint |

**The fight, in three phases**

1. **The Warden (100–66%)** — Flame Slam (dodge the red ring, then punish the
   exposed core) and Ember Volley (strafe or use the basalt pillars as cover).
2. **Kindled (66–33%)** — faster, double slams, and the Ring of Fire: an
   expanding wall of flame with one gap. Be in the gap.
3. **The Pyre Unbound (33–0%)** — Pyrax raises the Pyre Shield and starts a
   45-second incineration channel. Shooting does nothing. Take the Spark from
   a brazier, carry it (you can't shoot while carrying, and getting hit drops
   it) to the Frozen Heart, and shatter the shield for a long stun window.
   Finish him there.

Win, and the core lifts out of his chest as a floating flame:
**THE FIRST FIRE IS YOURS.** Your clear time and death count are shown, with
a one-click rematch.

## Run it locally

Requirements: Node.js ≥ 16 and the Decentraland desktop client (or web
client) for a full in-world run.

```bash
npm install     # install SDK dependencies
npm run start   # local preview server on :8000
npm run build   # type-check + bundle to bin/index.js
```

Deployment to a Decentraland World (requires a World NAME you own, or
deployment permissions on one):

```bash
# set worldConfiguration.name in scene.json first, then:
npm run deploy -- --target-content https://worlds-content-server.decentraland.org
```

## Tech notes

- TypeScript on Decentraland SDK 7.33, ECS architecture, single-player with
  per-visitor local state (no server).
- 4×4 parcels (64 m × 64 m) circular crater arena; pooled projectiles and
  effects; target < 30 MB total scene size.
- All sound effects and the music loop are original, synthesized
  programmatically — see `scripts/gen-sounds.mjs` and `sounds/`.

## Credits

- **Game design, code, art & audio:** Dess Holiday （超级邪恶秘密工作室）
- **Engine / platform:** Decentraland SDK7
- **Jam:** GAME OVER 2026: The Final Boss Fight — DCL Regenesis Labs
- AI-assisted development was used in the making of this game, as expressly
  permitted by the jam rules.

## License

The **code** in this repository is released under the [MIT License](LICENSE).
Original art and audio assets remain © Dess Holiday, all rights reserved,
unless stated otherwise.
