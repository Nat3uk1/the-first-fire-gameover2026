# GAME OVER 2026 — Boss Fight Design

**Working title:** *THE FIRST FIRE — Pyrax, Warden of the Pyre*
One arena, one boss, one twist, five minutes. Designed point-by-point against the seven equally-weighted judging criteria.

## The fantasy (and why it fits the builder)

The player steps into a volcanic crater arena as a Prometheus figure: the First Fire burns at the centre of the world, and its keeper — **PYRAX, Warden of the Pyre**, a 12-metre ember golem — refuses to let humanity have it. Steal the fire. This is the same Prometheus thread as Holiday's own game work, so the theme is personal, not generic — and the phase-3 twist (below) turns his signature "teach / pass it on" idea into a mechanic: you win by *carrying the fire*, not just by shooting.

## The boss

**PYRAX** — a hulking golem assembled from black basalt plates with molten seams (emissive orange cracks that brighten as phases advance). Built from primitives + a small set of low-poly glTF pieces so it reads at distance and animates by code (limb swings, core pulse) without skeletal-animation risk. Signature features:

- A **glowing chest core** — the weak point (2× damage), visibly cracks and flares at each phase change.
- **Scale + silhouette:** 12 m tall in a 64 m arena; readable from spawn.
- **Personality:** it speaks in UI banner lines + rumble audio ("LITTLE THIEF. THAT FIRE IS NOT YOURS."). At 33% it stops taunting and starts *begging the fire not to leave* — a small, memorable character turn.

## Player verbs (SDK7-safe, desktop-first)

- **Move / jump** — native avatar movement. Dodging is positional; the arena has 4 basalt pillars as real cover.
- **Frostshard shot (left click)** — raycast from the camera; tracer line, impact flash, hit "tick" sound. Damage 10, core hits 20. No reload, modest fire-rate cap — aiming at the core under pressure is the skill.
- **Interact (E)** — pick up / deliver the **Spark** in phase 3; also starts the fight at the gate.
- **Health:** 100 HP. Slow regen after 5 s without damage (fairness lever). Death → instant reset to the gate, boss resets, death counter ticks, **retry takes < 5 seconds** (organizers explicitly reward "want to try again the second they lose").

## Attacks (4 distinct, all telegraphed)

1. **Flame Slam** (P1+) — Pyrax raises both arms; a red ring decal blooms at the player's position for 1.2 s, then a slam: 25 dmg inside the ring, camera-shake + boom. Leaves the core exposed for 2.5 s (the punish window — teaches the core loop).
2. **Ember Volley** (P1+) — a fan of 5 arcing ember projectiles with a rising whistle cue; 12 dmg each; strafing or pillar cover defeats it. Projectiles are pooled entities, distance-based hit checks.
3. **Ring of Fire** (P2+) — an expanding annulus of flame sweeps the arena with a **gap arc**; the player repositions into the gap (or times a jump at the pillars). 15 dmg on contact. Two rings in P2, three faster rings in P3.
4. **Pyre Shield + Spark Carry** (P3 mechanic, see below) — not a damage attack but the fight's signature interaction.

Plus a simple contact swipe if the player camps in melee range.

## Phases & the twist

- **Phase 1 — The Warden (100→66%, ~70 s).** Slow advance, Slam + Volley. Pure teaching phase: telegraphs are generous, core windows long.
- **Phase 2 — Kindled (66→33%, ~80 s).** Pyrax cracks open: faster, Ring of Fire joins, Slam becomes a double-slam, core windows shorter. Music layer intensifies; arena braziers flare.
- **Phase 3 — The Pyre Unbound (33→0%, ~90 s).** **The twist:** at 33% Pyrax slams the ground and raises a **Pyre Shield — fully invulnerable** — and starts channeling a 45-second arena-wide incineration. Shooting does nothing. The four braziers spit out a **Spark**; the player must grab it (E), carry it (move speed −15%, dropping it if hit) to the **Frozen Heart** at the arena's edge, and plunge it in — the shield shatters in a steam burst and Pyrax is stunned for a long final punish window. If the channel completes, it's an instant kill — but 45 s is generous, and a failed carry just respawns the Spark. Finish the HP bar inside the punish windows; at 0 HP the finale plays.

**Finale (~20 s):** Pyrax kneels, the core lifts out as a floating flame, embers rain upward, banner: **"THE FIRST FIRE IS YOURS."** Clear-time + death-count screen, one-click **Fight Again** (full reset). Victory must feel like stealing fire for mankind, not like a score screen.

**Lose flow:** death at any point → 1 s fade, respawn at gate, boss at full, counter +1, no loading, no penalty text. Average first-clear target: 1–2 deaths, ~5 min total session.

## Difficulty curve (target: completable in ≤5 min incl. onboarding)

| Segment | Time budget | What it teaches / does |
|---|---|---|
| Spawn + onboarding | ~20 s | 3 ground signs + a practice target dummy: "CLICK to shoot the core. E to interact." One forced core-hit on the dummy opens the gate. |
| Phase 1 | ~70 s | Telegraph reading, core punish windows. Boss HP share tuned so ~35 clean hits (or ~18 core hits) clears the phase. |
| Phase 2 | ~80 s | Adds Ring positioning; damage pressure rises (regen still forgiving). |
| Phase 3 | ~90 s | Shield + carry under fire; long stun windows make the kill feel earned and fast. |
| Finale | ~20 s | Payoff, clear time, instant rematch. |

Total boss HP ≈ 2,400 (shard 10 / core 20, ~3 shots/s cap) — tuned in playtests Nov 27–29 so a competent first-timer clears in 4–5 minutes and a sloppy one dies once and still finishes.

## Criterion-by-criterion targeting

| Criterion | What ships for it |
|---|---|
| **Boss Design** | 12 m ember golem, readable silhouette, emissive crack system that evolves per phase, banner voice lines, a character turn in P3 |
| **Boss Mechanics** | 4 telegraphed attacks + punish-window core loop + phase-3 carry mechanic; every attack has a distinct counter (move / cover / position / interact) |
| **Gameplay & Controls** | Two verbs only (click, E) + native movement; 20-second forced onboarding with a practice dummy; instant retry |
| **Challenge & Victory** | Fair telegraphs, HP regen, generous P3 timer; scripted kneel-and-flame finale with clear time and rematch |
| **Creativity & Originality** | The boss goes *invulnerable* and the fight becomes a fire-carrying heist — Prometheus theme turned into mechanics, echoing the indirect-objective style the organizers showcased |
| **World Design & Presentation** | Circular volcanic crater arena, 4 cover pillars, braziers that react to phases, skybox/lighting shift per phase, layered music + full SFX (audio is a known scoring lever in DCL jams) |
| **Technical Quality** | Single-player local state, pooled projectiles, ≤60k triangles, ≤300 live entities, <30 MB scene, no server dependency, deterministic reset logic |

## Build plan (Nov 25 → Dec 1, CST)

- **Nov 25 (today):** Recon + design (done). Holiday's ~15 min: join jam, EVM address, World request form. Scaffold → greybox arena + movement/shooting + boss dummy with HP bar.
- **Nov 26:** Boss state machine; Phase 1–2 attacks with telegraphs; player HP/death/respawn; HUD (boss bar, player HP, banners). First end-to-end playable fight.
- **Nov 27:** Phase 3 (shield + Spark carry), finale + win/lose flow, onboarding dummy/signs. **Test-deploy to the World the moment ACL lands** and run it in the real desktop client. First full timing playtest (target ≤5 min).
- **Nov 28:** Art & audio pass: golem build-out, arena dressing, phase lighting, music/SFX, banner lines. Cover image + screenshots for itch.
- **Nov 29:** Tuning pass (HP/damage/telegraph timings from playtests), bug hardening, performance check vs budgets. GitHub repo public with MIT license + README; itch page drafted with all required fields.
- **Nov 30:** **Final deploy in the morning (CST)**, full verification run in-World, submit on itch well before the Dec 1 07:59 CST deadline — then **hands off the World completely** until winners are announced Dec 11 (any later deployment = disqualification).
- **Dec 1, 07:59 CST:** Deadline. Buffer is intentional: everything deadline-facing is done a day early.

## Open items / dependencies

- RGL World grant (Holiday's form, Nov 25) — the critical path. Local building is unaffected while waiting.
- Boss model approach (primitives + few glTF pieces) to be validated in the Nov 26 greybox for silhouette/readability before committing art time.
- Audio: all SFX/music must be original or properly licensed and credited (code is MIT; assets documented separately per the official FAQ).
