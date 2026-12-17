# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

Asteroids clone in plain HTML5 Canvas + vanilla JS (ES6+). No dependencies, no bundler, no package.json, no tests, no linter. The README and in-game text are in Spanish; keep code comments and UI strings in Spanish for consistency.

## Running

Open `index.html` directly in a browser, or serve the folder: `npx serve .` (then http://localhost:3000).

## Architecture

All game logic lives in a single file, `game.js` (loaded by `index.html`, which provides the `#canvas` element). It is a script, not a module, with `'use strict'` and global state.

- **Fixed 800x600 world** (`W`, `H`). Everything wraps toroidally via `wrap()`; bullets, asteroids and the ship all use it. Particles do not wrap.
- **Loop**: `loop(ts)` → `update(dt)` → `draw()`. `dt` is in seconds and clamped to 0.05 to avoid tunneling after tab switches. All speeds and timers are in px/s or s.
- **State machine** via the global `state`: `'playing'`, `'dead'` (2s `deadTimer` while asteroids/particles keep moving, then `ship.reset()`), `'gameover'` (Space calls `initGame()`). `update()` early-returns per state.
- **Entities** are classes (`Ship`, `Bullet`, `Asteroid`, `Particle`), each with `update(dt)` and `draw()`. Removal uses a `dead` flag and per-frame array `.filter()`; there is no entity manager. Collisions are circle checks with `dist()` against `radius` (ship vs asteroid uses `a.radius * 0.82` for forgiveness).
- **Asteroid sizes** are 1–3, indexing the parallel arrays `RADII`, `SPEEDS`, `POINTS` (index 0 unused). `split()` spawns two of `size - 1`. Note smaller asteroids give more points.
- **Input**: `keys` holds held state; `justPressed` + `pressed(code)` gives one-shot edge detection that is consumed on read (used for Space to fire and to restart).
- **Level flow**: clearing all asteroids calls `nextLevel()`, which spawns `3 + level` asteroids outside a safe radius around the center and resets the ship (with 3s invincibility, shown as blinking).

## Notes

- The README mentions power-ups and a "shooting star" asteroid type, but neither exists in `game.js` yet.
- Tuning constants (thrust, drag, rotation, bullet speed/TTL, cooldown) are inline in `Ship.update`, `Ship.tryShoot` and `Bullet`.
