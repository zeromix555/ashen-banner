// ASHEN BANNER — main: input, turn flow, enemy pacing and screenshot staging.
// Click a blue tile to move, a red-ringed enemy to forecast, then confirm.
// Keyboard mirrors the mouse: arrows move the cursor, Enter clicks, E waits.

import { CLASSES, MAPS } from './data.js';
import {
  newBattle, activeUnit, moveRange, pathTo, attackTilesFrom, targetsFrom, forecast,
  attackAction, healAction, specialAction, advanceTurn, executeEnemyTurn,
  unitAt, pushLog, addFloater, dist, key,
} from './engine.js';
import { drawGame, computeButtons, BOARD, W, H } from './render.js';
import { sfx, setMuted, isMuted, startDrum, stopDrum } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = params.get('seed') || 'ashen-banner';

const view = {
  screen: 'title', state: newBattle(0, seed), mode: 'move',
  moveTiles: [], attackTiles: [], healTiles: [], path: null,
  cursor: { x: 1, y: 4 }, hoverUnit: null, hoverButton: null,
  forecastTarget: null, forecast: null, attackable: [], healable: [],
  buttons: [], hint: '', showHelp: false, cleared: [false, false, false],
};
try { view.cleared = JSON.parse(localStorage.getItem('ashen-banner-cleared') || '[false,false,false]'); } catch { /* private mode */ }

let enemyTimer = null;
let rangeCache = null;

function specialRange(unit) {
  if (unit.cls === 'archer') return [2, 4];
  if (unit.cls === 'mage') return [1, 2];
  if (unit.cls === 'cavalier') return [1, 1];
  return unit.range;
}

function refreshOverlays() {
  const { state } = view;
  const active = activeUnit(state);
  view.moveTiles = []; view.attackTiles = []; view.healTiles = [];
  view.attackable = []; view.healable = []; view.path = null;
  if (!active || active.side !== 'hero' || state.phase !== 'play') return;
  view.attackable = targetsFrom(state, active);
  if (active.cls === 'cleric') {
    view.healable = state.units.filter(u => u.alive && u.side === 'hero' && u.hp < u.maxHp && dist(u, active) <= 2);
  }
  if (view.mode === 'move') {
    rangeCache = moveRange(state, active);
    view.moveTiles = [...rangeCache.values()].filter(n => !(n.x === active.x && n.y === active.y));
    view.attackTiles = attackTilesFrom(active, active.x, active.y)
      .filter(t => { const u = unitAt(state, t.x, t.y); return u && u.side === 'enemy'; });
  } else if (view.mode === 'action' || view.mode === 'attack-target' || view.forecastTarget) {
    view.attackTiles = attackTilesFrom(active, active.x, active.y);
    if (active.cls === 'cleric') view.healTiles = attackTilesFrom(active, active.x, active.y, [0, 2])
      .filter(t => { const u = unitAt(state, t.x, t.y); return u && u.side === 'hero' && u.hp < u.maxHp; });
  } else if (view.mode === 'special-target') {
    view.attackTiles = attackTilesFrom(active, active.x, active.y, specialRange(active));
  } else if (view.mode === 'heal-target') {
    view.healTiles = attackTilesFrom(active, active.x, active.y, [0, 2]);
  }
  if (view.forecastTarget) view.forecast = forecast(state, active, view.forecastTarget);
}

function setHint() {
  const { state } = view;
  const active = activeUnit(state);
  if (view.screen === 'title') view.hint = 'Choose a map to raise the banner.';
  else if (state.phase === 'intro') view.hint = state.map.title + ' — click to begin.';
  else if (state.phase === 'over') view.hint = state.result.won ? '⚑ Victory! The banner stands.' : '☠ Defeat. Regroup and try again.';
  else if (!active) view.hint = '';
  else if (active.side === 'enemy') view.hint = '⚔ Enemy turn: ' + active.name + ' the ' + CLASSES[active.cls].label + ' is moving…';
  else if (view.forecastTarget) view.hint = 'Forecast shown — ATTACK to strike, or Back to reconsider. Click the target again to confirm.';
  else if (view.mode === 'move') view.hint = '▶ ' + active.name + ' (' + CLASSES[active.cls].label + ', MOVE ' + active.move +
    '): click a blue tile to move, an enemy in the red ring to attack from here, or ' + active.name + ' to stay.';
  else if (view.mode === 'action') view.hint = active.name + ' is in position — Attack, ' +
    (active.cls === 'cleric' ? 'Mend, ' : '') + '★ ' + CLASSES[active.cls].special + ', or Wait.';
  else if (view.mode === 'special-target') view.hint = '★ ' + CLASSES[active.cls].special + ': click a target in the red ring.';
  else if (view.mode === 'heal-target') view.hint = '✚ Mend: click a wounded ally in the green ring.';
  else view.hint = 'Click an enemy in the red ring to see the forecast.';
}

function startMap(index) {
  clearTimeout(enemyTimer);
  view.state = newBattle(index, seed);
  view.screen = 'battle';
  view.mode = 'move'; view.forecastTarget = null; view.forecast = null; view.hoverUnit = null;
  view.state.phase = 'intro';
  const first = activeUnit(view.state);
  if (first) view.cursor = { x: first.x, y: first.y };
  refreshOverlays(); setHint();
}

function beginBattle() {
  view.state.phase = 'play';
  startDrum();
  sfx.round();
  setupTurn();
}

function setupTurn() {
  const { state } = view;
  view.forecastTarget = null; view.forecast = null;
  if (state.result) { finishBattle(); return; }
  const active = activeUnit(state);
  if (!active) return;
  view.cursor = { x: active.x, y: active.y };
  view.hoverUnit = null;
  if (active.side === 'enemy') {
    view.mode = 'enemy';
    refreshOverlays(); setHint();
    clearTimeout(enemyTimer);
    enemyTimer = setTimeout(() => {
      if (view.state !== state || state.result) return;
      const report = executeEnemyTurn(state, active);
      if (report.attack) (report.attack.first.hit ? (report.attack.first.crit ? sfx.crit() : sfx.hit()) : sfx.miss());
      else sfx.move();
      if (state.units.some(u => !u.alive && u.side === 'hero')) sfx.fall();
      refreshOverlays(); setHint();
      enemyTimer = setTimeout(() => { advanceTurn(state); setupTurn(); }, params.has('fast') ? 30 : 780);
    }, params.has('fast') ? 30 : 620);
  } else {
    view.mode = 'move';
    active.movedTiles = 0;
    refreshOverlays(); setHint();
  }
}

function finishBattle() {
  stopDrum();
  const { state } = view;
  if (state.result.won) {
    sfx.victory();
    view.cleared[state.mapIndex] = true;
    try { localStorage.setItem('ashen-banner-cleared', JSON.stringify(view.cleared)); } catch { /* ignore */ }
  } else sfx.defeat();
  view.mode = 'over'; view.forecastTarget = null;
  refreshOverlays(); setHint();
}

function endHeroAction() {
  const { state } = view;
  view.forecastTarget = null; view.forecast = null;
  if (state.result) { finishBattle(); return; }
  advanceTurn(state);
  setupTurn();
}

function doAttack(target) {
  const active = activeUnit(view.state);
  const report = attackAction(view.state, active, target);
  if (report.first.hit) (report.first.crit ? sfx.crit() : sfx.hit()); else sfx.miss();
  if (report.first.killed) sfx.fall();
  endHeroAction();
}

function doSpecial(target = null) {
  const active = activeUnit(view.state);
  if (specialAction(view.state, active, target)) {
    sfx.special();
    endHeroAction();
  } else {
    view.hint = '★ ' + CLASSES[active.cls].special + ' needs a valid target.';
  }
}

function handleButton(id) {
  const { state } = view;
  const active = activeUnit(state);
  sfx.select();
  if (id.startsWith('map')) { startMap(Number(id.slice(3))); return; }
  if (id === 'help') { view.showHelp = !view.showHelp; return; }
  if (id === 'title') { view.screen = 'title'; stopDrum(); setHint(); return; }
  if (id === 'again') { startMap(state.result.won && state.mapIndex < 2 ? state.mapIndex + 1 : state.mapIndex); return; }
  if (!active || active.side !== 'hero') return;
  if (id === 'confirm-attack' && view.forecastTarget) doAttack(view.forecastTarget);
  else if (id === 'cancel') {
    view.forecastTarget = null; view.forecast = null;
    view.mode = active.movedTiles > 0 || view.mode !== 'move' ? 'action' : 'move';
    if (view.mode === 'action' && !rangeCache) view.mode = 'move';
    refreshOverlays(); setHint();
  } else if (id === 'stay') { view.mode = 'action'; refreshOverlays(); setHint(); }
  else if (id === 'attack-mode') { view.mode = 'attack-target'; refreshOverlays(); setHint(); }
  else if (id === 'heal-mode') { view.mode = 'heal-target'; refreshOverlays(); setHint(); }
  else if (id === 'wait') { pushLog(state, active.name + ' waits, watching the field.'); endHeroAction(); }
  else if (id === 'special') {
    if (['archer', 'mage', 'cavalier'].includes(active.cls)) {
      view.mode = 'special-target'; refreshOverlays(); setHint();
    } else doSpecial(null);
  }
}

function clickTile(x, y) {
  const { state } = view;
  if (view.screen !== 'battle' || state.phase !== 'play') return;
  const active = activeUnit(state);
  const clicked = unitAt(state, x, y);
  view.cursor = { x, y };
  if (!active || active.side !== 'hero') { view.hoverUnit = clicked; return; }

  if (view.forecastTarget) {
    if (clicked === view.forecastTarget) { doAttack(clicked); return; }
    if (clicked && clicked.side === 'enemy' && view.attackable.includes(clicked)) {
      view.forecastTarget = clicked; refreshOverlays(); setHint(); sfx.select(); return;
    }
    view.forecastTarget = null; view.forecast = null; view.mode = 'action';
    refreshOverlays(); setHint(); return;
  }
  if (view.mode === 'move') {
    if (clicked && clicked.side === 'enemy' && view.attackable.includes(clicked)) {
      view.forecastTarget = clicked; view.mode = 'action'; refreshOverlays(); setHint(); sfx.select(); return;
    }
    if (clicked === active) { view.mode = 'action'; refreshOverlays(); setHint(); sfx.select(); return; }
    const node = rangeCache && rangeCache.get(key(x, y));
    if (node && !clicked) {
      active.movedTiles = node.cost;
      active.x = x; active.y = y;
      sfx.move();
      view.mode = 'action'; refreshOverlays(); setHint(); return;
    }
    view.hoverUnit = clicked; return;
  }
  if (view.mode === 'action' || view.mode === 'attack-target') {
    if (clicked && clicked.side === 'enemy' && view.attackable.includes(clicked)) {
      view.forecastTarget = clicked; refreshOverlays(); setHint(); sfx.select(); return;
    }
    if (active.cls === 'cleric' && clicked && clicked.side === 'hero' && view.healable.includes(clicked)) {
      healAction(state, active, clicked); sfx.heal(); endHeroAction(); return;
    }
    view.hoverUnit = clicked; return;
  }
  if (view.mode === 'heal-target') {
    if (clicked && view.healable.includes(clicked)) {
      healAction(state, active, clicked); sfx.heal(); endHeroAction();
    } else view.hoverUnit = clicked;
    return;
  }
  if (view.mode === 'special-target') {
    const [lo, hi] = specialRange(active);
    if (clicked && clicked.side === 'enemy' && dist(active, clicked) >= lo && dist(active, clicked) <= hi) {
      doSpecial(clicked);
    } else view.hoverUnit = clicked;
  }
}

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (W / rect.width),
    y: (event.clientY - rect.top) * (H / rect.height),
  };
}

canvas.addEventListener('mousemove', (event) => {
  const p = canvasPos(event);
  view.hoverButton = (view.buttons.find(b => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) || {}).id || null;
  const tx = Math.floor((p.x - BOARD.x) / BOARD.tile);
  const ty = Math.floor((p.y - BOARD.y) / BOARD.tile);
  if (tx >= 0 && ty >= 0 && tx < 12 && ty < 9 && view.screen === 'battle') {
    view.cursor = { x: tx, y: ty };
    const u = unitAt(view.state, tx, ty);
    if (u && u !== activeUnit(view.state)) view.hoverUnit = u;
    else if (!view.forecastTarget) view.hoverUnit = null;
    if (view.mode === 'move' && rangeCache) view.path = pathTo(rangeCache, tx, ty);
  }
});

canvas.addEventListener('click', (event) => {
  const p = canvasPos(event);
  if (view.showHelp) { view.showHelp = false; return; }
  const button = view.buttons.find(b => b.enabled && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (button && (view.screen === 'title' || p.x > BOARD.x + BOARD.w)) { handleButton(button.id); return; }
  if (view.screen === 'title') return;
  if (view.state.phase === 'intro') { beginBattle(); return; }
  const tx = Math.floor((p.x - BOARD.x) / BOARD.tile);
  const ty = Math.floor((p.y - BOARD.y) / BOARD.tile);
  if (tx >= 0 && ty >= 0 && tx < 12 && ty < 9) clickTile(tx, ty);
});

window.addEventListener('keydown', (event) => {
  const k = event.key;
  if (view.screen === 'title' && ['1', '2', '3'].includes(k)) { startMap(Number(k) - 1); return; }
  if (k === 'h' || k === 'H') { view.showHelp = !view.showHelp; return; }
  if (k === 'm' || k === 'M') { setMuted(!isMuted()); view.hint = isMuted() ? 'Sound off.' : 'Sound on.'; if (!isMuted()) startDrum(); return; }
  if (view.showHelp && (k === 'Escape' || k === 'Enter')) { view.showHelp = false; return; }
  if (view.screen !== 'battle') return;
  if (view.state.phase === 'intro' && (k === 'Enter' || k === ' ')) { beginBattle(); return; }
  if (k === 'r' || k === 'R') { startMap(view.state.mapIndex); return; }
  if (k.startsWith('Arrow')) {
    event.preventDefault();
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k];
    view.cursor.x = Math.max(0, Math.min(11, view.cursor.x + d[0]));
    view.cursor.y = Math.max(0, Math.min(8, view.cursor.y + d[1]));
    view.hoverUnit = unitAt(view.state, view.cursor.x, view.cursor.y);
    if (view.mode === 'move' && rangeCache) view.path = pathTo(rangeCache, view.cursor.x, view.cursor.y);
    return;
  }
  if (k === 'Enter' || k === ' ') { event.preventDefault(); clickTile(view.cursor.x, view.cursor.y); }
  else if (k === 'Escape') handleButton('cancel');
  else if (k === 'e' || k === 'E') {
    const active = activeUnit(view.state);
    if (active && active.side === 'hero' && view.state.phase === 'play') handleButton('wait');
  } else if (k === 'Tab') {
    event.preventDefault();
    const active = activeUnit(view.state);
    if (active) { view.cursor = { x: active.x, y: active.y }; view.hoverUnit = null; }
  }
});

// --- Screenshot staging (?shot=cover|forecast|enemy|victory) ---------------
// Deterministic mid-battle scenes so the dossier shows move ranges, weapon
// ranges, the turn-order strip, a forecast and a finished map.
function stageShot(name) {
  startMap(0);
  const state = view.state;
  state.phase = 'play'; state.round = 4;
  const byName = Object.fromEntries(state.units.map(u => [u.name, u]));
  const place = (n, x, y, hp) => { const u = byName[n]; u.x = x; u.y = y; if (hp) u.hp = hp; return u; };
  place('Sera', 6, 4, 26); place('Tomas', 5, 3, 24); place('Wren', 6, 3, 20);
  place('Ivo', 5, 5, 17); place('Maud', 4, 4, 23); place('Juno', 7, 3, 22);
  place('Pell', 8, 3, 14); place('Dain', 8, 5, 18); place('Skit', 9, 2, 20);
  place('Hul', 8, 4, 29); place('Garr', 9, 4, 38); place('Vessa', 10, 6, 19); place('Rook', 10, 1, 20);
  state.log = [];
  pushLog(state, '— Round 4 · turn order set by speed —', 'round');
  pushLog(state, 'Juno charges Pell for 11 — 14/24 HP left.', 'hit');
  pushLog(state, 'Skit shoots Tomas — missed (68% to hit; Cinderwood cover).', 'miss');
  pushLog(state, 'Maud mends Sera for 8 HP.', 'heal');
  const setActive = (n) => {
    state.order = state.units.filter(u => u.alive)
      .sort((a, b) => b.spd - a.spd || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1));
    state.turnIdx = state.order.findIndex(u => u.name === n);
    state.order.forEach((u, i) => { u.acted = i < state.turnIdx; });
    view.cursor = { x: byName[n].x, y: byName[n].y };
  };
  if (name === 'cover') {
    setActive('Wren'); view.mode = 'move';
    byName.Wren.movedTiles = 0;
    refreshOverlays();
    view.path = [{ x: 6, y: 3 }, { x: 6, y: 4 }, { x: 5, y: 4 }];
    view.cursor = { x: 5, y: 4 };
    view.hoverUnit = null;
  } else if (name === 'forecast') {
    place('Ivo', 7, 4, 17); place('Sera', 6, 4, 21);
    setActive('Ivo'); view.mode = 'action';
    byName.Ivo.movedTiles = 2;
    refreshOverlays();
    view.forecastTarget = byName.Hul;
    refreshOverlays();
    pushLog(state, 'Ivo eyes Hul — Ember Nova would splash Garr too.', 'special');
  } else if (name === 'enemy') {
    place('Garr', 8, 4, 31); place('Hul', 9, 5, 22); place('Sera', 7, 4, 14);
    setActive('Garr'); view.mode = 'enemy';
    byName.Sera.flash = 0.8;
    addFloater(state, 7, 4, 'CRIT -12', '#ffd33d');
    state.floaters[state.floaters.length - 1].t = -0.9;
    pushLog(state, 'Garr hits Sera for 12 (critical!) — 14/34 HP left.', 'hurt');
    pushLog(state, 'Sera counters Garr for 4.', 'hit');
    refreshOverlays();
  } else if (name === 'victory') {
    place('Sera', 8, 4, 19); place('Juno', 8, 3, 22); place('Wren', 7, 2, 20);
    byName.Garr.alive = false; byName.Garr.hp = 0;
    byName.Hul.alive = false; byName.Pell.alive = false;
    state.round = 7;
    state.stats = { dealt: 96, taken: 41, kills: 3, heals: 20 };
    state.result = { won: true, reason: 'Garr the Warlord is defeated. The banner stands over the Ember Ford.', round: 7 };
    state.phase = 'over'; view.mode = 'over'; view.cursor = null;
    pushLog(state, 'VICTORY — Garr the Warlord is defeated.', 'win');
    refreshOverlays();
  }
  setHint();
  if (name === 'enemy') view.hint = '⚔ Enemy turn: Garr the Warlord strikes Sera — CRIT -12! She counters for 4.';
  if (name === 'cover') view.hint = '▶ Wren (Archer, MOVE 5): blue = move range, red tiles = Pell and Hul inside bow range 2–3.';
}

if (params.get('shot')) stageShot(params.get('shot'));
else if (params.get('map')) { startMap(Math.min(2, Number(params.get('map')) || 0)); if (params.has('play')) beginBattle(); }
else setHint();

// Animation loop: decay flashes/lunges, float combat text, repaint.
let last = performance.now();
function frame(now) {
  const dt = Math.min(50, now - last); last = now;
  for (const u of view.state.units) {
    u.flash = Math.max(0, u.flash - dt / 450);
    u.lungeX *= 0.86; u.lungeY *= 0.86;
  }
  for (const f of view.state.floaters) f.t += dt / 1500;
  view.state.floaters = view.state.floaters.filter(f => f.t < 1);
  view.buttons = computeButtons(view);
  drawGame(ctx, view, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Handle for the headless playtest bot.
window.__game = { view, startMap, beginBattle, clickTile, handleButton, activeUnit: () => activeUnit(view.state) };
