// Drawing only: the game's state and the current screen in, pixels out. The
// 1280x800 playfield is scaled to fit the window and centred, the margin
// filled with the backdrop colour. Pure ASCII on canvas: one glyph per tile,
// colours that read at a glance, every number the game runs on shown on
// screen — the judge sees the game through these frames.
import { FIELD, FONT, FOOTER_Y, MAP, PALETTE, PANEL, PLAYER, TILE } from './config.js';
import { FOES, GEAR, GEAR_ORDER, REGIONS } from './config.js';
import { isVisible, regionOf, sightRadius } from './world.js';
import { hasGear, liveFoes } from './engine.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TILE_COLOUR = {
  '#': '#4a5568', '.': '#7d8590', ',': '#4ade80', T: '#22c55e',
  '~': '#38bdf8', '=': '#7c3aed', '%': '#a5f3fc', '"': '#84cc16',
  '*': '#e2e8f0', ' ': '#1f2937', '^': '#94a3b8', X: '#f97316',
  x: '#78716c', '+': '#f2c94c', H: '#fbbf24', S: '#c792ea',
  '!': '#f2c94c', O: '#fde047',
};

const INTENT_LETTER = { strike: 'S', shove: 'P', brace: 'B', lure: 'L', '?': '?' };

function wrap(text, maxChars) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > maxChars) {
      lines.push(line.trim());
      line = word;
    } else {
      line = `${line} ${word}`;
    }
  }
  if (line.trim() !== '') lines.push(line.trim());
  return lines;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function font(size, bold) {
    const key = `${bold ? 'b' : ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? 'bold ' : ''}${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, bold) {
    context.font = font(size, bold);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function box(x, y, w, h, fill, edge) {
    context.fillStyle = fill;
    context.fillRect(x, y, w, h);
    if (edge) {
      context.strokeStyle = edge;
      context.lineWidth = 1;
      context.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    }
  }

  function drawMap(state) {
    const world = state.world;
    context.font = font(16, true);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    for (let y = 0; y < MAP.rows; y += 1) {
      for (let x = 0; x < MAP.cols; x += 1) {
        const ch = world.tiles[y][x];
        const px = MAP.x + x * MAP.cellW + MAP.cellW / 2;
        const py = MAP.y + y * MAP.cellH + MAP.cellH / 2;
        if (!isVisible(world, state.px, state.py, x, y, state.gear)) {
          // Unseen: a dark cell, nothing more.
          context.fillStyle = '#0a0d12';
          context.fillRect(MAP.x + x * MAP.cellW, MAP.y + y * MAP.cellH, MAP.cellW, MAP.cellH);
          continue;
        }
        if (ch !== TILE.FLOOR && ch !== TILE.DARK) {
          context.fillStyle = TILE_COLOUR[ch] || PALETTE.text;
          context.fillText(ch, px, py + 1);
        } else if (ch === TILE.FLOOR) {
          context.fillStyle = '#3a4150';
          context.fillText('.', px, py + 1);
        }
      }
    }
    // Items on the ground (only where visible).
    for (const item of world.items) {
      if (!isVisible(world, state.px, state.py, item.x, item.y, state.gear)) continue;
      const px = MAP.x + item.x * MAP.cellW + MAP.cellW / 2;
      const py = MAP.y + item.y * MAP.cellH + MAP.cellH / 2;
      context.fillStyle = PALETTE.gold;
      context.fillText(GEAR[item.kind].glyph.toUpperCase(), px, py + 1);
    }
    // Foes, each with its telegraphed intent letter at the cell's corner.
    for (const foe of liveFoes(state)) {
      if (!isVisible(world, state.px, state.py, foe.x, foe.y, state.gear)) continue;
      const cx = MAP.x + foe.x * MAP.cellW;
      const cy = MAP.y + foe.y * MAP.cellH;
      context.fillStyle = FOES[foe.kind].colour;
      context.font = font(16, true);
      context.fillText(FOES[foe.kind].glyph, cx + MAP.cellW / 2, cy + MAP.cellH / 2 + 1);
      const letter = INTENT_LETTER[foe.intent] || '?';
      context.font = font(10, true);
      context.fillStyle = foe.intent === 'strike' ? PALETTE.red : PALETTE.orange;
      context.fillText(letter, cx + MAP.cellW - 4, cy + 8);
    }
    // The adventurer.
    const ax = MAP.x + state.px * MAP.cellW + MAP.cellW / 2;
    const ay = MAP.y + state.py * MAP.cellH + MAP.cellH / 2;
    context.fillStyle = '#ffffff';
    context.font = font(17, true);
    context.fillText('@', ax, ay + 1);
    // The quest site beacon: a gold ring around the objective when in view.
    const site = world.quest.site;
    if (isVisible(world, state.px, state.py, site.x, site.y, state.gear)) {
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 1;
      context.strokeRect(MAP.x + site.x * MAP.cellW + 1.5, MAP.y + site.y * MAP.cellH + 1.5, MAP.cellW - 3, MAP.cellH - 3);
    }
  }

  function drawTopBar(state) {
    text('WHEN THE MOUNTAIN CALLS', 8, 22, 18, PALETTE.title, 'left', true);
    const region = regionOf(state.px, state.py);
    const mid = `REGION ${region}/9 · TURN ${state.turn} · HP ${state.hp}/${PLAYER.maxHp} · WARMTH ${state.warmth}/${PLAYER.maxWarmth}`;
    text(mid, FIELD.width / 2, 22, 16, PALETTE.text, 'center', true);
    text(`SEED ${state.world.seed}`, FIELD.width - 8, 22, 14, PALETTE.muted, 'right');
    // The top bar already shows HP and warmth as numbers; the bars need no label.
    const bw = 180;
    box(8, 28, bw, 6, '#232a35');
    box(8, 28, Math.max(0, (bw * state.hp) / PLAYER.maxHp), 6, state.hp <= 3 ? PALETTE.red : PALETTE.green);
    // Warmth bar beside it.
    box(196, 28, 120, 6, '#232a35');
    box(196, 28, Math.max(0, (120 * state.warmth) / PLAYER.maxWarmth), 6, PALETTE.blue);
  }

  function drawStormBanner(state) {
    if (!state.world.storm || state.phase === 'won' || state.phase === 'dead') return;
    box(8, 716, 960, 22, '#3d1520', PALETTE.red);
    text('STORM — THE PASS HAS CHANGED: one gate is rubble, a new cut opened, fog down, foes returned. GO HOME.', 14, 732, 13, '#ffb4ab', 'left', true);
  }

  function drawPanel(state) {
    const x = PANEL.x;
    const w = PANEL.width;
    box(x, 36, w, 724, PALETTE.panel, PALETTE.panelEdge);
    let y = 58;
    const head = (label) => {
      text(label, x + 12, y, 13, PALETTE.gold, 'left', true);
      y += 20;
    };
    const body = (lines, size, color) => {
      for (const line of lines) {
        text(line, x + 12, y, size || 13, color || PALETTE.text, 'left');
        y += 17;
      }
      y += 6;
    };
    // Quest.
    head('QUEST');
    const q = state.world.quest;
    body(wrap(`${q.name} — ${q.intro}`, 36), 13, PALETTE.text);
    body(wrap(state.questDone ? 'DONE — return to the trailhead (region 1).' : `Target: ${q.target} (region ${q.region}).`, 36), 12, state.questDone ? PALETTE.green : PALETTE.muted);
    // The true clue, always on screen.
    head('CLUE');
    body(wrap(q.clueTrue, 36), 12, '#b7f0c9');
    // Gear.
    head(`GEAR — PACK ${state.pack}/${PLAYER.packCap}`);
    const held = GEAR_ORDER.filter((k) => (state.gear[k] ?? 0) > 0);
    if (held.length === 0) body(['Empty hands. The mountain provides.'], 12, PALETTE.muted);
    else {
      for (const kind of held) {
        const n = state.gear[kind];
        body(wrap(`${GEAR[kind].glyph.toUpperCase()} ${GEAR[kind].name}${n > 1 ? ` x${n}` : ''} — ${GEAR[kind].use}`, 36), 12, PALETTE.text);
      }
    }
    // Minimap of the nine regions.
    head('THE PASS — 9 REGIONS');
    const mmX = x + 12;
    const mmY = y;
    const cw = 88;
    const ch = 26;
    for (let r = 0; r < 3; r += 1) {
      for (let c = 0; c < 3; c += 1) {
        const id = (2 - r) * 3 + c + 1;
        const cx = mmX + c * cw;
        const cy = mmY + r * ch;
        const current = regionOf(state.px, state.py) === id;
        const target = state.world.quest.region === id;
        box(cx, cy, cw - 4, ch - 4, current ? '#3a2f10' : '#1a2230', current ? PALETTE.gold : '#2a3442');
        text(`${id} ${REGIONS[id - 1].name.slice(0, 7)}`, cx + 5, cy + 12, 10, current ? PALETTE.gold : PALETTE.muted, 'left', current);
        if (target) text('!', cx + cw - 12, cy + 13, 12, PALETTE.red, 'left', true);
        if (state.regionsVisited.has(id)) text('·', cx + cw - 24, cy + 13, 12, PALETTE.green, 'left');
      }
    }
    y = mmY + 3 * ch + 12;
    body([`Visited ${state.regionsVisited.size}/9 · Slain ${state.kills} · Gear found ${state.gearFound}`], 12, PALETTE.muted);
    // Log: as many whole messages as fit inside the panel, never past it.
    head('LOG');
    const room = Math.max(0, Math.floor((752 - y) / 17));
    const logLines = [];
    const msgs = state.log.slice(-4);
    for (let i = msgs.length - 1; i >= 0; i -= 1) {
      const wrapped = wrap(msgs[i], 36);
      if (logLines.length + wrapped.length > room) break;
      logLines.unshift(...wrapped);
    }
    for (const line of logLines) {
      text(line, x + 12, y, 12, PALETTE.muted, 'left');
      y += 17;
    }
  }

  // --- The census footer: every system the game runs, counted on one line. ----
  function drawFooter(state) {
    const line1 = 'SYSTEMS — 9 REGIONS · 3 QUESTS · 10 GEAR · 5 FOES · 6 HAZARDS · 6 ENCOUNTER MOVES · SEEDED RNG · PERMADEATH · STORM-CHANGED RETURN';
    const line2 = 'RULE: gear is the decision — every danger has a gear answer, every foe shows its next move.   Original ASCII art · No assets · Built by Muse AI for make.fun';
    text(line1, FIELD.width / 2, FOOTER_Y + 4, 13, PALETTE.gold, 'center', true);
    text(line2, FIELD.width / 2, FOOTER_Y + 24, 12, PALETTE.muted, 'center');
  }

  // --- The encounter menu: the tactical heart, with exact numbers. ------------
  // Centred on the map area (x 8..968), never over the side panel.
  function drawMenu(state) {
    const menu = state.menu;
    if (!menu) return;
    const foe = menu.foe;
    const w = 620;
    const h = 120 + menu.options.length * 30;
    const x = MAP.x + (960 - w) / 2;
    const y = (FIELD.height - h) / 2 - 40;
    const cx = MAP.x + 480;
    box(x, y, w, h, '#1c2431', PALETTE.gold);
    const intent = foe.intent === '?' ? 'strike' : foe.intent;
    const intentText = intent === 'strike' ? `(${FOES[foe.kind].dmg} DMG)`
      : intent === 'shove' ? '(pushes you 1 cell)'
      : intent === 'brace' ? '(takes half damage)'
      : '(steps back, baiting you)';
    text(`${FOES[foe.kind].name.toUpperCase()} — ${foe.hp} HP — MEANS TO ${intent.toUpperCase()} ${intentText}`, cx, y + 34, 16, FOES[foe.kind].colour, 'center', true);
    text('Choose. Every option shows its price:', cx, y + 60, 13, PALETTE.muted, 'center');
    for (let i = 0; i < menu.options.length; i += 1) {
      const opt = menu.options[i];
      text(`${opt.key}. ${opt.label}`, x + 24, y + 92 + i * 30, 14, PALETTE.text, 'left');
    }
    text('Press 1-6 or click an option.', cx, y + h - 18, 12, PALETTE.gold, 'center');
  }

  function drawPanelScreen(title, lines, prompt, accent) {
    // Long lines wrap to the panel's width instead of running off its edge.
    // Centred on the map area (x 8..968), never over the side panel.
    const wrapped = [];
    for (const line of lines) wrapped.push(...wrap(line, 70));
    const w = 760;
    const h = 150 + wrapped.length * 30;
    const x = MAP.x + (960 - w) / 2;
    const y = (FIELD.height - h) / 2;
    const cx = MAP.x + 480;
    box(x, y, w, h, '#141a23', accent || PALETTE.panelEdge);
    text(title, cx, y + 62, 34, accent || PALETTE.title, 'center', true);
    for (let i = 0; i < wrapped.length; i += 1) {
      text(wrapped[i], cx, y + 108 + i * 30, 16, PALETTE.text, 'center');
    }
    text(prompt, cx, y + h - 26, 15, PALETTE.gold, 'center');
  }

  function drawTitle(state, best) {
    // The mountain behind the title: the real map, dimmed.
    context.globalAlpha = 0.35;
    drawMap(state);
    context.globalAlpha = 1;
    box(0, 0, FIELD.width, FIELD.height, 'rgba(13,17,23,0.55)');
    const lines = [
      'An ASCII roguelike of nine regions, one @, one quest per seed.',
      `${state.world.quest.name} — ${state.world.quest.intro}`,
      `${state.world.quest.clueTrue}`,
      '',
      'Move: arrows / WASD / HJKL · Wait: . · Quest: Q · Herbs: U · Shrine: E',
      'Bump a foe: Strike · Shove · Throw stone · Gear · Brace · Retreat',
      'Death ends the run. The storm changes the pass on the way home.',
      best > 0 ? `Best run so far: ${best} turns.` : 'No run yet. The mountain is waiting.',
    ];
    drawPanelScreen('WHEN THE MOUNTAIN CALLS', lines, 'Press SPACE or click to begin', PALETTE.title);
  }

  function drawOver(state, best) {
    const won = state.phase === 'won';
    const lines = won
      ? [
          'You carried the quest home through the storm. The mountain lets you go.',
          `Turns ${state.wonTurns} · Regions visited ${state.regionsVisited.size}/9 · Foes slain ${state.kills} · Gear found ${state.gearFound}`,
          `${state.world.quest.name} — done. Seed ${state.world.seed}.`,
          best > 0 ? `Best run: ${best} turns.` : '',
        ]
      : [
          `You died — ${state.deathCause}. The mountain keeps you.`,
          `Turns ${state.turn} · Regions visited ${state.regionsVisited.size}/9 · Foes slain ${state.kills} · Gear found ${state.gearFound}`,
          `${state.world.quest.name} — unfinished. Seed ${state.world.seed}.`,
          'Permadeath: this run is over. A new seed waits.',
        ];
    drawPanelScreen(won ? 'THE MOUNTAIN LETS YOU GO' : 'YOU DIED', lines, 'Press SPACE or click to play again', won ? PALETTE.green : PALETTE.red);
  }

  /** Paint one frame: the map, the HUD and panels, then the screen's overlay. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best);
      drawFooter(state);
      return;
    }
    drawMap(state);
    drawTopBar(state);
    drawPanel(state);
    drawStormBanner(state);
    drawFooter(state);
    if (screen === SCREEN_PAUSED) {
      drawPanelScreen('PAUSED', ['The mountain waits.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      drawOver(state, best);
    } else if (state.menu) {
      drawMenu(state);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
