# ASHEN BANNER — Turn-Based Tactics at the Ember Ford

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/zeromix555/ashen-banner/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/zeromix555/ashen-banner/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

An original turn-based tactics game, played in a desktop browser from static files with no network requests. Six heroes — Sera the Knight, Tomas the Spearman, Wren the Archer, Ivo the Ember Mage, Maud the Cleric and Juno the Cavalier — cross a 12×9 terrain grid against a Warlord's force. **Every round all thirteen units act once, fastest first**, heroes and enemies interleaved, and the turn-order strip across the top always shows who moves next. Defeat the Warlord before round 14 ends; if Sera falls, the banner falls with her. Three maps that end: the Ember Ford, the Cinderwood Ambush, and the Salt Banner.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

Mouse: click a **blue tile** to move, click an enemy in the **red weapon-range ring** to see the damage forecast, click again (or ATTACK) to strike. Keyboard mirrors it: arrows move the cursor, `Enter` clicks, `Tab` jumps to the active hero, `E` waits, `H` help, `M` sound, `R` restart, `Esc` back. Add `?seed=anything` to replay the same battle rolls. No build step, no network — `game/` is plain static files.

## The game

- **Turn order that matters:** speed interleaves both armies, so Juno (SPD 10) strikes before the raiders answer, and the Brute (SPD 3) lumbers last. Positioning is planning two turns deep.
- **Forecast before you commit:** every attack previews damage, hit %, crit %, terrain notes and the counterattack — and the log explains a miss ("68% to hit; Cinderwood cover").
- **Terrain changes the plan:** Cinderwood +2 DEF/+20 avoid, hills grant +10 HIT shooting down, forts and villages heal each round, the river forces the bridge chokepoint, salt flats leave you exposed.
- **Abilities that combine:** Juno's Charge (+3 after 3+ tiles) and Trample shove, Tomas's Sweep into a packed line, Ivo's Ember Nova splash, Wren's Piercing Shot ignoring fort DEF at range 4, Sera's Bulwark armouring the front line, Maud's Mend and Radiance.
- **An enemy that thinks:** the AI scores every reachable square — lethal blows first, focus on the wounded and on Sera, good terrain, fear of counters; bowmen keep their distance and the Warlord holds his fort until you come close.
- **Feel:** distinct silhouettes per class, HP bars with numbers, floating CRIT/MISS text, a battle log, star-rated victories, cleared-map tracking, and a war-drum plus steel-and-horn effects synthesised live with WebAudio. No image or audio files at all.

## Layout

- `game/index.html` — the page and canvas.
- `game/src/data.js` — terrain, the eleven unit classes, the six heroes, and the three maps.
- `game/src/engine.js` — battle state, Dijkstra movement ranges, combat forecast and resolution, specials, and the enemy AI.
- `game/src/render.js` — all canvas painting: board, terrain, unit silhouettes, range overlays, turn-order strip, inspector/forecast panel, overlays.
- `game/src/audio.js` — the WebAudio synth: war-drum, steel, horns.
- `game/src/main.js` — input, turn flow, enemy pacing, and the `?shot=` screenshot staging.
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` via `vendor/makefun-game.ts`.
- `screenshots/` — four real renders (move + range overlay mid-battle, the damage forecast, the Warlord's counter-crit, victory).

## License

MIT — see `LICENSE`.
