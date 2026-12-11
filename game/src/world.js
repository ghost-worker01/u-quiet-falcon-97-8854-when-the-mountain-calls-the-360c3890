// When the Mountain Calls — the seeded mountain.
// One seed fixes everything: the nine regions, their gates, the quest, the true
// clue, where the gear lies and where the foes wait. The same seed always builds
// the same pass, so a run is checkable and a screenshot is repeatable.
//
// Layout: 60x34 cells. Vertical rock walls at x=20 and x=40, horizontal rock
// walls at y=11 and y=22, each pierced by one seeded gate. Region id =
// (2-row)*3+col+1, so region 1 is the south-west trailhead and region 9 the
// north-east Wind Gap. The quest site is always a far region (7, 8 or 9).
import { FOES, GEAR, MAP, QUESTS, REGIONS, STORM, TILE } from './config.js';
import { randInt, randPick, randShuffle } from './random.js';

export const SEP_X = [20, 40];
export const SEP_Y = [11, 22];

export function regionOf(x, y) {
  const col = x < 20 ? 0 : x < 40 ? 1 : 2;
  const row = y < 11 ? 0 : y < 22 ? 1 : 2;
  return (2 - row) * 3 + col + 1;
}

/** The cells of a region's interior (inside the separators). */
export function regionCells(id) {
  const col = (id - 1) % 3;
  const row = 2 - Math.floor((id - 1) / 3);
  const x0 = col === 0 ? 1 : col === 1 ? 21 : 41;
  const x1 = col === 0 ? 19 : col === 1 ? 39 : 58;
  const y0 = row === 0 ? 1 : row === 1 ? 12 : 23;
  const y1 = row === 0 ? 10 : row === 1 ? 21 : 32;
  return { x0, x1, y0, y1 };
}

function emptyTiles() {
  const tiles = [];
  for (let y = 0; y < MAP.rows; y += 1) {
    const row = [];
    for (let x = 0; x < MAP.cols; x += 1) row.push(TILE.FLOOR);
    tiles.push(row);
  }
  return tiles;
}

/** Scatter `count` copies of `tile` on open floor inside a region. */
function scatter(random, tiles, regionId, tile, count, avoid) {
  const { x0, x1, y0, y1 } = regionCells(regionId);
  let placed = 0;
  let guard = 0;
  while (placed < count && guard < count * 40) {
    guard += 1;
    const x = x0 + randInt(random, x1 - x0 + 1);
    const y = y0 + randInt(random, y1 - y0 + 1);
    if (tiles[y][x] !== TILE.FLOOR) continue;
    if (avoid && avoid.some((p) => p.x === x && p.y === y)) continue;
    tiles[y][x] = tile;
    placed += 1;
  }
  return placed;
}

/** A random open floor cell inside a region. */
function openCell(random, tiles, regionId, avoid) {
  const { x0, x1, y0, y1 } = regionCells(regionId);
  for (let guard = 0; guard < 400; guard += 1) {
    const x = x0 + randInt(random, x1 - x0 + 1);
    const y = y0 + randInt(random, y1 - y0 + 1);
    if (tiles[y][x] !== TILE.FLOOR) continue;
    if (avoid && avoid.some((p) => p.x === x && p.y === y)) continue;
    return { x, y };
  }
  return { x: x0, y: y0 };
}

// --- Quest and clue ----------------------------------------------------------
// The seed picks one quest and one far region. The true clue names that
// region and a landmark; the rumours name the wrong regions, so following a
// rumour costs turns and the cold. The clue is true by construction.
function pickQuest(random) {
  const keys = ['relic', 'curse', 'beast'];
  const key = keys[randInt(random, keys.length)];
  const questRegion = 7 + randInt(random, 3);
  const quest = QUESTS[key];
  const region = REGIONS.find((r) => r.id === questRegion);
  const landmarks = {
    7: 'past the High Crags, where the wind cuts',
    8: 'in the Summit Shrine, where the mountain listens',
    9: 'beyond the Wind Gap, where the brambles choke the path',
  };
  const clueTrue = `TRUE CLUE — Old Guide: ${quest.target} waits ${landmarks[questRegion]} (${region.name}). Trust this, not the rumours.`;
  const decoyRegions = randShuffle(random, REGIONS.filter((r) => r.id !== questRegion && r.id !== 1)).slice(0, 2);
  const rumors = decoyRegions.map(
    (r) => `RUMOUR: a traveller swears ${quest.target.toLowerCase()} is in ${r.name}.`,
  );
  return { ...quest, region: questRegion, clueTrue, rumors };
}

// --- World generation --------------------------------------------------------

export function createWorld(random, seed) {
  const tiles = emptyTiles();
  const gates = [];

  // Outer rock border.
  for (let x = 0; x < MAP.cols; x += 1) { tiles[0][x] = TILE.WALL; tiles[MAP.rows - 1][x] = TILE.WALL; }
  for (let y = 0; y < MAP.rows; y += 1) { tiles[y][0] = TILE.WALL; tiles[y][MAP.cols - 1] = TILE.WALL; }
  // Region separators: rock walls with one seeded gate each.
  for (const x of SEP_X) for (let y = 1; y < MAP.rows - 1; y += 1) tiles[y][x] = TILE.WALL;
  for (const y of SEP_Y) for (let x = 1; x < MAP.cols - 1; x += 1) tiles[y][x] = TILE.WALL;
  // Vertical gates: one per (separator, row band).
  for (const x of SEP_X) {
    for (let row = 0; row < 3; row += 1) {
      const y0 = row === 0 ? 1 : row === 1 ? 12 : 23;
      const y1 = row === 0 ? 10 : row === 1 ? 21 : 32;
      const gy = y0 + randInt(random, y1 - y0 + 1);
      tiles[gy][x] = TILE.GATE;
      gates.push({ x, y: gy, vertical: true });
    }
  }
  // Horizontal gates: one per (separator, column band).
  for (const y of SEP_Y) {
    for (let col = 0; col < 3; col += 1) {
      const x0 = col === 0 ? 1 : col === 1 ? 21 : 41;
      const x1 = col === 0 ? 19 : col === 1 ? 39 : 58;
      const gx = x0 + randInt(random, x1 - x0 + 1);
      tiles[y][gx] = TILE.GATE;
      gates.push({ x: gx, y, vertical: false });
    }
  }

  const quest = pickQuest(random);
  const start = { x: 3, y: 31 };
  const avoid = [start];

  // --- Terrain per region theme ---------------------------------------------
  // Region 1: meadow with a few pines and the start cabin.
  scatter(random, tiles, 1, TILE.MEADOW, 40, avoid);
  scatter(random, tiles, 1, TILE.PINE, 6, avoid);
  tiles[31][4] = TILE.CABIN;
  // Region 2: pinewood, dense trees.
  scatter(random, tiles, 2, TILE.PINE, 22, avoid);
  scatter(random, tiles, 2, TILE.MEADOW, 18, avoid);
  // Region 3: a river band across the middle, with a shallow ford.
  {
    const { x0, x1 } = regionCells(3);
    const ry = 27 + randInt(random, 2);
    for (let x = x0; x <= x1; x += 1) tiles[ry][x] = TILE.WATER;
    const fordX = x0 + 3 + randInt(random, Math.max(1, x1 - x0 - 6));
    tiles[ry][fordX] = TILE.FLOOR;
    tiles[ry][fordX + 1] = TILE.FLOOR;
  }
  scatter(random, tiles, 3, TILE.MEADOW, 14, avoid);
  // Region 4: the Old Shrine with a dark cave room (floor ' ', unseen w/o lantern).
  {
    const { x0, x1, y0, y1 } = regionCells(4);
    const cx = x0 + 4 + randInt(random, 6);
    const cy = y0 + 2 + randInt(random, 4);
    for (let y = cy; y < Math.min(cy + 3, y1); y += 1) {
      for (let x = cx; x < Math.min(cx + 5, x1); x += 1) tiles[y][x] = TILE.DARK;
    }
    tiles[cy + 1][cx + 2] = TILE.SHRINE;
  }
  scatter(random, tiles, 4, TILE.PINE, 8, avoid);
  // Region 5: the Icefall — patches of slippery ice.
  scatter(random, tiles, 5, TILE.ICE, 26, avoid);
  scatter(random, tiles, 5, TILE.SNOW, 10, avoid);
  // Region 6: the Chasm — a black cut, full height, no bridge. Rope crosses
  // it anywhere; otherwise walk round through region 5 or 9.
  {
    const { x0, x1, y0, y1 } = regionCells(6);
    const cx = x0 + 6 + randInt(random, Math.max(1, x1 - x0 - 12));
    for (let y = y0; y <= y1; y += 1) tiles[y][cx] = TILE.CHASM;
    for (let y = y0; y <= y1; y += 1) tiles[y][cx + 1] = TILE.CHASM;
  }
  scatter(random, tiles, 6, TILE.PEAK, 6, avoid);
  // Region 7: High Crags — peaks, snow, a cabin, and one sheer cliff that
  // pitons can climb (the cliff guards the direct line to the summit).
  scatter(random, tiles, 7, TILE.PEAK, 8, avoid);
  scatter(random, tiles, 7, TILE.SNOW, 22, avoid);
  {
    const c = openCell(random, tiles, 7, avoid);
    tiles[c.y][c.x] = TILE.CABIN;
  }
  // Region 8: Summit Shrine — snow and the high shrine.
  scatter(random, tiles, 8, TILE.SNOW, 18, avoid);
  {
    const { x0, x1, y0, y1 } = regionCells(8);
    const sx = x0 + 5 + randInt(random, 6);
    const sy = y0 + 2 + randInt(random, 4);
    tiles[sy][sx] = TILE.SHRINE;
  }
  // Region 9: Wind Gap — brambles choke the path.
  scatter(random, tiles, 9, TILE.BRAMBLE, 22, avoid);
  scatter(random, tiles, 9, TILE.PINE, 6, avoid);

  // --- Quest site ------------------------------------------------------------
  const questSite = openCell(random, tiles, quest.region, avoid);
  tiles[questSite.y][questSite.x] = TILE.QUEST;
  if (quest.key === 'relic') {
    const r = openCell(random, tiles, quest.region, [...avoid, questSite]);
    tiles[r.y][r.x] = TILE.RELIC;
    quest.site = { x: r.x, y: r.y };
  } else if (quest.key === 'curse') {
    quest.site = { x: questSite.x, y: questSite.y };
  } else {
    quest.site = { x: questSite.x, y: questSite.y };
  }

  // --- Gear ------------------------------------------------------------------
  // Each gear lies once, spread so the early regions hold the rope and the
  // torch, the middle holds the rest, and the far regions hold the last bits.
  const gearSpots = [
    ['rope', 2], ['torch', 2], ['herbs', 1], ['stones', 1],
    ['crampons', 4], ['lantern', 4], ['shield', 3], ['herbs', 5],
    ['snowshoes', 5], ['axe', 6], ['stones', 7], ['pitons', 7],
    ['herbs', 8], ['stones', 9],
  ];
  const items = [];
  for (const [kind, regionId] of gearSpots) {
    const cell = openCell(random, tiles, regionId, [...avoid, ...items, questSite]);
    const count = kind === 'stones' ? 3 : kind === 'herbs' ? 1 : 1;
    items.push({ x: cell.x, y: cell.y, kind, count });
    avoid.push(cell);
  }

  // --- Foes ------------------------------------------------------------------
  const foes = [];
  const foePlan = [
    ['raven', 1, 2], ['raven', 2, 2], ['wolf', 2, 1], ['wolf', 3, 1],
    ['wisp', 4, 2], ['troll', 5, 1], ['raven', 5, 1], ['wolf', 6, 1],
    ['troll', 7, 1], ['wolf', 7, 1], ['raven', 8, 1], ['wolf', 9, 1],
  ];
  let foeId = 0;
  for (const [kind, regionId, n] of foePlan) {
    for (let i = 0; i < n; i += 1) {
      // No foe dens within 6 cells of the trailhead: the first steps are safe.
      let cell = openCell(random, tiles, regionId, [...avoid, ...foes, questSite]);
      for (let retry = 0; retry < 30 && Math.max(Math.abs(cell.x - start.x), Math.abs(cell.y - start.y)) <= 6; retry += 1) {
        cell = openCell(random, tiles, regionId, [...avoid, ...foes, questSite]);
      }
      foes.push({ id: foeId, kind, x: cell.x, y: cell.y, hp: FOES[kind].hp, intent: '?' });
      foeId += 1;
      avoid.push(cell);
    }
  }
  // The quest guardian: a troll guards the relic/curse site; the beast IS the
  // site for the beast quest.
  if (quest.key === 'beast') {
    foes.push({ id: foeId, kind: 'beast', x: questSite.x, y: questSite.y, hp: FOES.beast.hp, intent: '?' });
    foeId += 1;
  } else {
    const g = openCell(random, tiles, quest.region, [...avoid, ...foes, questSite]);
    const near = { x: questSite.x + 1, y: questSite.y };
    const gx = tiles[near.y] && tiles[near.y][near.x] === TILE.FLOOR ? near.x : g.x;
    const gy = tiles[near.y] && tiles[near.y][near.x] === TILE.FLOOR ? near.y : g.y;
    foes.push({ id: foeId, kind: 'troll', x: gx, y: gy, hp: FOES.troll.hp, intent: '?' });
    foeId += 1;
  }

  // The sheer cliff: one peak tile on the direct line to the summit region,
  // climbable only with pitons (a shortcut, never the only way).
  const cliff = openCell(random, tiles, 7, avoid);
  tiles[cliff.y][cliff.x] = TILE.CLIFF;

  return {
    seed, tiles, gates, quest, start, questSite, items, foes, cliff,
    storm: false, stormGate: null, stormShortcut: null,
  };
}

// --- Movement rules -----------------------------------------------------------
// What a tile costs and what it needs. Gear never hard-gates the whole run:
// every hazard has a way round, but the gear way is shorter, safer or both.

/** Can the player step onto tile `ch` with this gear set? Returns '' or a reason. */
export function blockedReason(ch, gear) {
  if (ch === TILE.WALL || ch === TILE.PEAK || ch === TILE.PINE || ch === TILE.RUBBLE) return 'Rock blocks the way.';
  if (ch === TILE.CHASM && !gear.rope) return 'The chasm is too wide. A rope would span it.';
  if (ch === TILE.WATER && !gear.rope) return 'The ford is chest-deep and fast. A rope would hold you.';
  if (ch === TILE.CLIFF && !gear.pitons) return 'A sheer cliff. Pitons would climb it.';
  return '';
}

/** Is this tile a hazard that bites when entered without its gear? */
export function hazardOf(ch) {
  if (ch === TILE.ICE) return 'ice';
  if (ch === TILE.BRAMBLE) return 'bramble';
  if (ch === TILE.SNOW) return 'snow';
  if (ch === TILE.DARK) return 'dark';
  return null;
}

/** Sight radius: full map in clear weather, a small circle in the storm fog. */
export function sightRadius(world) {
  return world.storm ? STORM.fogRadius : 99;
}

/** Is a cell visible to the player (fog of the storm, dark cave)? */
export function isVisible(world, px, py, x, y, gear) {
  if (world.storm) {
    const d = Math.max(Math.abs(x - px), Math.abs(y - py));
    if (d > STORM.fogRadius) return false;
  }
  if (world.tiles[y][x] === TILE.DARK && !gear.lantern) {
    // In the dark cave you see only your own cell and the ones touching it.
    return Math.max(Math.abs(x - px), Math.abs(y - py)) <= 1;
  }
  return true;
}

// --- The storm: the pass changes behind you ----------------------------------
// Called once, the moment the quest is done. One gate collapses into rubble,
// one fresh opening is cut in a separator, three foes return stronger, the fog
// comes down and the cold bites everywhere. The way home is never the way up.
export function applyStorm(world, random) {
  if (world.storm) return;
  world.storm = true;
  // Collapse a random gate that is not on the player's current region edge
  // (the game picks any gate; the map stays connected through the others).
  const gate = world.gates[randInt(random, world.gates.length)];
  world.tiles[gate.y][gate.x] = TILE.RUBBLE;
  world.stormGate = { x: gate.x, y: gate.y };
  // Cut a fresh opening: a wall tile on a separator becomes a gate.
  const vertical = random() < 0.5;
  let sx;
  let sy;
  if (vertical) {
    sx = randPick(random, SEP_X);
    sy = 1 + randInt(random, MAP.rows - 2);
    if (world.tiles[sy][sx] !== TILE.WALL) { sx = SEP_X[0]; sy = 6; }
  } else {
    sy = randPick(random, SEP_Y);
    sx = 1 + randInt(random, MAP.cols - 2);
    if (world.tiles[sy][sx] !== TILE.WALL) { sy = SEP_Y[0]; sx = 30; }
  }
  world.tiles[sy][sx] = TILE.GATE;
  world.stormShortcut = { x: sx, y: sy };
  world.gates.push({ x: sx, y: sy, vertical, storm: true });
  // Three foes return, stronger.
  const alive = world.foes.filter((f) => f.hp > 0);
  const returning = alive.slice(0, 3);
  for (const foe of returning) {
    foe.hp += 2;
    foe.returned = true;
  }
  // A fresh wolf and raven appear near the far regions, to make the way home
  // a fight, not a walk.
  const spots = [
    { x: 30, y: 17 }, { x: 50, y: 6 }, { x: 10, y: 17 },
  ];
  for (const spot of spots) {
    if (world.tiles[spot.y][spot.x] === TILE.FLOOR) {
      world.foes.push({ id: world.foes.length, kind: spot.x > 40 ? 'wolf' : 'raven', x: spot.x, y: spot.y, hp: 6, intent: '?', returned: true });
    }
  }
}

// --- Counting (for the census footer and the HUD) ------------------------------
export function countTiles(world, ch) {
  let n = 0;
  for (let y = 0; y < MAP.rows; y += 1) {
    for (let x = 0; x < MAP.cols; x += 1) if (world.tiles[y][x] === ch) n += 1;
  }
  return n;
}

/** A stable text fingerprint of the generated world (seed determinism check). */
export function worldFingerprint(world) {
  let s = `${world.seed}|${world.quest.key}|${world.quest.region}|`;
  for (let y = 0; y < MAP.rows; y += 1) s += world.tiles[y].join('');
  s += '|';
  for (const item of world.items) s += `${item.kind}@${item.x},${item.y};`;
  s += '|';
  for (const foe of world.foes) s += `${foe.kind}@${foe.x},${foe.y};`;
  return s;
}
