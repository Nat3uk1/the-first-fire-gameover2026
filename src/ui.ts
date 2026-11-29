// HUD: boss bar, player HP, banners, prompts, P3 channel timer, victory panel.
import ReactEcs, {
  ReactEcsRenderer,
  UiEntity,
  Label,
  Button
} from '@dcl/sdk/react-ecs'
import { engine, UiCanvasInformation } from '@dcl/sdk/ecs'
import { Color4 } from '@dcl/sdk/math'
import { G, BOSS_MAX_HP, PLAYER_MAX_HP, CHANNEL_SECONDS, fmtTime } from './state'

const E = ReactEcs.createElement

const GOLD = Color4.create(1, 0.78, 0.35, 1)
const CREAM = Color4.create(1, 0.95, 0.85, 1)
const DIM = Color4.create(0.85, 0.8, 0.72, 1)

// ---------- responsive layout ----------
// The canvas size (virtual px) is the one signal every client reports,
// desktop and mobile alike — derive a compact layout from it instead of
// guessing at platforms. Non-compact values are the original desktop ones.
type BarWidth = number | `${number}%`
interface Layout {
  compact: boolean
  bossBarW: BarWidth
  chanBarW: BarWidth
  hpBarW: number
  bannerFs: number
  bannerSubFs: number
  bossLabelFs: number
  promptFs: number
  panelW: BarWidth
  panelPad: number
  panelTitleFs: number
  bottomMargin: number
}

function getLayout(): Layout {
  const info = UiCanvasInformation.getOrNull(engine.RootEntity)
  const w = info ? info.width : 1280
  const h = info ? info.height : 720
  // phone portrait (narrow) or phone landscape (short) → compact HUD
  const compact = w <= 860 || h <= 520
  if (!compact) {
    return {
      compact,
      bossBarW: 560,
      chanBarW: 420,
      hpBarW: 240,
      bannerFs: 30,
      bannerSubFs: 16,
      bossLabelFs: 17,
      promptFs: 18,
      panelW: 480,
      panelPad: 28,
      panelTitleFs: 30,
      bottomMargin: 20
    }
  }
  return {
    compact,
    bossBarW: '88%',
    chanBarW: '72%',
    hpBarW: 170,
    bannerFs: 21,
    bannerSubFs: 13,
    bossLabelFs: 14,
    promptFs: 15,
    panelW: '92%',
    panelPad: 18,
    panelTitleFs: 24,
    bottomMargin: 12
  }
}

function bar(
  width: BarWidth,
  height: number,
  pct: number,
  fill: Color4,
  track = Color4.create(0.08, 0.06, 0.06, 0.78)
) {
  const p = Math.max(0, Math.min(1, pct))
  return E(UiEntity, {
    uiTransform: { width, height, flexDirection: 'row' },
    uiBackground: { color: track }
  }, [
    E(UiEntity, {
      uiTransform: { width: `${Math.round(p * 1000) / 10}%`, height: '100%' },
      uiBackground: { color: fill }
    })
  ])
}

function promptText(): string {
  switch (G.phase) {
    case 'onboarding':
      return G.dummyDone
        ? 'The gate is unsealed — tap the gate stone (or press E)'
        : 'CLICK / TAP to fire frostshards — shoot the practice dummy\'s glowing CORE'
    case 'ready':
      return 'Tap the gate stone (or press E) to challenge PYRAX'
    case 'fight':
      if (G.carrying)
        return 'Carry the Spark to the FROZEN HEART — north edge of the arena!'
      if (G.shieldUp)
        return 'Shooting is useless — grab the Spark at a brazier (tap it)'
      if (G.time < G.stunnedUntil) return 'SHIELD SHATTERED — burn him down, aim for the CORE!'
      if (G.time < G.coreExposedUntil) return 'Core exposed — punish him!'
      if (G.bossPhase === 1) return 'Aim for the glowing CORE (2x damage). Watch the ground — dodge the slam!'
      if (G.bossPhase === 2) return 'Stand in the gap of the Ring of Fire!'
      return 'Finish him!'
    default:
      return ''
  }
}

function bannerAlpha(): number {
  if (G.time >= G.bannerUntil) return 0
  const inT = Math.min(1, (G.time - G.bannerFrom) / 0.3)
  const outT = Math.min(1, (G.bannerUntil - G.time) / 0.5)
  return Math.min(inT, outT)
}

function topSection(L: Layout) {
  const children: unknown[] = []
  const a = bannerAlpha()
  if (a > 0.01) {
    children.push(
      E(
        UiEntity,
        {
          uiTransform: {
            flexDirection: 'column',
            alignItems: 'center',
            margin: { top: 26 }
          }
        },
        [
          E(Label, {
            value: G.bannerText,
            fontSize: L.bannerFs,
            color: Color4.create(1, 0.8, 0.4, a),
            textAlign: 'middle-center',
            uiTransform: { width: '94%' }
          }),
          G.bannerSub
            ? E(Label, {
                value: G.bannerSub,
                fontSize: L.bannerSubFs,
                color: Color4.create(0.95, 0.9, 0.8, a),
                textAlign: 'middle-center',
                uiTransform: { width: '94%' }
              })
            : null
        ]
      )
    )
  }
  if (G.phase === 'fight' || G.phase === 'finale') {
    const phaseColor =
      G.bossPhase === 1
        ? Color4.create(0.95, 0.35, 0.12, 1)
        : G.bossPhase === 2
          ? Color4.create(1, 0.5, 0.1, 1)
          : Color4.create(1, 0.22, 0.08, 1)
    children.push(
      E(
        UiEntity,
        {
          uiTransform: {
            flexDirection: 'column',
            alignItems: 'center',
            margin: { top: 14 }
          }
        },
        [
          E(Label, {
            value: G.shieldUp
              ? 'PYRAX — PYRE SHIELD UP'
              : `PYRAX, WARDEN OF THE PYRE — PHASE ${G.bossPhase}`,
            fontSize: L.bossLabelFs,
            color: CREAM,
            textAlign: 'middle-center'
          }),
          bar(L.bossBarW, 18, G.bossHp / BOSS_MAX_HP, phaseColor),
          G.shieldUp
            ? E(
                UiEntity,
                {
                  uiTransform: {
                    flexDirection: 'column',
                    alignItems: 'center',
                    margin: { top: 6 }
                  }
                },
                [
                  E(Label, {
                    value: `INCINERATION IN ${fmtTime(Math.max(0, G.channelLeft))}`,
                    fontSize: 15,
                    color: Color4.create(1, 0.45, 0.3, 1),
                    textAlign: 'middle-center'
                  }),
                  bar(
                    L.chanBarW,
                    9,
                    G.channelLeft / CHANNEL_SECONDS,
                    Color4.create(1, 0.4, 0.15, 1)
                  )
                ]
              )
            : null
        ]
      )
    )
  }
  return E(
    UiEntity,
    {
      uiTransform: {
        width: '100%',
        flexDirection: 'column',
        alignItems: 'center',
        pointerFilter: 'none'
      }
    },
    children as never[]
  )
}

function bottomSection(L: Layout) {
  const hpPct = G.playerHp / PLAYER_MAX_HP
  const hpColor =
    hpPct > 0.5
      ? Color4.create(0.45, 0.9, 0.5, 1)
      : hpPct > 0.25
        ? Color4.create(0.95, 0.75, 0.25, 1)
        : Color4.create(0.95, 0.3, 0.2, 1)
  const prompt = promptText()
  return E(
    UiEntity,
    {
      uiTransform: {
        width: '100%',
        flexDirection: 'column',
        alignItems: 'center',
        margin: { bottom: L.bottomMargin },
        pointerFilter: 'none'
      }
    },
    [
      prompt
        ? E(Label, {
            value: prompt,
            fontSize: L.promptFs,
            color: GOLD,
            textAlign: 'middle-center',
            uiTransform: { width: '94%' }
          })
        : null,
      E(
        UiEntity,
        {
          uiTransform: {
            flexDirection: 'row',
            alignItems: 'center',
            margin: { top: 8 }
          }
        },
        [
          E(Label, { value: 'HP', fontSize: 15, color: DIM }),
          E(
            UiEntity,
            { uiTransform: { width: 8, height: 1 } }
          ),
          bar(L.hpBarW, 13, hpPct, hpColor),
          E(
            UiEntity,
            { uiTransform: { width: 8, height: 1 } }
          ),
          E(Label, {
            value: `${Math.ceil(G.playerHp)}`,
            fontSize: 15,
            color: DIM
          })
        ]
      )
    ]
  )
}

function victoryPanel(L: Layout) {
  return E(
    UiEntity,
    {
      uiTransform: {
        positionType: 'absolute',
        alignSelf: 'center',
        width: L.panelW,
        flexDirection: 'column',
        alignItems: 'center',
        padding: L.panelPad
      },
      uiBackground: { color: Color4.create(0.05, 0.04, 0.07, 0.9) }
    },
    [
      E(Label, {
        value: 'THE FIRST FIRE IS YOURS',
        fontSize: L.panelTitleFs,
        color: GOLD,
        textAlign: 'middle-center',
        uiTransform: { width: '100%' }
      }),
      E(Label, {
        value: 'You stole the flame from its keeper. It belongs to everyone now.',
        fontSize: 15,
        color: DIM,
        textAlign: 'middle-center',
        uiTransform: { width: '100%' }
      }),
      E(Label, {
        value: `Clear time  ${fmtTime(G.clearTime)}      Deaths  ${G.deaths}`,
        fontSize: 19,
        color: CREAM,
        textAlign: 'middle-center',
        uiTransform: { width: '100%' }
      }),
      E(Button, {
        value: 'FIGHT AGAIN',
        fontSize: 18,
        variant: 'primary',
        uiTransform: { width: 240, height: 52, margin: { top: 16 } },
        onMouseDown: () => {
          G.onRematch()
        }
      })
    ]
  )
}

function uiTree() {
  const L = getLayout()
  const children: unknown[] = [
    // hurt vignette + death fade overlays
    E(UiEntity, {
      uiTransform: {
        positionType: 'absolute',
        width: '100%',
        height: '100%',
        pointerFilter: 'none'
      },
      uiBackground: {
        // pulse curve: sharp spike on impact, eases out fast (hit feel)
        color: Color4.create(0.55, 0.05, 0.02, Math.pow(G.hurtFlash, 1.4) * 0.42)
      }
    }),
    E(UiEntity, {
      uiTransform: {
        positionType: 'absolute',
        width: '100%',
        height: '100%',
        pointerFilter: 'none'
      },
      uiBackground: { color: Color4.create(0, 0, 0, G.deathFade * 0.92) }
    }),
    topSection(L),
    // the dead middle band must never swallow taps/clicks meant as shots
    E(UiEntity, {
      uiTransform: { flex: 1, width: '100%', pointerFilter: 'none' }
    }),
    bottomSection(L)
  ]
  if (G.phase === 'victory') children.push(victoryPanel(L))
  return [
    E(
      UiEntity,
      {
        uiTransform: {
          width: '100%',
          height: '100%',
          flexDirection: 'column',
          alignItems: 'center'
        }
      },
      children as never[]
    )
  ]
}

export function initUi(): void {
  ReactEcsRenderer.setUiRenderer(uiTree)
}
