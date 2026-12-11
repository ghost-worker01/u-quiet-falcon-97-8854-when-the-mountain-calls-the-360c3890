// When the Mountain Calls — every tuning number, colour and definition in one place.
// The playfield is a fixed 1280x800 logical area; the renderer scales it to the window, so
// no rule below depends on the screen size. All art is original ASCII drawn on canvas.
export const FIELD = { width: 1280, height: 800 };

// The ASCII map: 60 columns x 34 rows of cells, each 16x20 px, at the left of the screen.
export const MAP = { cols: 60, rows: 34, cellW: 16, cellH: 20, x: 8, y: 36 };
// The side panel (quest, clue, gear, minimap, log) and the top bar / census footer.
export const PANEL = { x: 976, width: 296 };
export const FOOTER_Y = 768;

export const PLAYER = {
  maxHp: 16,
  maxWarmth: 10,
  /** Bare-handed strike damage; the Iron Axe raises it. */
  strike: 3,
  axeStrike: 5,
  /** Steps of deep snow / cold ticks the player can endure. */
  packCap: 8,
};

// --- Tiles -----------------------------------------------------------------
// One character per tile, drawn in the tile's colour. The map reads at a glance:
// walls are dark rock, trails are pale, hazards are bright and distinct.
export const TILE = {
  WALL: '#', FLOOR: '.', MEADOW: ',', PINE: 'T', WATER: '~', CHASM: '=',
  ICE: '%', BRAMBLE: '"', SNOW: '*', DARK: ' ', PEAK: '^', CLIFF: 'X',
  RUBBLE: 'x', GATE: '+', CABIN: 'H', SHRINE: 'S', QUEST: '!', RELIC: 'O',
};

// --- The nine regions -------------------------------------------------------
// A 3x3 grid of regions; each is 20 wide x 11 tall with a 1-cell wall border
// between neighbours, pierced by one seeded gate per shared edge. Region 1 is
// the start (south-west); the quest site is always one of the far regions.
export const REGIONS = [
  { id: 1, name: 'LOW MEADOWS', theme: 'meadow', blurb: 'The trailhead. Grass, pines, a last warm cabin.' },
  { id: 2, name: 'PINEWOOD', theme: 'pine', blurb: 'Tall pines. Ravens watch from the branches.' },
  { id: 3, name: 'RIVER FORD', theme: 'river', blurb: 'Cold water. The ford is chest-deep without a rope.' },
  { id: 4, name: 'OLD SHRINE', theme: 'shrine', blurb: 'A stone shrine. Travellers leave clues here.' },
  { id: 5, name: 'ICEFALL', theme: 'ice', blurb: 'Frozen falls. Every step slides without crampons.' },
  { id: 6, name: 'THE CHASM', theme: 'chasm', blurb: 'A black cut in the mountain. Rope or a long way round.' },
  { id: 7, name: 'HIGH CRAGS', theme: 'crags', blurb: 'Wind, snow and loose rock. The cold bites here.' },
  { id: 8, name: 'SUMMIT SHRINE', theme: 'summit', blurb: 'The high shrine. The mountain listens here.' },
  { id: 9, name: 'WIND GAP', theme: 'gap', blurb: 'The gap to the far side. Brambles choke the path.' },
];
// Region block geometry: region (col,row) occupies cols [col*20, col*20+20),
// rows [row*11, row*11+11). Region id = row*3+col+1, so 1 is bottom-left.
export const REGION_W = 20;
export const REGION_H = 11;

// --- Quests -----------------------------------------------------------------
export const QUESTS = {
  relic: {
    key: 'relic',
    name: 'RECOVER THE RELIC',
    verb: 'Take the Sun Relic',
    target: 'the Sun Relic',
    intro: 'The Sun Relic was lost in the high pass. Bring it home.',
  },
  curse: {
    key: 'curse',
    name: 'BREAK THE CURSE',
    verb: 'Break the curse',
    target: 'the Cursed Stone',
    intro: 'A curse stone hums in the pass. Break it and the road opens.',
  },
  beast: {
    key: 'beast',
    name: 'DRIVE OUT THE BEAST',
    verb: 'Drive out the beast',
    target: 'the Grey Beast',
    intro: 'The Grey Beast dens in the pass. Drive it out or die trying.',
  },
};

// --- Gear -------------------------------------------------------------------
// Ten gear kinds. Each one is a verb: it opens one danger and changes one
// encounter option. Stones and herbs stack; everything else is one slot.
export const GEAR = {
  rope: { name: 'Rope', glyph: 'r', use: 'Cross chasms. Trip foes.' },
  crampons: { name: 'Crampons', glyph: 'c', use: 'No slip on ice.' },
  lantern: { name: 'Lantern', glyph: 'l', use: 'See in dark. Burns wisps.' },
  torch: { name: 'Torch', glyph: 't', use: 'Burns brambles. Scares foes.' },
  pitons: { name: 'Pitons', glyph: 'p', use: 'Climb cliffs.' },
  snowshoes: { name: 'Snowshoes', glyph: 's', use: 'Snow costs 1 turn.' },
  axe: { name: 'Iron Axe', glyph: 'a', use: 'Strike deals 5, not 3.' },
  shield: { name: 'Shield', glyph: 'd', use: 'Block 2 dmg per hit.' },
  herbs: { name: 'Herbs', glyph: 'h', use: 'Heal 5 HP.' },
  stones: { name: 'Stones', glyph: 'o', use: 'Throw: foe skips a turn.' },
};
export const GEAR_ORDER = ['rope', 'crampons', 'lantern', 'torch', 'pitons', 'snowshoes', 'axe', 'shield', 'herbs', 'stones'];

// --- Foes -------------------------------------------------------------------
// Five foes. Each telegraphs its next move, so every fight is a readable
// choice, never a surprise: STRIKE (damage shown), SHOVE (toward a hazard),
// BRACE (takes half next turn), LURE (steps toward a thrown stone).
export const FOES = {
  raven: { name: 'Raven', glyph: 'r', hp: 3, dmg: 1, speed: 2, xp: 1, colour: '#9aa7ff' },
  wolf: { name: 'Wolf', glyph: 'w', hp: 6, dmg: 2, speed: 1, xp: 2, colour: '#c9a06a' },
  troll: { name: 'Rock Troll', glyph: 't', hp: 10, dmg: 3, speed: 1, xp: 3, colour: '#8d99ae' },
  wisp: { name: 'Wisp', glyph: 's', hp: 4, dmg: 2, speed: 1, xp: 2, colour: '#7fe7d2' },
  beast: { name: 'Grey Beast', glyph: 'B', hp: 12, dmg: 3, speed: 1, xp: 0, colour: '#e5534b' },
};
export const FOE_ORDER = ['raven', 'wolf', 'troll', 'wisp', 'beast'];

// --- Hazards ----------------------------------------------------------------
// What each hazard costs when crossed without its gear, in HP or turns.
export const HAZARD = {
  chasm: { need: 'rope', blocked: 'The chasm is too wide. A rope would span it.' },
  water: { need: 'rope', blocked: 'The ford is chest-deep and fast. A rope would hold you.' },
  ice: { need: 'crampons', slip: 'You slide on the ice!' },
  bramble: { need: 'torch', dmg: 2, blocked: null },
  snow: { need: 'snowshoes', turns: 2 },
  cliff: { need: 'pitons', blocked: 'A sheer cliff. Pitons would climb it.' },
  dark: { need: 'lantern', blind: 'Too dark to see. A lantern would help.' },
};

// --- The storm (the changed return) -----------------------------------------
// When the quest is done, the pass changes behind you: the storm closes one
// gate with rubble, opens a cliff shortcut, fog shrinks sight, foes return
// stronger and the cold bites everywhere, not just above the snowline.
export const STORM = {
  fogRadius: 9,
  foeBonusHp: 2,
  foeBonusDmg: 1,
  coldEveryTurns: 14,
};

// Cold: above the snowline (regions 5-9) warmth falls 1 per N turns; at 0
// warmth the player loses 1 HP per M turns. A cabin or a torch restores it.
export const COLD = { aboveSnowlineEvery: 20, stormEvery: 14, hpEvery: 10 };

export const PALETTE = {
  backdrop: '#0d1117',
  panel: '#161d27',
  panelEdge: '#2a3442',
  text: '#e8ecf1',
  muted: '#8b93a3',
  dim: '#5a6270',
  gold: '#f2c94c',
  red: '#e5534b',
  green: '#4ade80',
  blue: '#6cb6ff',
  purple: '#c792ea',
  orange: '#f0883e',
  snow: '#dbe7f3',
  title: '#f2c94c',
};

export const FONT = '"Courier New", ui-monospace, Menlo, Consolas, monospace';

/** Where the best run (most turns survived / won) is kept between visits. */
export const BEST_KEY = 'when-the-mountain-calls.best';
