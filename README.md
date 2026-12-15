# 双生小镇 · Twin Town Spotter

A spot-the-difference game in four hand-painted-feeling paper-cut scenes:
harbour dawn, dusk market, snow cabin, moon greenhouse. Two near-identical
pictures sit side by side; click either one where they differ and a gold
ring stamps both panels at once. A big counter always says how many
differences remain.

## Play

Open `game/index.html` in a desktop browser — no build step, no network,
no external assets. Every picture is drawn procedurally on Canvas 2D and
every sound is synthesised with WebAudio.

- **Mouse / touch**: click a difference on either picture.
- **Keyboard**: arrow keys or WASD move the crosshair, Enter/Space confirms,
  H = hint, P/Esc = pause, R = restart scene, M = mute.
- 7–9 differences per scene, 90–120 seconds on the clock, combo multiplier
  for fast consecutive finds, 3 hints per run, wrong clicks cost 5 seconds
  and 30 points. Clear all four scenes for an S/A/B/C rating.

## Source layout

| File | Job |
|---|---|
| `game/js/scenes-data.js` | Declarative scene + difference tables |
| `game/js/scene-renderer.js` | One `drawScene(ctx, scene, variant)` paints both panels; only registered differences branch |
| `game/js/game-state.js` | Rules: judging, combo, timer, hints, scoring, rating |
| `game/js/input.js` | Pointer + keyboard, normalised to panel coordinates |
| `game/js/audio-synth.js` | WebAudio sound bank, zero audio files |
| `game/js/main.js` | HUD, animation loop, effects, settlement cards |
| `game/css/style.css` | Page chrome: navy stage, gold counter, twin panels |

Screenshot states for the maker's captures: `?shot=cover`, `?shot=market`,
`?shot=snow`, `?shot=moon` load deterministic mid-game moments.

## Hand-in

`node main.ts` copies `game/` and `screenshots/` to `/output` (or
`MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` via the vendored
`buildDossier`. MIT licensed; see `LICENSE`.
