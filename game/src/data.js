// ASHEN BANNER — data: terrain, unit classes, heroes, enemies and the three maps.
// Everything here is original: names, classes, maps and numbers were made for this game.

export const COLS = 12;
export const ROWS = 9;

// Terrain: move cost to enter (99 = impassable), defence and avoid granted to a
// unit standing on it, and the label the inspector panel shows.
export const TERRAIN = {
  '.': { name: 'Ember Plain', cost: 1, def: 0, avoid: 0, heal: 0 },
  'F': { name: 'Cinderwood', cost: 2, def: 2, avoid: 20, heal: 0 },
  'H': { name: 'Ashen Hill', cost: 2, def: 1, avoid: 10, heal: 0, high: true },
  '~': { name: 'Silt River', cost: 99, def: 0, avoid: 0, heal: 0 },
  '=': { name: 'Ford Bridge', cost: 1, def: 0, avoid: 0, heal: 0 },
  '*': { name: 'Banner Fort', cost: 1, def: 3, avoid: 15, heal: 4 },
  'V': { name: 'Village', cost: 1, def: 1, avoid: 10, heal: 3 },
  '#': { name: 'Basalt Rock', cost: 99, def: 0, avoid: 0, heal: 0 },
  'S': { name: 'Salt Flat', cost: 1, def: 0, avoid: -10, heal: 0 },
};

// Unit classes. range is [min, max] in Manhattan tiles. spd sets the turn order:
// every round, all living units act once, fastest first — heroes and enemies mixed.
export const CLASSES = {
  knight:   { label: 'Knight',   glyph: 'K', hp: 34, move: 4, atk: 11, def: 7, spd: 5, range: [1, 1], weapon: 'Oathblade',
              special: 'Bulwark', specialCd: 3, blurb: 'Armoured anchor. Bulwark: +3 DEF to self and adjacent allies.' },
  spearman: { label: 'Spearman', glyph: 'P', hp: 28, move: 5, atk: 10, def: 5, spd: 7, range: [1, 1], weapon: 'Ash Spear',
              special: 'Sweep', specialCd: 3, blurb: 'Brace: +4 damage vs cavalry. Sweep hits every adjacent enemy.' },
  archer:   { label: 'Archer',   glyph: 'A', hp: 22, move: 5, atk: 10, def: 3, spd: 9, range: [2, 3], weapon: 'Yew Longbow',
              special: 'Piercing Shot', specialCd: 3, blurb: 'Deadly at 2-3 tiles, helpless up close. Piercing Shot reaches 4 and ignores terrain.' },
  mage:     { label: 'Ember Mage', glyph: 'M', hp: 20, move: 4, atk: 13, def: 2, spd: 6, range: [1, 2], weapon: 'Ember Tome',
              special: 'Ember Nova', specialCd: 3, blurb: 'Glass cannon. Ember Nova splashes every enemy beside the target.' },
  cleric:   { label: 'Cleric',   glyph: 'C', hp: 23, move: 5, atk: 6, def: 4, spd: 8, range: [1, 2], weapon: 'Dawn Staff',
              special: 'Radiance', specialCd: 4, blurb: 'Mend heals an ally for 12. Radiance heals the whole banner for 6.' },
  cavalier: { label: 'Cavalier', glyph: 'V', hp: 27, move: 7, atk: 11, def: 4, spd: 10, range: [1, 1], weapon: 'Gale Lance',
              special: 'Trample', specialCd: 3, blurb: 'Charge: +3 damage after moving 3+ tiles. Trample shoves the target back.' },
  raider:   { label: 'Raider',   glyph: 'r', hp: 24, move: 5, atk: 9, def: 3, spd: 8, range: [1, 1], weapon: 'Rust Axe',
              special: '—', specialCd: 99, blurb: 'Fast and cruel.' },
  bowman:   { label: 'Bowman',   glyph: 'b', hp: 20, move: 5, atk: 8, def: 2, spd: 7, range: [2, 3], weapon: 'Short Bow',
              special: '—', specialCd: 99, blurb: 'Shoots from the treeline.' },
  hexer:    { label: 'Hexer',    glyph: 'x', hp: 19, move: 4, atk: 11, def: 1, spd: 6, range: [1, 2], weapon: 'Hex Brand',
              special: '—', specialCd: 99, blurb: 'Burns armour away.' },
  brute:    { label: 'Brute',    glyph: 'B', hp: 38, move: 4, atk: 12, def: 6, spd: 3, range: [1, 1], weapon: 'Slab Maul',
              special: '—', specialCd: 99, blurb: 'Slow wall of muscle.' },
  warlord:  { label: 'Warlord',  glyph: 'W', hp: 46, move: 5, atk: 13, def: 8, spd: 6, range: [1, 1], weapon: 'Bannerbreaker',
              special: '—', specialCd: 99, blurb: 'Break the banner. Defeat him to win the map.' },
};

// The player's banner: six heroes, one per class. Sera the Knight is the leader —
// if she falls, the map is lost.
export const HEROES = [
  { cls: 'knight',   name: 'Sera',  leader: true },
  { cls: 'spearman', name: 'Tomas' },
  { cls: 'archer',   name: 'Wren' },
  { cls: 'mage',     name: 'Ivo' },
  { cls: 'cleric',   name: 'Maud' },
  { cls: 'cavalier', name: 'Juno' },
];

// Three maps that end: defeat the Warlord (or rout his force) before round 14.
// rows are the terrain grid; heroes/enemies are [classOrIndex, x, y] placements.
export const MAPS = [
  {
    id: 'ford', title: 'I · The Ember Ford',
    intro: 'Raiders hold the far bank. Cross the bridge, break Warlord Garr, and raise the banner on his fort.',
    objective: 'Defeat Warlord Garr — or rout his whole force.',
    rows: [
      'FF....~~..F.',
      'F..H..~~.HH.',
      '....F.~~....',
      '..V...==..F.',
      '......==.*..',
      '.H....~~....',
      '....F.~~.F..',
      '..F...~~..V.',
      '....H.~~..FF',
    ],
    heroes: [[0, 1, 4], [1, 2, 3], [2, 1, 2], [3, 2, 5], [4, 0, 4], [5, 1, 6]],
    enemies: [
      ['raider', 8, 3, 'Pell'], ['raider', 8, 5, 'Dain'], ['bowman', 9, 2, 'Skit'],
      ['hexer', 10, 6, 'Vessa'], ['brute', 9, 4, 'Hul'], ['bowman', 10, 1, 'Rook'],
      ['warlord', 9, 4 - 0, 'Garr'],
    ],
    bossAt: [9, 4],
  },
  {
    id: 'wood', title: 'II · Cinderwood Ambush',
    intro: 'The wood is full of bowstrings. Forest cover is your shield — Warlord Sable waits in the clearing.',
    objective: 'Defeat Warlord Sable in the clearing.',
    rows: [
      'FFF..F..FFF.',
      'FF....##..F.',
      'F..V..##..*.',
      '..F.......F.',
      '.F...HH...F.',
      '..F..HH..F..',
      'F....V....F.',
      '.FF......FF.',
      '..FFF..FFF..',
    ],
    heroes: [[0, 1, 4], [1, 2, 4], [2, 0, 3], [3, 1, 5], [4, 0, 5], [5, 2, 6]],
    enemies: [
      ['bowman', 5, 1, 'Fen'], ['bowman', 6, 7, 'Alba'], ['raider', 7, 3, 'Corv'],
      ['raider', 7, 5, 'Moss'], ['hexer', 9, 4, 'Ilsa'], ['brute', 8, 4, 'Odo'],
      ['warlord', 10, 4, 'Sable'],
    ],
    bossAt: [10, 4],
  },
  {
    id: 'salt', title: 'III · The Salt Banner',
    intro: 'Open salt, no cover, and Warlord Karg on his fort. Speed is armour here — strike first, strike together.',
    objective: 'Defeat Warlord Karg before round 14 ends.',
    rows: [
      'SS..H....#..',
      'S....SS...V.',
      '..#..SS..H..',
      '....SS......',
      '.V..SS...*..',
      '....SS......',
      '..H..SS..#..',
      '.S....SS....',
      'SS..H....#..',
    ],
    heroes: [[0, 1, 4], [1, 2, 3], [2, 1, 2], [3, 2, 5], [4, 0, 4], [5, 1, 6]],
    enemies: [
      ['raider', 7, 2, 'Vex'], ['raider', 7, 6, 'Tarn'], ['bowman', 9, 1, 'Pike'],
      ['hexer', 9, 7, 'Nyx'], ['brute', 8, 4, 'Grath'], ['bowman', 10, 6, 'Wisp'],
      ['warlord', 9, 4, 'Karg'],
    ],
    bossAt: [9, 4],
  },
];

// Map 1 places the brute and the warlord on neighbouring tiles; fix the overlap
// explicitly so placements stay readable above.
MAPS[0].enemies[4] = ['brute', 8, 4, 'Hul'];
MAPS[0].enemies[6] = ['warlord', 9, 4, 'Garr'];

export const MAX_ROUNDS = 14;
export const HEAL_AMOUNT = 12;
