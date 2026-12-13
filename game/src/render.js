// ASHEN BANNER — render: paints the whole 1280x800 frame on one canvas.
// Board on the left, inspector/forecast panel on the right, the speed-ordered
// turn strip across the top. All art is drawn here — no image files.

import { COLS, ROWS, TERRAIN, CLASSES, MAPS, MAX_ROUNDS } from './data.js';
import { activeUnit, terrainAt, unitAt, heroesAlive, enemiesAlive } from './engine.js';

export const W = 1280, H = 800;
export const BOARD = { x: 16, y: 78, tile: 68 };
BOARD.w = COLS * BOARD.tile; BOARD.h = ROWS * BOARD.tile;
export const PANEL = { x: BOARD.x + BOARD.w + 14, y: 78, w: W - (BOARD.x + BOARD.w + 14) - 16, h: BOARD.h };

const INK = '#f0e6d2', DIM = '#b8a888', GOLD = '#e8b34b', RED = '#e5534b', BLUE = '#58a6ff', GREEN = '#7ee787';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(ctx, s, x, y, size = 14, color = INK, align = 'left', weight = '600') {
  ctx.font = weight + ' ' + size + 'px Georgia, "Times New Roman", serif';
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function wrap(ctx, s, x, y, maxW, size = 13, color = DIM, lh = 17) {
  ctx.font = '600 ' + size + 'px Georgia, serif';
  const words = s.split(' '); let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(line + ' ' + word).width > maxW && line) {
      text(ctx, line, x, yy, size, color); yy += lh; line = word;
    } else line = line ? line + ' ' + word : word;
  }
  if (line) text(ctx, line, x, yy, size, color);
  return yy + lh;
}

// Buttons live in the panel; main.js hit-tests the same rectangles.
export function computeButtons(view) {
  const { state, mode, forecastTarget } = view;
  const buttons = [];
  const x = PANEL.x + 14, w = PANEL.w - 28;
  let y = PANEL.y + 300;
  const add = (id, label, enabled = true, tone = '') => {
    buttons.push({ id, label, x, y, w, h: 36, enabled, tone }); y += 42;
  };
  if (view.screen === 'title') {
    MAPS.forEach((m, i) => buttons.push({ id: 'map' + i, label: m.title, x: 340, y: 300 + i * 74, w: 600, h: 60, enabled: true, tone: 'map' }));
    return buttons;
  }
  if (state.phase === 'over') {
    add('again', state.result.won && state.mapIndex < 2 ? '▶  Next map: ' + MAPS[state.mapIndex + 1].title : '↻  Play again', true, 'gold');
    add('title', '☰  Map select');
    return buttons;
  }
  const active = activeUnit(state);
  const mine = active && active.side === 'hero' && state.phase === 'play';
  if (forecastTarget && mine) {
    add('confirm-attack', '⚔  ATTACK ' + forecastTarget.name, true, 'red');
    add('cancel', '✕  Back');
  } else if (mine && mode === 'action') {
    const foes = view.attackable.length;
    add('attack-mode', '⚔  Attack' + (foes ? '  (' + foes + ' in range)' : '  (none in range)'), foes > 0, 'red');
    if (active.cls === 'cleric') add('heal-mode', '✚  Mend ally  (+12 HP)', view.healable.length > 0, 'green');
    const c = CLASSES[active.cls];
    add('special', '★  ' + c.special + (active.cd > 0 ? '  (ready in ' + active.cd + ')' : ''), active.cd === 0, 'gold');
    add('wait', '⏭  Wait — end ' + active.name + "'s turn");
  } else if (mine && mode === 'move') {
    add('stay', '◎  Stay here — choose action', true, 'gold');
    add('wait', '⏭  Wait — end ' + active.name + "'s turn");
  } else if (mine && (mode === 'special-target' || mode === 'heal-target' || mode === 'attack-target')) {
    add('cancel', '✕  Cancel — choose another action');
  }
  add('help', '?  How to play  (H)');
  return buttons;
}

export function drawGame(ctx, view, now) {
  const { state } = view;
  // Backdrop: dusk gradient + drifting embers.
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#1c1410'); g.addColorStop(0.55, '#2a1c12'); g.addColorStop(1, '#17100b');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 46; i++) {
    const ex = (i * 173 + now * 0.012 * (1 + (i % 5))) % W;
    const ey = H - ((i * 97 + now * 0.03 * (1 + (i % 3))) % H);
    ctx.fillStyle = 'rgba(255,150,60,' + (0.12 + 0.2 * Math.abs(Math.sin(now / 700 + i))) + ')';
    ctx.beginPath(); ctx.arc(ex, ey, 1.6, 0, 7); ctx.fill();
  }
  drawTopBar(ctx, view, now);
  drawBoard(ctx, view, now);
  drawPanel(ctx, view, now);
  drawHintBar(ctx, view);
  if (view.screen === 'title') drawTitle(ctx, view, now);
  if (state.phase === 'intro' && view.screen === 'battle') drawIntro(ctx, view);
  if (state.phase === 'over' && view.screen === 'battle') drawResult(ctx, view, now);
  if (view.showHelp) drawHelp(ctx);
}

function drawTopBar(ctx, view, now) {
  const { state } = view;
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, 64);
  ctx.fillStyle = GOLD; ctx.fillRect(0, 64, W, 2);
  text(ctx, '⚑ ASHEN BANNER', 18, 24, 21, GOLD, 'left', '800');
  text(ctx, state.map.title, 18, 48, 13, DIM);
  text(ctx, 'ROUND ' + state.round + ' / ' + MAX_ROUNDS, 330, 24, 17, INK, 'left', '800');
  const active = activeUnit(state);
  text(ctx, state.phase === 'over' ? (state.result.won ? 'VICTORY' : 'DEFEAT')
    : active ? (active.side === 'hero' ? '▶ ' + active.name + "'s turn" : '⚔ Enemy: ' + active.name)
    : '', 330, 48, 13, active && active.side === 'enemy' ? '#ff9d94' : GREEN);
  // Turn-order strip: fastest first, acted units dimmed, active ringed.
  text(ctx, 'TURN ORDER →', 520, 16, 11, DIM, 'left', '800');
  const chipW = 54;
  state.order.forEach((u, i) => {
    const x = 520 + i * (chipW + 4), y = 26;
    if (x + chipW > W - 8) return;
    const isActive = u === active && state.phase !== 'over';
    ctx.fillStyle = !u.alive ? 'rgba(60,50,40,0.5)' : u.side === 'hero' ? 'rgba(31,84,140,0.85)' : 'rgba(140,36,31,0.85)';
    rr(ctx, x, y, chipW, 32, 6); ctx.fill();
    if (isActive) { ctx.strokeStyle = GOLD; ctx.lineWidth = 2.5; rr(ctx, x, y, chipW, 32, 6); ctx.stroke(); }
    ctx.globalAlpha = u.acted || !u.alive ? 0.38 : 1;
    text(ctx, CLASSES[u.cls].glyph, x + 11, y + 16, 16, '#fff', 'center', '800');
    text(ctx, u.name.slice(0, 5), x + 34, y + 11, 10.5, '#fff', 'center', '700');
    text(ctx, u.alive ? u.hp + '♥' : '✕', x + 34, y + 24, 10, '#ffd9d4', 'center');
    ctx.globalAlpha = 1;
  });
}

const TILE_COLORS = {
  '.': ['#8a7a4a', '#7d6e42'], 'F': ['#3d5c33', '#35522c'], 'H': ['#9a8256', '#8d774d'],
  '~': ['#2e5f7a', '#2a5670'], '=': ['#a07a4e', '#93703f'], '*': ['#8d8578', '#7f7769'],
  'V': ['#a08a58', '#937d4e'], '#': ['#5c564e', '#524c44'], 'S': ['#cbb98d', '#bfae81'],
};

function drawBoard(ctx, view, now) {
  const { state } = view;
  const { x: bx, y: by, tile } = BOARD;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 24;
  ctx.fillStyle = '#241a10'; ctx.fillRect(bx - 6, by - 6, BOARD.w + 12, BOARD.h + 12);
  ctx.restore();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const ch = state.map.rows[y][x];
    const px = bx + x * tile, py = by + y * tile;
    ctx.fillStyle = TILE_COLORS[ch][(x + y) % 2];
    ctx.fillRect(px, py, tile, tile);
    drawTerrainDetail(ctx, ch, px, py, tile, x, y, now);
    ctx.strokeStyle = 'rgba(30,20,10,0.35)'; ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, tile - 1, tile - 1);
  }
  // Movement / attack / heal overlays — translucent so the board stays readable.
  const overlay = (tiles, fill, stroke) => {
    for (const t of tiles) {
      const px = bx + t.x * tile, py = by + t.y * tile;
      ctx.fillStyle = fill; ctx.fillRect(px + 2, py + 2, tile - 4, tile - 4);
      ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.strokeRect(px + 2, py + 2, tile - 4, tile - 4);
    }
  };
  if (view.moveTiles.length) overlay(view.moveTiles, 'rgba(88,166,255,0.34)', 'rgba(140,200,255,0.9)');
  if (view.attackTiles.length) overlay(view.attackTiles, 'rgba(229,83,75,0.30)', 'rgba(255,130,120,0.95)');
  if (view.healTiles.length) overlay(view.healTiles, 'rgba(126,231,135,0.30)', 'rgba(160,255,170,0.95)');
  // Hovered move path as dotted trail.
  if (view.path && view.path.length > 1) {
    ctx.fillStyle = '#fff';
    for (const p of view.path.slice(1)) {
      ctx.beginPath(); ctx.arc(bx + p.x * tile + tile / 2, by + p.y * tile + tile / 2, 5, 0, 7); ctx.fill();
    }
  }
  // Forecast arrow from attacker to target.
  const active = activeUnit(state);
  if (view.forecastTarget && active) {
    const ax = bx + active.x * tile + tile / 2, ay = by + active.y * tile + tile / 2;
    const tx = bx + view.forecastTarget.x * tile + tile / 2, ty = by + view.forecastTarget.y * tile + tile / 2;
    ctx.strokeStyle = GOLD; ctx.lineWidth = 4; ctx.setLineDash([9, 6]);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(tx, ty, 8, 0, 7); ctx.fill();
  }
  // Cursor.
  if (view.cursor && view.screen === 'battle' && view.state.phase === 'play') {
    const px = bx + view.cursor.x * tile, py = by + view.cursor.y * tile;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
    const c = 13;
    for (const [cx, cy, dx, dy] of [[px, py, 1, 1], [px + tile, py, -1, 1], [px, py + tile, 1, -1], [px + tile, py + tile, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(cx + dx * c, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * c); ctx.stroke();
    }
  }
  for (const u of state.units) if (u.alive) drawUnit(ctx, u, view, now);
  // Floating combat text.
  for (const f of state.floaters) {
    const px = bx + f.x * tile + tile / 2, py = by + f.y * tile + 8 - f.t * 34;
    ctx.globalAlpha = Math.max(0, 1 - f.t);
    ctx.font = '800 19px Georgia, serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.strokeText(f.text, px, py); ctx.fillStyle = f.color; ctx.fillText(f.text, px, py);
    ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.strokeRect(bx - 6, by - 6, BOARD.w + 12, BOARD.h + 12);
}

function drawTerrainDetail(ctx, ch, px, py, t, gx, gy, now) {
  const seed = (gx * 31 + gy * 17) % 7;
  if (ch === 'F') {
    for (const [ox, oy, s] of [[18, 42, 15], [40, 30, 19], [52, 48, 13]]) {
      ctx.fillStyle = '#5a4028'; ctx.fillRect(px + ox - 2, py + oy, 4, 10);
      ctx.fillStyle = '#2c4a26';
      ctx.beginPath(); ctx.moveTo(px + ox, py + oy - s - 8); ctx.lineTo(px + ox - s * 0.62, py + oy + 2);
      ctx.lineTo(px + ox + s * 0.62, py + oy + 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,140,50,0.5)';
      ctx.beginPath(); ctx.arc(px + ox + 4, py + oy - s * 0.4, 2, 0, 7); ctx.fill();
    }
  } else if (ch === 'H') {
    ctx.fillStyle = 'rgba(90,70,40,0.55)';
    ctx.beginPath(); ctx.moveTo(px + 8, py + t - 12); ctx.lineTo(px + t / 2, py + 14); ctx.lineTo(px + t - 8, py + t - 12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,210,0.8)';
    ctx.beginPath(); ctx.moveTo(px + t / 2 - 8, py + 26); ctx.lineTo(px + t / 2, py + 14); ctx.lineTo(px + t / 2 + 8, py + 26); ctx.closePath(); ctx.fill();
  } else if (ch === '~') {
    ctx.strokeStyle = 'rgba(190,230,255,0.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 16 + i * 18, off = Math.sin(now / 500 + gx + i * 2) * 4;
      ctx.beginPath();
      for (let wx = 6; wx < t - 6; wx += 6) ctx.lineTo(px + wx, wy + Math.sin((wx + off) / 7) * 2.5);
      ctx.stroke();
    }
  } else if (ch === '=') {
    ctx.fillStyle = 'rgba(70,48,26,0.8)';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 4, py + 8 + i * 15, t - 8, 4);
    ctx.fillStyle = '#6b4c2a'; ctx.fillRect(px, py + 2, t, 5); ctx.fillRect(px, py + t - 7, t, 5);
  } else if (ch === '*') {
    ctx.fillStyle = '#6e675c'; ctx.fillRect(px + 8, py + 22, t - 16, t - 30);
    ctx.fillStyle = '#7d7668';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 8 + i * 13, py + 14, 9, 10);
    ctx.strokeStyle = '#4a4238'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(px + t / 2, py + 44); ctx.lineTo(px + t / 2, py + 8); ctx.stroke();
    ctx.fillStyle = RED;
    ctx.beginPath(); ctx.moveTo(px + t / 2, py + 8); ctx.lineTo(px + t / 2 + 18, py + 13); ctx.lineTo(px + t / 2, py + 19); ctx.closePath(); ctx.fill();
  } else if (ch === 'V') {
    ctx.fillStyle = '#d8c49a'; ctx.fillRect(px + 16, py + 32, 36, 24);
    ctx.fillStyle = '#8a4a32';
    ctx.beginPath(); ctx.moveTo(px + 12, py + 34); ctx.lineTo(px + 34, py + 16); ctx.lineTo(px + 56, py + 34); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd98a'; ctx.fillRect(px + 29, py + 40, 9, 10);
  } else if (ch === '#') {
    ctx.fillStyle = '#45403a';
    ctx.beginPath(); ctx.moveTo(px + 10, py + t - 10); ctx.lineTo(px + 24, py + 16); ctx.lineTo(px + 44, py + 24);
    ctx.lineTo(px + t - 8, py + t - 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.moveTo(px + 24, py + 16); ctx.lineTo(px + 34, py + 30); ctx.lineTo(px + 20, py + 34); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = ch === 'S' ? 'rgba(255,255,255,0.35)' : 'rgba(60,48,24,0.35)';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 8 + ((seed * 13 + i * 17) % 48), py + 10 + ((seed * 7 + i * 19) % 44), 5, 2);
    if (ch === '.') { // grass tufts on the plain
      ctx.strokeStyle = 'rgba(74,92,44,0.75)'; ctx.lineWidth = 1.6;
      for (let i = 0; i < 5; i++) {
        const gx2 = px + 9 + ((seed * 11 + i * 23) % 50), gy2 = py + 14 + ((seed * 5 + i * 29) % 44);
        ctx.beginPath(); ctx.moveTo(gx2, gy2); ctx.lineTo(gx2 - 3, gy2 - 7);
        ctx.moveTo(gx2 + 3, gy2); ctx.lineTo(gx2 + 5, gy2 - 8); ctx.stroke();
      }
    }
  }
}

// Distinct silhouettes per class so the board reads at a glance when shrunk.
function drawUnit(ctx, u, view, now) {
  const { x: bx, y: by, tile } = BOARD;
  const cx = bx + u.x * tile + tile / 2 + (u.lungeX || 0) * tile;
  const cy = by + u.y * tile + tile / 2 + (u.lungeY || 0) * tile;
  const hero = u.side === 'hero';
  const active = activeUnit(view.state) === u && view.state.phase === 'play';
  const bob = active ? Math.sin(now / 220) * 2.5 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 24, 20, 6, 0, 0, 7); ctx.fill();
  if (active) {
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(cx, cy + 24, 24 + Math.sin(now / 220) * 2, 8, 0, 0, 7); ctx.stroke();
  }
  ctx.globalAlpha = u.acted && !active ? 0.62 : 1;
  const body = hero ? '#2f6fb4' : '#a8322c';
  const trim = hero ? '#bcd9ff' : '#ffc4b8';
  const skin = '#e8b98d';
  const y0 = cy + bob;
  ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(20,12,6,0.8)';
  const circle = (x, y, r, fill) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke(); };
  const poly = (pts, fill) => {
    ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(cx + pts[0][0], y0 + pts[0][1]);
    for (const p of pts.slice(1)) ctx.lineTo(cx + p[0], y0 + p[1]);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  };
  if (u.cls === 'cavalier' || u.cls === 'raider') {
    // Horse (cavalier) / hulking raider with axe.
    if (u.cls === 'cavalier') {
      poly([[-22, 22], [-18, 2], [12, -2], [24, -14], [28, -6], [16, 4], [18, 22], [10, 22], [8, 8], [-10, 8], [-14, 22]], '#7a5230');
      poly([[-6, -2], [4, -20], [12, -18], [10, -2]], body);
      circle(cx + 8, y0 - 25, 7, skin);
      ctx.strokeStyle = trim; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(cx + 10, y0 - 14); ctx.lineTo(cx + 30, y0 - 26); ctx.stroke();
    } else {
      poly([[-13, 24], [-11, -6], [11, -6], [13, 24]], body);
      circle(cx, y0 - 14, 9, skin);
      ctx.strokeStyle = '#d8d8d8'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx + 12, y0 + 8); ctx.lineTo(cx + 24, y0 - 18); ctx.stroke();
      poly([[24, -26], [32, -14], [22, -10]], '#c9d1d9');
    }
  } else if (u.cls === 'brute' || u.cls === 'warlord') {
    poly([[-18, 26], [-16, -10], [16, -10], [18, 26]], u.cls === 'warlord' ? '#5c1f1f' : body);
    if (u.cls === 'warlord') poly([[-18, 26], [-26, -16], [-12, -8], [-10, 26]], '#7a1f1f'); // cape
    circle(cx, y0 - 19, 10, skin);
    if (u.cls === 'warlord') { // horned helm + banner pole
      poly([[-10, -24], [-22, -34], [-6, -30]], '#d8d8d8');
      poly([[10, -24], [22, -34], [6, -30]], '#d8d8d8');
      ctx.strokeStyle = '#4a4238'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx - 20, y0 + 24); ctx.lineTo(cx - 20, y0 - 34); ctx.stroke();
      poly([[-20, -34], [-2, -29], [-20, -23]], RED);
    } else {
      ctx.strokeStyle = '#8a6a44'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(cx + 16, y0 + 10); ctx.lineTo(cx + 26, y0 - 16); ctx.stroke();
      ctx.fillStyle = '#6e675c'; ctx.fillRect(cx + 18, y0 - 28, 16, 14); ctx.strokeRect(cx + 18, y0 - 28, 16, 14);
    }
  } else {
    poly([[-11, 24], [-9, -8], [9, -8], [11, 24]], body); // torso / robe
    circle(cx, y0 - 16, 8.5, skin);
    if (u.cls === 'knight') {
      poly([[-9, -20], [0, -32], [9, -20], [7, -12], [-7, -12]], '#c9d1d9'); // helm
      poly([[0, -32], [12, -28], [2, -24]], GOLD); // plume
      poly([[10, -8], [24, -4], [22, 16], [12, 20]], '#8fa8c4'); // shield
      text(ctx, '⚑', cx + 16, y0 + 5, 13, '#fff', 'center', '800');
    } else if (u.cls === 'spearman') {
      ctx.strokeStyle = '#d8c49a'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(cx + 14, y0 + 24); ctx.lineTo(cx + 20, y0 - 30); ctx.stroke();
      poly([[20, -38], [25, -27], [16, -27]], '#e8e8e8');
      poly([[-9, -19], [9, -19], [6, -26], [-6, -26]], '#6b8a5a'); // cap
    } else if (u.cls === 'archer' || u.cls === 'bowman') {
      ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(cx + 14, y0 - 4, 17, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = '#f0e6d2'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(cx + 14 + 17 * Math.cos(-1.25), y0 - 4 + 17 * Math.sin(-1.25));
      ctx.lineTo(cx + 14 + 17 * Math.cos(1.25), y0 - 4 + 17 * Math.sin(1.25)); ctx.stroke();
      poly([[-9, -19], [0, -30], [9, -19]], hero ? '#3d6b35' : '#5c4a32'); // hood
    } else if (u.cls === 'mage' || u.cls === 'hexer') {
      poly([[-13, -18], [0, -40], [13, -18]], u.cls === 'mage' ? '#7a3d99' : '#333'); // tall hat
      circle(cx + 16, y0 - 12, 6, u.cls === 'mage' ? '#ff9a3d' : '#b45cff'); // orb
      ctx.fillStyle = 'rgba(255,154,61,0.35)';
      ctx.beginPath(); ctx.arc(cx + 16, y0 - 12, 11 + Math.sin(now / 180) * 2, 0, 7); ctx.fill();
    } else if (u.cls === 'cleric') {
      ctx.strokeStyle = '#d8c49a'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(cx + 15, y0 + 22); ctx.lineTo(cx + 15, y0 - 26); ctx.stroke();
      text(ctx, '✚', cx + 15, y0 - 30, 16, GOLD, 'center', '800');
      poly([[-9, -20], [9, -20], [7, -13], [-7, -13]], '#f0e6d2');
    }
  }
  if (u.flash > 0) {
    ctx.globalAlpha = u.flash * 0.55; ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(cx, y0, 26, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  }
  ctx.globalAlpha = 1;
  // Name + HP bar.
  const bw = 52, bx2 = cx - bw / 2, by2 = cy + 28;
  ctx.fillStyle = 'rgba(0,0,0,0.72)'; rr(ctx, bx2 - 2, by2 - 13, bw + 4, 24, 4); ctx.fill();
  text(ctx, (u.leader ? '★' : '') + u.name, cx, by2 - 6, 10.5, hero ? '#bcd9ff' : '#ffc4b8', 'center', '800');
  ctx.fillStyle = '#3a2c1c'; ctx.fillRect(bx2, by2 + 1, bw, 6);
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? GREEN : frac > 0.25 ? '#e8b34b' : RED;
  ctx.fillRect(bx2, by2 + 1, bw * frac, 6);
  text(ctx, u.hp + '', cx + bw / 2 + 9, by2 + 4, 10, '#fff', 'left', '800');
  if (u.buffDef > 0) text(ctx, '🛡', cx - 24, cy - 24, 13, BLUE, 'center');
}

function drawPanel(ctx, view, now) {
  const { state } = view;
  const { x, y, w, h } = PANEL;
  ctx.fillStyle = 'rgba(24,16,10,0.92)'; rr(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(232,179,75,0.55)'; ctx.lineWidth = 1.5; rr(ctx, x, y, w, h, 10); ctx.stroke();
  const px = x + 14, pw = w - 28;
  text(ctx, 'OBJECTIVE', px, y + 20, 11, GOLD, 'left', '800');
  let yy = wrap(ctx, state.map.objective, px, y + 38, pw, 13.5, INK, 17);
  text(ctx, 'Heroes ' + heroesAlive(state).length + '/6   ·   Enemies ' + enemiesAlive(state).length + '/7   ·   Kills ' + state.stats.kills,
    px, yy + 4, 12.5, DIM);
  yy += 22;
  ctx.fillStyle = 'rgba(232,179,75,0.35)'; ctx.fillRect(px, yy, pw, 1); yy += 12;

  const focus = view.forecastTarget || view.hoverUnit || activeUnit(state);
  if (focus) drawUnitCard(ctx, state, focus, px, yy, pw, view);
  yy = y + 300 - 8;
  // Buttons (rectangles shared with main.js hit-testing).
  for (const b of view.buttons) {
    if (view.screen === 'title') continue;
    const fill = !b.enabled ? 'rgba(70,58,44,0.55)'
      : b.tone === 'red' ? '#8c2b26' : b.tone === 'gold' ? '#8a6420' : b.tone === 'green' ? '#2c6b3a' : '#3d2f1e';
    ctx.fillStyle = fill; rr(ctx, b.x, b.y, b.w, b.h, 8); ctx.fill();
    ctx.strokeStyle = b.enabled ? 'rgba(240,230,210,0.5)' : 'rgba(240,230,210,0.15)';
    ctx.lineWidth = 1.2; rr(ctx, b.x, b.y, b.w, b.h, 8); ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2, 14.5, b.enabled ? '#fff' : DIM, 'center', '700');
  }
  // Battle log.
  const logY = y + h - 118;
  text(ctx, 'BATTLE LOG', px, logY, 11, GOLD, 'left', '800');
  const lines = state.log.slice(-5);
  lines.forEach((entry, i) => {
    const color = entry.tone === 'hurt' || entry.tone === 'lose' ? '#ff9d94'
      : entry.tone === 'heal' || entry.tone === 'win' ? GREEN
      : entry.tone === 'special' ? '#ffd33d' : entry.tone === 'round' ? GOLD : DIM;
    wrap(ctx, entry.text, px, logY + 18 + i * 19, pw, 11.5, color, 14);
  });
}

function drawUnitCard(ctx, state, u, px, yy, pw, view) {
  const c = CLASSES[u.cls];
  const hero = u.side === 'hero';
  text(ctx, (u.leader ? '★ ' : '') + u.name + ' — ' + c.label, px, yy + 8, 18, hero ? '#9ecbff' : '#ffb3a8', 'left', '800');
  text(ctx, hero ? 'YOUR BANNER' : 'ENEMY', px + pw, yy + 8, 11, hero ? BLUE : RED, 'right', '800');
  yy += 26;
  // HP bar with numbers.
  ctx.fillStyle = '#3a2c1c'; rr(ctx, px, yy, pw, 16, 4); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? GREEN : frac > 0.25 ? GOLD : RED;
  if (frac > 0) { rr(ctx, px, yy, Math.max(10, pw * frac), 16, 4); ctx.fill(); }
  text(ctx, 'HP ' + u.hp + ' / ' + u.maxHp, px + pw / 2, yy + 8, 12, '#14100b', 'center', '800');
  yy += 28;
  const rangeTxt = u.range[0] === u.range[1] ? u.range[0] : u.range[0] + '–' + u.range[1];
  text(ctx, '⚔ ATK ' + u.atk + '    🛡 DEF ' + (u.def + u.buffDef) + (u.buffDef ? ' (+' + u.buffDef + ')' : '') +
    '    👢 MOVE ' + u.move, px, yy, 14, INK);
  yy += 20;
  text(ctx, '◎ RANGE ' + rangeTxt + '    ⚡ SPD ' + u.spd + '    ' + u.weapon, px, yy, 14, INK);
  yy += 20;
  const t = terrainAt(state, u.x, u.y);
  text(ctx, '⌂ ' + t.name + (t.def ? '  +' + t.def + ' DEF' : '') + (t.avoid ? '  +' + t.avoid + ' avoid' : '') +
    (t.heal ? '  heals ' + t.heal + '/round' : ''), px, yy, 13, DIM);
  yy += 8;
  if (view.forecast && view.forecastTarget === u) {
    const f = view.forecast; const active = activeUnit(state);
    yy += 12;
    ctx.fillStyle = 'rgba(140,43,38,0.35)'; rr(ctx, px, yy - 6, pw, 64, 8); ctx.fill();
    ctx.strokeStyle = RED; ctx.lineWidth = 1.2; rr(ctx, px, yy - 6, pw, 64, 8); ctx.stroke();
    text(ctx, 'FORECAST — ' + active.name + ' → ' + u.name, px + 10, yy + 6, 13, '#ffd9d4', 'left', '800');
    text(ctx, f.dmg + ' dmg · ' + f.hit + '% hit · ' + f.crit + '% crit' + (f.lethal ? ' · LETHAL ☠' : ''),
      px + 10, yy + 26, 15.5, '#fff', 'left', '800');
    text(ctx, f.canCounter ? 'Counter: ' + f.counterDmg + ' dmg back' : 'No counter — safe strike',
      px + 10, yy + 45, 13, f.canCounter ? '#ffb3a8' : GREEN);
    if (f.notes.length) text(ctx, f.notes.join(' · '), px + pw - 10, yy + 45, 11.5, GOLD, 'right');
  } else {
    yy = wrap(ctx, c.blurb, px, yy + 12, pw, 12.5, DIM, 16);
    if (hero && c.special !== '—') {
      text(ctx, '★ ' + c.special + (u.cd > 0 ? ' — ready in ' + u.cd + ' round(s)' : ' — READY'), px, yy + 2, 13, u.cd > 0 ? DIM : GOLD, 'left', '700');
    }
  }
}

function drawHintBar(ctx, view) {
  const y = BOARD.y + BOARD.h + 16;
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; rr(ctx, 16, y, W - 32, 52, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(232,179,75,0.4)'; rr(ctx, 16, y, W - 32, 52, 10); ctx.stroke();
  text(ctx, view.hint, 32, y + 17, 15, INK, 'left', '700');
  text(ctx, 'Click: select / move / target · Arrows + Enter: keyboard play · Tab: next hero · E: wait · H: help · M: sound · R: restart map',
    32, y + 38, 12, DIM);
}

function overlayBox(ctx, w, h) {
  ctx.fillStyle = 'rgba(8,5,3,0.72)'; ctx.fillRect(0, 0, W, H);
  const x = (W - w) / 2, y = (H - h) / 2;
  ctx.fillStyle = '#241a10'; rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; rr(ctx, x, y, w, h, 14); ctx.stroke();
  return { x, y };
}

function drawTitle(ctx, view, now) {
  ctx.fillStyle = 'rgba(10,6,4,0.88)'; ctx.fillRect(0, 0, W, H);
  text(ctx, '⚑', W / 2, 92, 54, RED, 'center', '800');
  text(ctx, 'ASHEN BANNER', W / 2, 152, 64, GOLD, 'center', '800');
  text(ctx, 'Turn-based tactics at the ember ford — six heroes, one banner, three maps that end.', W / 2, 196, 17, INK, 'center');
  text(ctx, 'Every round all units act fastest-first. Blue tiles = move · Red tiles = weapon range · Forecast before you strike.', W / 2, 224, 14.5, DIM, 'center');
  text(ctx, 'CHOOSE YOUR MAP', W / 2, 268, 14, GOLD, 'center', '800');
  for (const b of view.buttons) {
    const i = Number(b.id.slice(3)); const m = MAPS[i];
    ctx.fillStyle = view.hoverButton === b.id ? '#4a3520' : '#32241a';
    rr(ctx, b.x, b.y, b.w, b.h, 10); ctx.fill();
    ctx.strokeStyle = GOLD; ctx.lineWidth = 1.5; rr(ctx, b.x, b.y, b.w, b.h, 10); ctx.stroke();
    text(ctx, m.title, b.x + 22, b.y + 20, 19, INK, 'left', '800');
    text(ctx, m.objective, b.x + 22, b.y + 43, 13, DIM);
    text(ctx, view.cleared[i] ? '✓ CLEARED' : '▶ PLAY', b.x + b.w - 22, b.y + 30, 15, view.cleared[i] ? GREEN : GOLD, 'right', '800');
  }
  text(ctx, 'Keyboard + mouse · No network · Sound synthesised live · Press 1 / 2 / 3 to start', W / 2, 560, 13.5, DIM, 'center');
  text(ctx, 'Sera ★ must survive. Defeat the Warlord before round ' + MAX_ROUNDS + '.', W / 2, 588, 13.5, DIM, 'center');
}

function drawIntro(ctx, view) {
  const { x, y } = overlayBox(ctx, 720, 300);
  const m = view.state.map;
  text(ctx, m.title, W / 2, y + 52, 34, GOLD, 'center', '800');
  wrap(ctx, m.intro, x + 60, y + 104, 600, 16, INK, 23);
  text(ctx, 'Objective: ' + m.objective, W / 2, y + 196, 15.5, GREEN, 'center', '700');
  text(ctx, 'Turn order is by speed — watch the strip at the top. Blue = move, red = range.', W / 2, y + 226, 13.5, DIM, 'center');
  text(ctx, 'Click or press Enter to begin', W / 2, y + 262, 16, GOLD, 'center', '800');
}

function drawResult(ctx, view, now) {
  const { state } = view; const r = state.result;
  ctx.fillStyle = 'rgba(8,5,3,0.62)'; ctx.fillRect(0, 0, W, H);
  const x = 96, y = (H - 340) / 2;
  ctx.fillStyle = '#241a10'; rr(ctx, x, y, 640, 340, 14); ctx.fill();
  ctx.strokeStyle = GOLD; ctx.lineWidth = 2; rr(ctx, x, y, 640, 340, 14); ctx.stroke();
  text(ctx, r.won ? '⚑ VICTORY' : '☠ DEFEAT', x + 320, y + 58, 46, r.won ? GOLD : RED, 'center', '800');
  wrap(ctx, r.reason, x + 60, y + 112, 540, 16, INK, 22);
  const s = state.stats;
  text(ctx, 'Rounds: ' + r.round + '    Heroes standing: ' + heroesAlive(state).length + '/6    Enemies felled: ' + s.kills,
    x + 320, y + 168, 15, DIM, 'center');
  text(ctx, 'Damage dealt ' + s.dealt + ' · taken ' + s.taken + ' · healed ' + s.heals, x + 320, y + 194, 15, DIM, 'center');
  const stars = r.won ? (heroesAlive(state).length >= 6 ? '★★★  Flawless banner' : heroesAlive(state).length >= 4 ? '★★  Banner held high' : '★  Banner still stands') : '';
  if (stars) text(ctx, stars, x + 320, y + 228, 19, GOLD, 'center', '800');
  text(ctx, 'Use the panel buttons to continue →', x + 320, y + 272, 14, DIM, 'center');
}

function drawHelp(ctx) {
  const { x, y } = overlayBox(ctx, 820, 560);
  text(ctx, 'HOW TO PLAY — ASHEN BANNER', W / 2, y + 42, 26, GOLD, 'center', '800');
  const lines = [
    'TURN ORDER: every round, all living units act once, fastest first (strip at the top).',
    'Your hero glows gold. Click a blue tile to move, then attack, mend, use a ★ special, or Wait.',
    'Red tiles are weapon range. Click an enemy to see the FORECAST — damage, hit %, crit %,',
    'and the counterattack — then confirm. Archers hit at 2–3 tiles and cannot counter up close.',
    '',
    'TERRAIN: Cinderwood +2 DEF/+20 avoid · Hill +1 DEF, +10 HIT shooting down · Fort +3 DEF,',
    'heals 4/round · Village heals 3 · River blocks all but the bridge · Salt flat −10 avoid.',
    '',
    'COMBOS: Juno charges (+3 after 3+ tiles) into Tomas\'s Sweep; Ivo\'s Ember Nova splashes',
    'a packed line; Wren\'s Piercing Shot ignores fort DEF; Sera\'s Bulwark armours the front;',
    'Maud\'s Radiance heals everyone. Specials cool down over rounds — spend them well.',
    '',
    'WIN: defeat the Warlord (or rout his force). LOSE: Sera ★ falls, or round 14 ends.',
    'Keys: Arrows + Enter · Tab next hero · E wait · H help · M sound · R restart · Esc back.',
  ];
  lines.forEach((line, i) => text(ctx, line, x + 48, y + 92 + i * 27, 15, i === 0 || line.startsWith('TERRAIN') || line.startsWith('COMBOS') || line.startsWith('WIN') ? INK : DIM));
  text(ctx, 'Click anywhere or press H / Esc to close', W / 2, y + 520, 14, GOLD, 'center', '700');
}
