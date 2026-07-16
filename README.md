# 🌑 A Long Night

<div align="center">

**A top-down roguelike wave-shooter for the browser.**
Survive fifteen waves of a bottomless purple night, level up between fights, and put down whatever is waiting for you at the end of it.

[![Phaser](https://img.shields.io/badge/Phaser-3.87-8B5CF6?style=for-the-badge&logo=phaser&logoColor=white)](https://phaser.io)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-6.0-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev)

</div>

---

## What is this

Portals tear open across an infinite night field and monsters pour out. You have a knife, your wits, and whatever guns you can afford. Kill things, grab the XP and money they drop, and pick from a hand of roguelike upgrades every level. Every fifth wave, something much bigger climbs out of the portal instead.

There is no map, no checkpoints, no second chances — just you, the dark, and wave 15.

## ✨ Highlights

- **15-wave survival run** — escalating monster composition and pacing, capped by a boss at waves 5, 10, and **15**
- **Roguelike leveling** — 14 stackable abilities (damage, crit, pierce, multishot, lifesteal, dash, thorns, magnet…), 3 offered per level-up
- **A real arsenal** — knife → handgun → shotgun → rifle, bought from the between-wave Night Market with money monsters drop
- **6 monster tiers** with distinct behaviors — plodding walkers, a burst-lunging striker, a weaving flyer, and a telegraphed charging brute
- **3 bosses**, each with entrance cinematics, a dedicated HP bar, and its own pattern set — projectile fans, full rings, minion summons, teleports, and telegraphed AoE slams
- **Everything is procedural** — no image or audio assets shipped for FX: the ground, portals, particles, glow textures, and every sound effect are generated at runtime
- **One file to balance the whole game** — every tunable number lives in `src/config/balance.ts`, commented with intent

## 🎮 Controls

| Input | Action |
|---|---|
| `W` `A` `S` `D` | Move |
| Mouse | Aim & shoot (hold for automatic weapons) |
| `1`–`4` / scroll wheel | Switch weapon (owned only) |
| `R` | Reload |
| `Space` | Dash — unlocked via the *Shadow Step* ability |
| `B` / `Esc` | Open the shop (between waves) |
| `M` | Mute |

## 🚀 Running it

```bash
npm install
npm run dev      # → http://localhost:5199
```

```bash
npm run assets    # regenerate public/sprites/gen from ./sprites (already committed, rarely needed)
npm run build      # type-check + production build to dist/
npm run preview   # serve the production build locally
```

Requires Node.js and npm.

## 🧟 The bestiary

| Tier | Name | Behavior |
|---|---|---|
| 1 | Skeleton | Walker |
| 2 | Gnasher | Walker |
| 3 | Cyclops | Walker |
| 4 | Crawler | **Lunger** — bursts at you when close; punishes standing still |
| 5 | Winged Horror | **Flyer** — weaves sideways while closing in, harder to hit |
| 6 | Abomination | **Brute** — slow tank with a telegraphed charge |

| Wave | Boss |
|---|---|
| 5 | GLUTTON, THE DEVOURER |
| 10 | HYDRA OF THE VOID |
| 15 | THE LONG NIGHT ITSELF |

## 🧬 Abilities

Every level pauses the run and offers 3 of these, each stackable to level 3:

`⚔ Sharpened Fury` · `⚡ Adrenaline` · `👟 Night Runner` · `❤ Thick Skin` · `✚ Second Wind` · `🩸 Vampiric Edge` · `🧲 Soul Magnet` · `💰 Scavenger` · `➹ Piercing Rounds` · `🔱 Split Fire` · `🔄 Quick Hands` · `💨 Shadow Step` · `🌵 Barbed Aura` · `🎯 Deadeye`

## 🗂 Project layout

```
sprites/                        original art (source of truth, untouched)
tools/preprocess-assets.mjs     packs loose frames into spritesheets, chroma-keys
                                 labeled sheets, emits public/sprites/gen/manifest.json
tools/e2e.mjs, screens.mjs, …    headless playtests (playwright-core + system Edge)

src/
├─ config/
│  ├─ balance.ts                ALL tuning numbers — player, weapons, monsters,
│  │                             bosses, waves, economy, XP curve, abilities, portals
│  └─ types.ts                  shared types
├─ scenes/                      Boot, Preload, Menu, Game, Hud, LevelUp, Shop,
│                                GameOver, Victory
├─ entities/                    Player, Monster, Boss, Portal, Pickup
└─ systems/                     procedural textures, GroundSystem (infinite map),
                                 abilities, AudioSystem (WebAudio synth),
                                 DamageNumbers, rng
```

Balance lives **only** in `src/config/balance.ts`. All audio is synthesized at runtime — there isn't a single sound file in the repo.

## 🛠 Tech stack

Built with **[Phaser 3](https://phaser.io)** for rendering and arcade physics, **[Vite](https://vitejs.dev)** for the dev server and bundling, and **TypeScript** end to end. The asset pipeline (`tools/preprocess-assets.mjs`) is a standalone Node script that slices raw art sheets into game-ready spritesheets with automatic background removal.
