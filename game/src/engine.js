// ASHEN BANNER — engine: battle state, movement ranges, combat forecast,
// damage resolution, specials and the enemy AI. No drawing happens here;
// render.js paints whatever this state says, main.js feeds it input.

import { COLS, ROWS, TERRAIN, CLASSES, HEROES, MAPS, MAX_ROUNDS, HEAL_AMOUNT } from './data.js';

export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

// Small seeded RNG so ?seed= replays the same battle and screenshots are stable.
export function makeRng(seedText) {
  let h = 2166136261;
  for (const ch of String(seedText || 'ashen-banner')) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  let s = h >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

let nextId = 1;
function makeUnit(side, cls, name, x, y, leader = false) {
  const c = CLASSES[cls];
  return {
    id: nextId++, side, cls, name, x, y, leader,
    hp: c.hp, maxHp: c.hp, move: c.move, atk: c.atk, def: c.def, spd: c.spd,
    range: c.range, weapon: c.weapon, acted: false, cd: 0, buffDef: 0,
    movedTiles: 0, alive: true, flash: 0, lungeX: 0, lungeY: 0,
  };
}

// A fresh battle on map `mapIndex`. Turn order: every living unit once per
// round, fastest first (ties: heroes before enemies, then roster order).
export function newBattle(mapIndex, seed) {
  nextId = 1;
  const map = MAPS[mapIndex];
  const units = [];
  for (const [hi, x, y] of map.heroes) {
    const h = HEROES[hi];
    units.push(makeUnit('hero', h.cls, h.name, x, y, !!h.leader));
  }
  for (const [cls, x, y, name] of map.enemies) units.push(makeUnit('enemy', cls, name, x, y, cls === 'warlord'));
  const state = {
    mapIndex, map, units, round: 1, order: [], turnIdx: 0,
    phase: 'intro', log: [], floaters: [], rng: makeRng(seed),
    stats: { dealt: 0, taken: 0, kills: 0, heals: 0 }, result: null,
  };
  startRound(state, true);
  pushLog(state, map.title + ' — ' + map.objective);
  return state;
}

export function pushLog(state, text, tone = '') {
  state.log.push({ text, tone });
  if (state.log.length > 60) state.log.shift();
}

export function terrainAt(state, x, y) { return TERRAIN[state.map.rows[y][x]]; }
export function unitAt(state, x, y) { return state.units.find(u => u.alive && u.x === x && u.y === y) || null; }
export function activeUnit(state) { return state.order[state.turnIdx] || null; }
export function heroesAlive(state) { return state.units.filter(u => u.alive && u.side === 'hero'); }
export function enemiesAlive(state) { return state.units.filter(u => u.alive && u.side === 'enemy'); }

export function startRound(state, first = false) {
  if (!first) {
    if (state.round >= MAX_ROUNDS && !state.result) {
      endBattle(state, false, 'Round ' + MAX_ROUNDS + ' ends with the banner still raised against you.');
      return;
    }
    state.round++;
    for (const u of state.units) {
      if (!u.alive) continue;
      u.buffDef = 0;
      if (u.cd > 0) u.cd--;
      const heal = terrainAt(state, u.x, u.y).heal;
      if (heal && u.hp < u.maxHp) {
        u.hp = Math.min(u.maxHp, u.hp + heal);
        addFloater(state, u.x, u.y, '+' + heal, '#7ee787');
        pushLog(state, u.name + ' recovers ' + heal + ' HP on the ' + terrainAt(state, u.x, u.y).name + '.', 'heal');
      }
    }
  }
  for (const u of state.units) { u.acted = false; u.movedTiles = 0; }
  state.order = state.units.filter(u => u.alive)
    .sort((a, b) => b.spd - a.spd || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1));
  state.turnIdx = 0;
  pushLog(state, '— Round ' + state.round + ' · turn order set by speed —', 'round');
}

// Dijkstra over terrain costs; occupied tiles block, allies may be passed
// through but not stopped on. Returns Map key -> {cost, prev}.
export function moveRange(state, unit) {
  const best = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, prev: null }]]);
  const queue = [best.get(key(unit.x, unit.y))];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const t = terrainAt(state, x, y);
      if (t.cost >= 99) continue;
      const occ = unitAt(state, x, y);
      if (occ && occ.side !== unit.side) continue;
      const cost = cur.cost + t.cost;
      if (cost > unit.move) continue;
      const k = key(x, y);
      if (!best.has(k) || cost < best.get(k).cost) {
        const node = { x, y, cost, prev: cur };
        best.set(k, node); queue.push(node);
      }
    }
  }
  for (const [k, node] of best) {
    const occ = unitAt(state, node.x, node.y);
    if (occ && occ !== unit) best.delete(k);
  }
  return best;
}

export function pathTo(range, x, y) {
  const node = range.get(key(x, y));
  if (!node) return null;
  const path = [];
  for (let n = node; n; n = n.prev) path.unshift({ x: n.x, y: n.y });
  return path;
}

// Tiles a unit could strike from a given square (its weapon range ring).
export function attackTilesFrom(unit, x, y, rangeOverride = null) {
  const [lo, hi] = rangeOverride || unit.range;
  const out = [];
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    const d = Math.abs(tx - x) + Math.abs(ty - y);
    if (d >= lo && d <= hi) out.push({ x: tx, y: ty });
  }
  return out;
}

// Enemies `unit` can hit right now (optionally from a hypothetical square).
export function targetsFrom(state, unit, x = unit.x, y = unit.y, rangeOverride = null) {
  return attackTilesFrom(unit, x, y, rangeOverride)
    .map(t => unitAt(state, t.x, t.y))
    .filter(u => u && u.side !== unit.side);
}

function effectiveDef(state, unit, ignoreTerrain = false) {
  return unit.def + unit.buffDef + (ignoreTerrain ? 0 : terrainAt(state, unit.x, unit.y).def);
}

// The damage preview the panel shows before you commit: damage, hit chance,
// crit chance, and whether the defender strikes back (and for how much).
export function forecast(state, attacker, defender, opts = {}) {
  const range = opts.range || attacker.range;
  const d = dist(attacker, defender);
  let bonus = 0; const notes = [];
  if (attacker.cls === 'cavalier' && attacker.movedTiles >= 3) { bonus += 3; notes.push('Charge +3'); }
  if (attacker.cls === 'spearman' && defender.cls === 'cavalier') { bonus += 4; notes.push('Brace vs cavalry +4'); }
  if (opts.piercing) notes.push('Ignores terrain DEF');
  const dmg = Math.max(1, attacker.atk + bonus - effectiveDef(state, defender, opts.piercing));
  let hit = 88 - terrainAt(state, defender.x, defender.y).avoid;
  if (terrainAt(state, attacker.x, attacker.y).high && d > 1) { hit += 10; notes.push('High ground +10 HIT'); }
  if (defender.cls === 'archer' || defender.cls === 'bowman') hit += 5;
  hit = Math.max(35, Math.min(100, hit));
  const crit = 5 + Math.max(0, attacker.spd - defender.spd) * 2;
  const canCounter = !opts.noCounter && defender.alive &&
    d >= defender.range[0] && d <= defender.range[1] && defender.cls !== 'cleric';
  const counterDmg = canCounter ? Math.max(1, defender.atk - effectiveDef(state, attacker)) : 0;
  return { dmg, hit, crit, notes, canCounter, counterDmg, lethal: dmg >= defender.hp, range };
}

export function addFloater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color, t: 0 });
}

// Resolve one strike. Returns a small report for the log / sound / animation.
export function strike(state, attacker, defender, opts = {}) {
  const f = forecast(state, attacker, defender, opts);
  attacker.lungeX = Math.sign(defender.x - attacker.x) * 0.35;
  attacker.lungeY = Math.sign(defender.y - attacker.y) * 0.35;
  const roll = state.rng() * 100;
  if (roll > f.hit) {
    addFloater(state, defender.x, defender.y, 'MISS', '#c9d1d9');
    pushLog(state, attacker.name + ' attacks ' + defender.name + ' — missed (' + f.hit + '% to hit; ' +
      terrainAt(state, defender.x, defender.y).name + ' cover).', 'miss');
    return { hit: false, dmg: 0, killed: false, forecast: f };
  }
  const crit = state.rng() * 100 < f.crit;
  const dmg = crit ? Math.round(f.dmg * 1.6) : f.dmg;
  defender.hp -= dmg; defender.flash = 1;
  addFloater(state, defender.x, defender.y, (crit ? 'CRIT ' : '') + '-' + dmg, crit ? '#ffd33d' : '#ff7b72');
  if (attacker.side === 'hero') state.stats.dealt += dmg; else state.stats.taken += dmg;
  pushLog(state, attacker.name + ' hits ' + defender.name + ' for ' + dmg + (crit ? ' (critical!)' : '') +
    ' — ' + Math.max(0, defender.hp) + '/' + defender.maxHp + ' HP left.', attacker.side === 'hero' ? 'hit' : 'hurt');
  let killed = false;
  if (defender.hp <= 0) { killUnit(state, defender, attacker); killed = true; }
  return { hit: true, dmg, crit, killed, forecast: f };
}

function killUnit(state, unit, killer) {
  unit.alive = false; unit.hp = 0;
  addFloater(state, unit.x, unit.y, 'FALLEN', '#f0f6fc');
  pushLog(state, unit.name + ' the ' + CLASSES[unit.cls].label + ' falls' + (killer ? ' to ' + killer.name : '') + '.', 'kill');
  if (killer && killer.side === 'hero') state.stats.kills++;
  checkEnd(state);
}

export function checkEnd(state) {
  if (state.result) return;
  const boss = state.units.find(u => u.cls === 'warlord');
  const leader = state.units.find(u => u.side === 'hero' && u.leader);
  if (boss && !boss.alive) endBattle(state, true, boss.name + ' the Warlord is defeated. The banner stands.');
  else if (enemiesAlive(state).length === 0) endBattle(state, true, 'The enemy force is routed. The banner stands.');
  else if (leader && !leader.alive) endBattle(state, false, 'Sera has fallen and the banner with her.');
  else if (heroesAlive(state).length === 0) endBattle(state, false, 'The banner is broken.');
}

function endBattle(state, won, reason) {
  state.result = { won, reason, round: state.round };
  state.phase = 'over';
  pushLog(state, (won ? 'VICTORY — ' : 'DEFEAT — ') + reason, won ? 'win' : 'lose');
}

// A full attack action: strike, then the defender's counter if it can reach.
export function attackAction(state, attacker, defender, opts = {}) {
  const first = strike(state, attacker, defender, opts);
  let counter = null;
  if (!state.result && defender.alive && first.forecast.canCounter) {
    counter = strike(state, defender, attacker, { noCounter: true });
  }
  return { first, counter };
}

export function healAction(state, cleric, ally) {
  const amount = Math.min(HEAL_AMOUNT, ally.maxHp - ally.hp);
  ally.hp += amount;
  state.stats.heals += amount;
  addFloater(state, ally.x, ally.y, '+' + amount, '#7ee787');
  pushLog(state, cleric.name + ' mends ' + ally.name + ' for ' + amount + ' HP.', 'heal');
  return amount;
}

// Class specials. `target` is a unit for aimed specials, null for self/area ones.
// Returns true when the special actually fired (cooldown then starts).
export function specialAction(state, unit, target = null) {
  if (unit.cd > 0) return false;
  const cd = CLASSES[unit.cls].specialCd;
  if (unit.cls === 'knight') {
    for (const u of state.units) {
      if (u.alive && u.side === unit.side && dist(u, unit) <= 1) {
        u.buffDef = Math.max(u.buffDef, 3);
        addFloater(state, u.x, u.y, 'DEF+3', '#79c0ff');
      }
    }
    pushLog(state, unit.name + ' raises Bulwark: +3 DEF to the line around her.', 'special');
  } else if (unit.cls === 'spearman') {
    const foes = state.units.filter(u => u.alive && u.side !== unit.side && dist(u, unit) === 1);
    if (!foes.length) return false;
    pushLog(state, unit.name + ' sweeps his spear in a wide arc!', 'special');
    for (const foe of foes) if (foe.alive && !state.result) {
      foe.hp -= Math.max(1, Math.round((unit.atk - effectiveDef(state, foe)) * 0.7));
      foe.flash = 1;
      addFloater(state, foe.x, foe.y, 'SWEEP', '#ffa657');
      if (foe.hp <= 0) killUnit(state, foe, unit);
    }
  } else if (unit.cls === 'archer') {
    if (!target) return false;
    pushLog(state, unit.name + ' looses a Piercing Shot at ' + target.name + '.', 'special');
    attackAction(state, unit, target, { piercing: true, range: [2, 4] });
  } else if (unit.cls === 'mage') {
    if (!target) return false;
    pushLog(state, unit.name + ' calls down an Ember Nova on ' + target.name + '!', 'special');
    const splash = state.units.filter(u => u.alive && u.side !== unit.side && u !== target && dist(u, target) === 1);
    strike(state, unit, target, { noCounter: true });
    for (const foe of splash) if (foe.alive && !state.result) {
      const dmg = Math.max(1, Math.round(unit.atk * 0.55) - effectiveDef(state, foe));
      foe.hp -= dmg; foe.flash = 1;
      addFloater(state, foe.x, foe.y, '-' + dmg, '#ffa657');
      pushLog(state, 'Nova splash burns ' + foe.name + ' for ' + dmg + '.', 'special');
      if (foe.hp <= 0) killUnit(state, foe, unit);
    }
  } else if (unit.cls === 'cleric') {
    let total = 0;
    for (const u of heroesAlive(state)) {
      const amount = Math.min(6, u.maxHp - u.hp);
      u.hp += amount; total += amount;
      if (amount) addFloater(state, u.x, u.y, '+' + amount, '#7ee787');
    }
    state.stats.heals += total;
    pushLog(state, unit.name + ' calls Radiance: the whole banner recovers.', 'special');
  } else if (unit.cls === 'cavalier') {
    if (!target) return false;
    pushLog(state, unit.name + ' tramples ' + target.name + '!', 'special');
    const res = strike(state, unit, target, { noCounter: true });
    if (target.alive) {
      const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
      const nx = target.x + dx, ny = target.y + dy;
      if (inBounds(nx, ny) && terrainAt(state, nx, ny).cost < 99 && !unitAt(state, nx, ny)) {
        target.x = nx; target.y = ny;
        pushLog(state, target.name + ' is shoved back a tile.', 'special');
      }
    }
    return finishSpecial(state, unit, cd, res);
  } else return false;
  unit.cd = cd;
  return true;
}
function finishSpecial(state, unit, cd) { unit.cd = cd; return true; }

// Advance to the next living unit in the turn order, or roll the round.
export function advanceTurn(state) {
  if (state.result) return;
  const cur = activeUnit(state);
  if (cur) cur.acted = true;
  state.turnIdx++;
  while (state.turnIdx < state.order.length && !state.order[state.turnIdx].alive) state.turnIdx++;
  if (state.turnIdx >= state.order.length) {
    startRound(state);
  }
}

// --- Enemy AI -------------------------------------------------------------
// Score every reachable square + target: prefer lethal blows, then expected
// damage, focus wounded heroes, value good terrain, fear counters. Archers
// keep their distance; the Warlord holds his fort until a hero comes close.
export function planEnemyTurn(state, unit) {
  const range = moveRange(state, unit);
  let best = null;
  for (const node of range.values()) {
    const terrainBonus = terrainAt(state, node.x, node.y).def * 1.5 + terrainAt(state, node.x, node.y).avoid * 0.05;
    const foes = targetsFrom(state, unit, node.x, node.y);
    if (!foes.length) {
      // No shot from here: drift toward the nearest hero (boss stays put early).
      const nearest = Math.min(...heroesAlive(state).map(h => Math.abs(h.x - node.x) + Math.abs(h.y - node.y)));
      let score = -nearest * (unit.cls === 'warlord' ? 4 : 2) + terrainBonus;
      if (unit.cls === 'warlord' && state.round <= 2) score -= Math.abs(node.x - unit.x) + Math.abs(node.y - unit.y) ? 50 : 0;
      if (!best || score > best.score) best = { x: node.x, y: node.y, target: null, score };
      continue;
    }
    for (const foe of foes) {
      const ghost = { ...unit, x: node.x, y: node.y, movedTiles: node.cost };
      const f = forecast(state, ghost, foe);
      let score = f.dmg * (f.hit / 100) * 3 + terrainBonus;
      if (f.lethal) score += 40;
      if (foe.leader) score += 2;
      score += (1 - foe.hp / foe.maxHp) * 8;
      if (f.canCounter) score -= f.counterDmg * 1.2;
      if ((unit.cls === 'bowman' || unit.cls === 'hexer') && dist(ghost, foe) === 1) score -= 10;
      if (!best || score > best.score) best = { x: node.x, y: node.y, target: foe, score };
    }
  }
  return best || { x: unit.x, y: unit.y, target: null, score: 0 };
}

export function executeEnemyTurn(state, unit) {
  const plan = planEnemyTurn(state, unit);
  const range = moveRange(state, unit);
  const path = pathTo(range, plan.x, plan.y) || [{ x: unit.x, y: unit.y }];
  unit.movedTiles = range.get(key(plan.x, plan.y))?.cost || 0;
  unit.x = plan.x; unit.y = plan.y;
  let report = { path, target: plan.target, attack: null };
  if (plan.target && plan.target.alive && !state.result) {
    report.attack = attackAction(state, unit, plan.target);
  } else {
    pushLog(state, unit.name + ' the ' + CLASSES[unit.cls].label + ' advances.', 'enemy');
  }
  return report;
}
