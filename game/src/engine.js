// When the Mountain Calls — the turn engine.
// One keyboard turn per step: the player acts, then every foe acts on its
// telegraphed intent. No hidden dice in a fight: the damage numbers, the
// foe's next move and every option's cost are shown before you choose.
// This file has no DOM in it, so a headless test can play the whole game.
import { COLD, FOES, GEAR, HAZARD, MAP, PALETTE, PLAYER, STORM, TILE } from './config.js';
import { blockedReason, countTiles, isVisible, regionOf, applyStorm } from './world.js';
import { randInt } from './random.js';

export const PHASE_OUT = 'out';
export const PHASE_RETURN = 'return';
export const PHASE_WON = 'won';
export const PHASE_DEAD = 'dead';

/** A fresh run on a generated world. The engine keeps the world's RNG stream. */
export function createGame(world, random) {
  const state = {
    world, random,
    px: world.start.x, py: world.start.y,
    hp: PLAYER.maxHp, warmth: PLAYER.maxWarmth,
    turn: 0, phase: PHASE_OUT,
    gear: {}, pack: 0,
    kills: 0, gearFound: 0, regionsVisited: new Set([1]),
    questDone: false, questChannel: 0, relicTaken: false,
    braced: false, menu: null, log: [],
    coldTick: 0, hurtTick: 0,
    deathCause: '', wonTurns: 0,
    foeKills: {},
  };
  state.gear.stones = 3;
  state.pack = 1;
  log(state, `Seed ${world.seed} — ${world.quest.name}.`);
  log(state, world.quest.clueTrue);
  log(state, 'The pass waits. Move with arrows / HJKL. Bump a foe to fight.');
  return state;
}

export function log(state, message) {
  state.log.push(message);
  if (state.log.length > 40) state.log.shift();
}

export function hasGear(state, kind) {
  return (state.gear[kind] ?? 0) > 0;
}

export function strikeDamage(state) {
  return hasGear(state, 'axe') ? PLAYER.axeStrike : PLAYER.strike;
}

/** Foes alive right now. */
export function liveFoes(state) {
  return state.world.foes.filter((f) => f.hp > 0);
}

export function foeAt(state, x, y) {
  return liveFoes(state).find((f) => f.x === x && f.y === y) ?? null;
}

function itemAt(state, x, y) {
  return state.world.items.find((it) => it.x === x && it.y === y) ?? null;
}

/** The player's pack: 8 slots, stones and herbs stack into one slot each. */
function packRoom(state, kind) {
  if (kind === 'stones' || kind === 'herbs') return state.pack <= PLAYER.packCap;
  return state.pack < PLAYER.packCap;
}

function takeItem(state, item) {
  if (!packRoom(state, item.kind)) {
    log(state, `Pack full (8). Leave the ${GEAR[item.kind].name} or drop something.`);
    return;
  }
  const held = state.gear[item.kind] ?? 0;
  if (item.kind !== 'stones' && item.kind !== 'herbs' && held > 0) {
    log(state, `Already carry ${GEAR[item.kind].name}.`);
    return;
  }
  state.gear[item.kind] = held + item.count;
  if (held === 0) state.pack += 1;
  state.gearFound += 1;
  state.world.items.splice(state.world.items.indexOf(item), 1);
  log(state, `Picked up ${GEAR[item.kind].name} — ${GEAR[item.kind].use}`);
}

// --- The encounter menu ------------------------------------------------------
// Bumping a foe opens a real choice, with exact numbers. The menu pauses the
// world: nothing moves until you pick. Options:
//   1 Strike — weapon damage now; the foe answers with its shown intent.
//   2 Shove — push the foe one cell; into a hazard or wall it takes 4.
//   3 Throw stone — 1 stone: the foe is lured and skips its next turn.
//   4 Gear — what you carry decides: torch scares wolf/wisp, rope trips any
//             foe, lantern burns a wisp, herbs heal you 5 (the foe still hits).
//   5 Brace — the foe's next hit on you is halved; you catch your breath (+1 HP).
//   6 Retreat — step back the way you came; the foe does not strike.
export function openMenu(state, foe) {
  const options = [];
  const dmg = strikeDamage(state);
  const foeNext = foe.intent === '?' ? 'strike' : foe.intent;
  const reply = foeNext === 'strike' ? `${FOES[foe.kind].dmg} dmg back`
    : foeNext === 'shove' ? 'shoves you 1 cell'
    : foeNext === 'brace' ? 'braces (takes half)'
    : 'lures you closer';
  options.push({ key: '1', id: 'strike', label: `Strike — ${dmg} dmg. Foe: ${reply}.` });
  options.push({ key: '2', id: 'shove', label: 'Shove — push foe 1 cell. Into hazard/wall: +4 dmg, no reply.' });
  if (hasGear(state, 'stones')) {
    options.push({ key: '3', id: 'stone', label: `Throw stone — 1 stone (${state.gear.stones} left). Foe skips its next turn.` });
  }
  if (hasGear(state, 'torch') && (foe.kind === 'wolf' || foe.kind === 'wisp')) {
    options.push({ key: '4', id: 'torch', label: 'Torch — scare it off. It flees 3 cells, no reply.' });
  } else if (hasGear(state, 'rope') && !foe.tripped) {
    // A foe learns: the rope trips it once, then it watches its feet.
    options.push({ key: '4', id: 'rope', label: 'Rope — trip it. It falls and skips its next turn. (Once per foe.)' });
  } else if (hasGear(state, 'lantern') && foe.kind === 'wisp') {
    options.push({ key: '4', id: 'lantern', label: 'Lantern — light burns the wisp for 3 dmg.' });
  }
  if (hasGear(state, 'herbs')) {
    options.push({ key: '5', id: 'herbs', label: `Herbs — heal 5 HP (${state.gear.herbs} left). The foe still hits.` });
  } else {
    options.push({ key: '5', id: 'brace', label: 'Brace — next hit on you halved. Catch breath: +1 HP.' });
  }
  options.push({ key: '6', id: 'retreat', label: 'Retreat — step back. The foe does not strike.' });
  state.menu = { foe, options };
  log(state, `${FOES[foe.kind].name} blocks the way! It means to ${foeNext.toUpperCase()} — ${reply}. Choose:`);
  return state.menu;
}

function killFoe(state, foe) {
  foe.hp = 0;
  state.kills += 1;
  state.foeKills[foe.kind] = (state.foeKills[foe.kind] ?? 0) + 1;
  log(state, `${FOES[foe.kind].name} falls. (${state.kills} slain)`);
}

function hurtPlayer(state, amount, cause) {
  let dmg = amount;
  if (state.braced) { dmg = Math.max(0, Math.ceil(dmg / 2)); state.braced = false; }
  if (hasGear(state, 'shield')) dmg = Math.max(0, dmg - 2);
  state.hp -= dmg;
  if (dmg > 0) log(state, `${cause} — ${dmg} dmg. HP ${Math.max(0, state.hp)}/${PLAYER.maxHp}.`);
  if (state.hp <= 0) {
    state.hp = 0;
    state.phase = PHASE_DEAD;
    state.deathCause = cause;
    log(state, `You die. ${cause}. The mountain keeps you.`);
  }
}

/** Resolve one menu choice. Returns true when the choice spent the turn. */
export function chooseMenu(state, optionId) {
  const menu = state.menu;
  if (!menu) return false;
  const foe = menu.foe;
  state.menu = null;
  if (foe.hp <= 0) return false;

  if (optionId === 'strike') {
    let dmg = strikeDamage(state);
    if (foe.braced) { dmg = Math.ceil(dmg / 2); foe.braced = false; log(state, 'It was braced — half damage.'); }
    foe.hp -= dmg;
    log(state, `You strike the ${FOES[foe.kind].name} for ${dmg}. (${Math.max(0, foe.hp)} HP left)`);
    if (foe.hp <= 0) { killFoe(state, foe); return true; }
    // The foe answers with its telegraphed intent.
    foeStrike(state, foe);
    return true;
  }
  if (optionId === 'shove') {
    const dx = Math.sign(foe.x - state.px);
    const dy = Math.sign(foe.y - state.py);
    const nx = foe.x + dx;
    const ny = foe.y + dy;
    const ch = state.world.tiles[ny]?.[nx];
    const intoHazard = ch === TILE.CHASM || ch === TILE.WATER || ch === TILE.BRAMBLE || ch === TILE.WALL || ch === TILE.PEAK || ch === TILE.PINE || ch === TILE.RUBBLE || foeAt(state, nx, ny);
    if (intoHazard) {
      foe.hp -= 4;
      log(state, `You shove the ${FOES[foe.kind].name} into the ${ch === TILE.WALL || ch === TILE.PEAK ? 'rock' : ch === TILE.BRAMBLE ? 'brambles' : 'drop'} — 4 dmg!`);
      if (foe.hp <= 0) killFoe(state, foe);
    } else {
      foe.x = nx; foe.y = ny;
      log(state, `You shove the ${FOES[foe.kind].name} back a step.`);
    }
    foe.intent = 'brace';
    return true;
  }
  if (optionId === 'stone') {
    if (!hasGear(state, 'stones')) return false;
    state.gear.stones -= 1;
    if (state.gear.stones === 0) state.pack -= 1;
    foe.distracted = true;
    const dx = Math.sign(foe.x - state.px);
    const dy = Math.sign(foe.y - state.py);
    const nx = foe.x + dx;
    const ny = foe.y + dy;
    if (state.world.tiles[ny]?.[nx] === TILE.FLOOR && !foeAt(state, nx, ny)) { foe.x = nx; foe.y = ny; }
    log(state, 'You throw a stone past it. It turns, distracted, and skips its turn.');
    return true;
  }
  if (optionId === 'torch') {
    for (let i = 0; i < 3; i += 1) {
      const dx = Math.sign(foe.x - state.px);
      const dy = Math.sign(foe.y - state.py);
      const nx = foe.x + dx;
      const ny = foe.y + dy;
      if (state.world.tiles[ny]?.[nx] === TILE.FLOOR && !foeAt(state, nx, ny)) { foe.x = nx; foe.y = ny; }
      else break;
    }
    foe.fled = true;
    foe.torched = true;
    log(state, `The torchlight drives the ${FOES[foe.kind].name} off — it flees!`);
    return true;
  }
  if (optionId === 'rope') {
    foe.distracted = true;
    foe.tripped = true;
    log(state, `You trip the ${FOES[foe.kind].name} with the rope. It falls and skips its turn.`);
    return true;
  }
  if (optionId === 'lantern') {
    foe.hp -= 3;
    log(state, `Lantern light burns the wisp for 3 dmg. (${Math.max(0, foe.hp)} HP left)`);
    if (foe.hp <= 0) killFoe(state, foe);
    return true;
  }
  if (optionId === 'herbs') {
    state.gear.herbs -= 1;
    if (state.gear.herbs === 0) state.pack -= 1;
    state.hp = Math.min(PLAYER.maxHp, state.hp + 5);
    log(state, `You chew herbs. +5 HP (${state.hp}/${PLAYER.maxHp}).`);
    foeStrike(state, foe);
    return true;
  }
  if (optionId === 'brace') {
    state.braced = true;
    state.hp = Math.min(PLAYER.maxHp, state.hp + 1);
    log(state, 'You brace. Next hit on you is halved. +1 HP.');
    foeStrike(state, foe);
    return true;
  }
  if (optionId === 'retreat') {
    const dx = Math.sign(state.px - foe.x);
    const dy = Math.sign(state.py - foe.y);
    const nx = state.px + dx;
    const ny = state.py + dy;
    const ch = state.world.tiles[ny]?.[nx];
    if (ch && blockedReason(ch, state.gear) === '' && !foeAt(state, nx, ny)) {
      state.px = nx; state.py = ny;
      log(state, 'You step back. The foe lets you go.');
    } else {
      log(state, 'No room to retreat — you hold your ground.');
    }
    return true;
  }
  return false;
}

// --- Foe turns ---------------------------------------------------------------
// Each foe acts on the intent it telegraphed last turn, then picks its next
// intent for the turn after — so the player always sees what is coming.

/** The foe's telegraphed attack, executed when it is adjacent. */
function foeStrike(state, foe) {
  if (foe.hp <= 0) return;
  if (foe.distracted) { foe.distracted = false; log(state, `The ${FOES[foe.kind].name} is distracted and does nothing.`); return; }
  if (foe.fled) { foe.fled = false; return; }
  const intent = foe.intent === '?' ? 'strike' : foe.intent;
  if (intent === 'strike') {
    const bonus = state.world.storm && foe.returned ? STORM.foeBonusDmg : 0;
    hurtPlayer(state, FOES[foe.kind].dmg + bonus, `${FOES[foe.kind].name} strikes`);
  } else if (intent === 'shove') {
    const dx = Math.sign(state.px - foe.x);
    const dy = Math.sign(state.py - foe.y);
    const nx = state.px + dx;
    const ny = state.py + dy;
    const ch = state.world.tiles[ny]?.[nx];
    if (ch && blockedReason(ch, state.gear) === '' && !foeAt(state, nx, ny)) {
      state.px = nx; state.py = ny;
      log(state, `The ${FOES[foe.kind].name} shoves you a step back!`);
      const stepped = state.world.tiles[state.py][state.px];
      if (stepped === TILE.BRAMBLE && !hasGear(state, 'torch')) hurtPlayer(state, 2, 'Shoved into brambles');
    } else {
      hurtPlayer(state, 1, `${FOES[foe.kind].name} shoves you against the rock`);
    }
  } else if (intent === 'brace') {
    foe.braced = true;
    log(state, `The ${FOES[foe.kind].name} braces — it will take half damage.`);
  } else if (intent === 'lure') {
    const dx = Math.sign(foe.x - state.px);
    const dy = Math.sign(foe.y - state.py);
    const nx = foe.x + dx;
    const ny = foe.y + dy;
    if (state.world.tiles[ny]?.[nx] === TILE.FLOOR && !foeAt(state, nx, ny)) { foe.x = nx; foe.y = ny; }
    log(state, `The ${FOES[foe.kind].name} steps back, baiting you to follow.`);
  }
}

function pickIntent(state, foe) {
  const r = state.random();
  if (foe.kind === 'raven') return r < 0.4 ? 'strike' : r < 0.8 ? 'lure' : 'brace';
  if (foe.kind === 'wolf') return r < 0.6 ? 'strike' : r < 0.85 ? 'shove' : 'brace';
  if (foe.kind === 'troll') return r < 0.5 ? 'strike' : r < 0.8 ? 'shove' : 'brace';
  if (foe.kind === 'wisp') return r < 0.5 ? 'strike' : r < 0.8 ? 'lure' : 'brace';
  return r < 0.6 ? 'strike' : 'shove';
}

function foeStepToward(state, foe) {
  const dx = Math.sign(state.px - foe.x);
  const dy = Math.sign(state.py - foe.y);
  const options = [];
  if (dx !== 0) options.push([foe.x + dx, foe.y]);
  if (dy !== 0) options.push([foe.x, foe.y + dy]);
  if (dx !== 0 && dy !== 0) options.push([foe.x + dx, foe.y + dy]);
  for (const [nx, ny] of options) {
    const ch = state.world.tiles[ny]?.[nx];
    if (!ch) continue;
    if (blockedReason(ch, {}) !== '') continue;
    if (ch === TILE.CHASM || ch === TILE.WATER) continue;
    if (foeAt(state, nx, ny)) continue;
    if (nx === state.px && ny === state.py) continue;
    foe.x = nx; foe.y = ny;
    return;
  }
}

function foeTurn(state, foe) {
  if (foe.hp <= 0) return;
  if (foe.distracted || foe.fled) { foe.distracted = false; foe.fled = false; foe.intent = pickIntent(state, foe); return; }
  const dist = Math.max(Math.abs(foe.x - state.px), Math.abs(foe.y - state.py));
  // Foes guard their own ground: they chase only when you come close (6
  // cells, 8 for a raven), so every fight is one you chose to walk into.
  const aggro = foe.kind === 'raven' ? 8 : 6;
  if (dist > aggro) { foe.intent = pickIntent(state, foe); return; }
  const steps = FOES[foe.kind].speed;
  for (let i = 0; i < steps; i += 1) {
    const d = Math.max(Math.abs(foe.x - state.px), Math.abs(foe.y - state.py));
    if (d <= 1) break;
    foeStepToward(state, foe);
  }
  const d2 = Math.max(Math.abs(foe.x - state.px), Math.abs(foe.y - state.py));
  if (d2 <= 1) foeStrike(state, foe);
  foe.intent = pickIntent(state, foe);
}

function foesAct(state) {
  for (const foe of liveFoes(state)) {
    foeTurn(state, foe);
    if (state.phase === PHASE_DEAD) return;
  }
}

// --- Player turns ------------------------------------------------------------

function afterStep(state, ch) {
  // Hazards bite on the step in.
  if (ch === TILE.BRAMBLE) {
    if (hasGear(state, 'torch')) {
      state.world.tiles[state.py][state.px] = TILE.FLOOR;
      log(state, 'Your torch burns the brambles away.');
    } else {
      hurtPlayer(state, HAZARD.bramble.dmg, 'Brambles tear at you');
    }
  }
  if (ch === TILE.CABIN) {
    state.warmth = PLAYER.maxWarmth;
    state.hp = Math.min(PLAYER.maxHp, state.hp + 2);
    log(state, 'A cabin: warm fire, dry roof. Warmth restored, +2 HP.');
  }
  const item = itemAt(state, state.px, state.py);
  if (item) takeItem(state, item);
  const region = regionOf(state.px, state.py);
  if (!state.regionsVisited.has(region)) {
    state.regionsVisited.add(region);
    log(state, `You enter ${['', 'LOW MEADOWS', 'PINEWOOD', 'RIVER FORD', 'OLD SHRINE', 'ICEFALL', 'THE CHASM', 'HIGH CRAGS', 'SUMMIT SHRINE', 'WIND GAP'][region]} (region ${region}/9).`);
  }
}

function coldTick(state) {
  const region = regionOf(state.px, state.py);
  const high = region >= 5;
  const base = state.world.storm ? COLD.stormEvery : high ? COLD.aboveSnowlineEvery : 0;
  if (base === 0) return;
  // A carried torch is a small fire: the cold comes half again as slowly.
  const every = hasGear(state, 'torch') ? Math.ceil(base * 1.5) : base;
  state.coldTick += 1;
  if (state.coldTick >= every) {
    state.coldTick = 0;
    state.warmth = Math.max(0, state.warmth - 1);
    if (state.warmth === 0) {
      state.hurtTick += 1;
      if (state.hurtTick >= COLD.hpEvery) {
        state.hurtTick = 0;
        hurtPlayer(state, 1, 'The cold bites deep');
      }
    } else if (state.warmth <= 3) {
      log(state, `Cold creeps in. Warmth ${state.warmth}/${PLAYER.maxWarmth} — find a cabin or a torch.`);
    }
  }
}

/** End one player turn: cold, then the foes. */
function endTurn(state) {
  state.turn += 1;
  coldTick(state);
  if (state.phase === PHASE_DEAD) return;
  foesAct(state);
}

/** Move the player one cell. Bumping a foe opens the encounter menu instead. */
export function move(state, dx, dy) {
  if (state.phase === PHASE_DEAD || state.phase === PHASE_WON || state.menu) return false;
  const nx = state.px + dx;
  const ny = state.py + dy;
  const foe = foeAt(state, nx, ny);
  if (foe) { openMenu(state, foe); return true; }
  const ch = state.world.tiles[ny]?.[nx];
  if (!ch) return false;
  const blocked = blockedReason(ch, state.gear);
  if (blocked !== '') { log(state, blocked); return false; }
  state.px = nx; state.py = ny;
  let extraTurn = false;
  if (ch === TILE.ICE && !hasGear(state, 'crampons')) {
    // Slide one more cell the same way, unless something stops you.
    const sx = nx + dx;
    const sy = ny + dy;
    const sch = state.world.tiles[sy]?.[sx];
    if (sch && blockedReason(sch, state.gear) === '' && !foeAt(state, sx, sy)) {
      state.px = sx; state.py = sy;
      log(state, 'You slide on the ice!');
      afterStep(state, sch);
    } else {
      hurtPlayer(state, 1, 'You slip on the ice and hit the rock');
    }
  }
  if (ch === TILE.SNOW && !hasGear(state, 'snowshoes')) {
    extraTurn = true;
    log(state, 'Deep snow — each step costs double.');
  }
  afterStep(state, ch);
  if (state.phase === PHASE_DEAD) return true;
  // Reaching the trailhead on the way home ends the run in victory.
  if (state.phase === PHASE_RETURN && state.px === state.world.start.x && state.py === state.world.start.y) {
    state.phase = PHASE_WON;
    state.wonTurns = state.turn;
    log(state, 'You are home. The mountain lets you go.');
    return true;
  }
  endTurn(state);
  if (extraTurn && state.phase !== PHASE_DEAD) foesAct(state);
  return true;
}

/** Wait one turn in place (rest a moment, let foes come to you). */
export function wait(state) {
  if (state.phase === PHASE_DEAD || state.phase === PHASE_WON || state.menu) return false;
  if (state.world.tiles[state.py][state.px] === TILE.CABIN) {
    state.hp = Math.min(PLAYER.maxHp, state.hp + 2);
    state.warmth = PLAYER.maxWarmth;
    log(state, `You rest by the cabin fire. +2 HP, warmth restored (${state.hp}/${PLAYER.maxHp}).`);
  } else {
    log(state, 'You wait and listen.');
  }
  endTurn(state);
  return true;
}

/** Use herbs directly (heal 5), spending the turn. */
export function useHerbs(state) {
  if (state.phase === PHASE_DEAD || state.phase === PHASE_WON || state.menu) return false;
  if (!hasGear(state, 'herbs')) { log(state, 'No herbs in your pack.'); return false; }
  state.gear.herbs -= 1;
  if (state.gear.herbs === 0) state.pack -= 1;
  state.hp = Math.min(PLAYER.maxHp, state.hp + 5);
  log(state, `You chew herbs. +5 HP (${state.hp}/${PLAYER.maxHp}).`);
  endTurn(state);
  return true;
}

/** The quest action (Q): take the relic, break the curse, or confirm the beast. */
export function questAction(state) {
  if (state.phase === PHASE_DEAD || state.phase === PHASE_WON || state.menu) return false;
  const q = state.world.quest;
  const site = q.site;
  const near = Math.max(Math.abs(state.px - site.x), Math.abs(state.py - site.y)) <= 1;
  if (!near) { log(state, 'Nothing to do here. The quest lies further up the pass.'); return false; }
  if (q.key === 'relic') {
    if (state.relicTaken) return false;
    const relicTile = state.world.tiles[state.py][state.px] === TILE.RELIC
      || state.world.tiles[site.y][site.x] === TILE.RELIC;
    if (!relicTile && Math.max(Math.abs(state.px - site.x), Math.abs(state.py - site.y)) > 0) {
      // The relic lies on its own tile: step onto it.
      log(state, 'The Sun Relic glints nearby — step onto it to take it.');
      return false;
    }
    state.relicTaken = true;
    state.world.tiles[site.y][site.x] = TILE.FLOOR;
    finishQuest(state);
    return true;
  }
  if (q.key === 'curse') {
    state.questChannel += 1;
    log(state, `You press your lantern to the Cursed Stone... (${state.questChannel}/3)`);
    if (state.questChannel >= 3) finishQuest(state);
    else endTurn(state);
    return true;
  }
  // Beast: the Grey Beast must be dead first.
  const beast = state.world.foes.find((f) => f.kind === 'beast');
  if (beast && beast.hp > 0) {
    log(state, 'The Grey Beast still lives. Drive it out first — bump it to fight.');
    return false;
  }
  finishQuest(state);
  return true;
}

/** The quest is done: the storm changes the pass, and the way home begins. */
function finishQuest(state) {
  state.questDone = true;
  state.phase = PHASE_RETURN;
  applyStorm(state.world, state.random);
  log(state, 'QUEST DONE. But the mountain answers: a storm rolls in!');
  log(state, 'THE PASS HAS CHANGED — one gate is rubble, a new cut opened, the fog is down. Go home.');
  endTurn(state);
}

/** Read a shrine (E): a rumour, true or false, joins the log. */
export function readShrine(state) {
  if (state.phase === PHASE_DEAD || state.phase === PHASE_WON || state.menu) return false;
  const ch = state.world.tiles[state.py][state.px];
  if (ch !== TILE.SHRINE) { log(state, 'No shrine here.'); return false; }
  const rumor = state.world.quest.rumors[state.turn % state.world.quest.rumors.length];
  log(state, `The shrine stone reads: "${rumor}" (Rumours lie. The Old Guide's clue does not.)`);
  endTurn(state);
  return true;
}

// --- After a menu choice ------------------------------------------------------
// The choice already settled the foe in front of you; the rest of the
// mountain still gets its turn, but that foe does not strike twice.
export function endTurnAfterMenu(state, repliedFoe) {
  state.turn += 1;
  coldTick(state);
  if (state.phase === PHASE_DEAD) return;
  for (const foe of liveFoes(state)) {
    if (foe === repliedFoe) continue;
    foeTurn(state, foe);
    if (state.phase === PHASE_DEAD) return;
  }
}

// --- Autopilot (screenshots and headless tests) --------------------------------
// Plays the real rules with a simple policy: take the nearest gear on the way,
// then the quest, then walk home. It re-plans every turn, so ice slides and
// shoves never strand it. Deterministic for a fixed seed.

function passableForPath(state, x, y) {
  if (x < 0 || y < 0 || x >= MAP.cols || y >= MAP.rows) return false;
  const ch = state.world.tiles[y][x];
  if (blockedReason(ch, state.gear) !== '') return false;
  // Ice without crampons is passable for a human — you choose the slide —
  // but a planner that treats it as flat ground walks into a slide loop, so
  // the autopilot routes around it instead.
  if (ch === TILE.ICE && !state.gear.crampons) return false;
  // A foe in the way is not a wall: the player bumps it and fights. Let the
  // path go through — the fight is the way past, not a reason to turn back.
  return true;
}

/** BFS from the player to (tx,ty); returns the first step {dx,dy} or null. */
export function firstStepTo(state, tx, ty) {
  const startKey = `${state.px},${state.py}`;
  const targetKey = `${tx},${ty}`;
  if (startKey === targetKey) return null;
  const prev = new Map();
  prev.set(startKey, null);
  const queue = [[state.px, state.py]];
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      const key = `${nx},${ny}`;
      if (prev.has(key)) continue;
      // The target cell itself may hold a foe (the beast) or an item: allow it.
      const isTarget = key === targetKey;
      if (!isTarget && !passableForPath(state, nx, ny)) continue;
      if (isTarget && foeAt(state, nx, ny)) { /* step onto the foe: bump */ }
      else if (isTarget && blockedReason(state.world.tiles[ny][nx], state.gear) !== '') continue;
      prev.set(key, `${x},${y}`);
      if (isTarget) {
        // Walk back to the first step.
        let cur = key;
        let step = cur;
        while (prev.get(cur) !== startKey && prev.get(cur) !== null) {
          step = cur;
          cur = prev.get(cur);
        }
        if (prev.get(cur) === startKey) step = cur;
        const [sx, sy] = step.split(',').map(Number);
        return { dx: sx - state.px, dy: sy - state.py };
      }
      queue.push([nx, ny]);
    }
  }
  return null;
}

/** One BFS from the player: the distance to every reachable cell. */
function distanceMap(state) {
  const dist = new Map([[`${state.px},${state.py}`, 0]]);
  const queue = [[state.px, state.py]];
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    const d = dist.get(`${x},${y}`);
    for (const [dx, dy] of DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      const key = `${nx},${ny}`;
      if (dist.has(key)) continue;
      if (!passableForPath(state, nx, ny)) continue;
      dist.set(key, d + 1);
      queue.push([nx, ny]);
    }
  }
  return dist;
}

/** One autopilot action. Returns a short tag of what it did. */
export function autoAction(state) {
  if (state.phase === PHASE_DEAD || state.phase === PHASE_WON) return 'done';
  // 1. A menu is open: fight smart.
  if (state.menu) {
    const foe = state.menu.foe;
    const opts = state.menu.options.map((o) => o.id);
    let pick = 'strike';
    if (hasGear(state, 'herbs') && state.hp <= 6 && (foe.kind === 'beast' || foe.kind === 'troll') && opts.includes('herbs')) pick = 'herbs';
    else if (hasGear(state, 'herbs') && state.hp <= 3 && opts.includes('herbs')) pick = 'herbs';
    // Note: no retreat here. A foe chases at your own speed, so stepping back
    // only hands it a free hit next turn — retreat is a human's call, made
    // with terrain (a river, a chasm, a gate) in mind, not the pilot's.
    else if (foe.hp <= strikeDamage(state)) pick = 'strike';
    else if (hasGear(state, 'torch') && (foe.kind === 'wolf' || foe.kind === 'wisp') && !foe.torched && opts.includes('torch')) pick = 'torch';
    else if (hasGear(state, 'rope') && (foe.kind === 'troll' || foe.kind === 'beast') && opts.includes('rope')) pick = 'rope';
    else if (hasGear(state, 'stones') && state.hp <= 4 && opts.includes('stone')) pick = 'stone';
    const spent = chooseMenu(state, pick);
    if (spent) endTurnAfterMenu(state, foe);
    return `menu:${pick}`;
  }
  // 1b. A foe stands next to you: face it. Walking past a foe that is
  // already in reach only lets it strike you for free. A foe that is down
  // (tripped or fled) is not a fight: walk past it instead.
  for (const foe of liveFoes(state)) {
    if (foe.distracted || foe.fled) continue;
    if (Math.max(Math.abs(foe.x - state.px), Math.abs(foe.y - state.py)) === 1) {
      move(state, foe.x - state.px, foe.y - state.py);
      return state.menu ? 'menu:opened' : 'move:engage';
    }
  }
  // 1c. Hurt and standing somewhere safe: heal first, fight later. A cabin
  // fire is the best medicine in the pass; herbs are the second best.
  if (state.world.tiles[state.py][state.px] === TILE.CABIN && (state.hp < PLAYER.maxHp || state.warmth < PLAYER.maxWarmth)) {
    wait(state);
    return 'wait:cabin';
  }
  if (state.hp <= 8 && hasGear(state, 'herbs')) {
    useHerbs(state);
    return 'use:herbs';
  }
  // 2. The quest action, when standing on it.
  const q = state.world.quest;
  const site = q.site;
  const nearSite = Math.max(Math.abs(state.px - site.x), Math.abs(state.py - site.y)) <= 1;
  if (state.phase === PHASE_OUT) {
    if (q.key === 'relic' && !state.relicTaken && nearSite && state.world.tiles[state.py][state.px] === TILE.RELIC) { questAction(state); return 'quest:relic'; }
    if (q.key === 'curse' && nearSite) { questAction(state); return 'quest:curse'; }
    if (q.key === 'beast') {
      const beast = state.world.foes.find((f) => f.kind === 'beast');
      if (beast && beast.hp <= 0 && nearSite) { questAction(state); return 'quest:beast'; }
    }
  }
  // 3. The goal, kept sticky: once the autopilot picks a target it walks to
  // it until it arrives or the target is gone. A foe stepping onto a gate
  // must never flip the goal back and forth, or the player walks in place.
  // The quest's own target, worked out once per turn.
  let qx;
  let qy;
  if (state.phase === PHASE_RETURN) {
    qx = state.world.start.x; qy = state.world.start.y;
  } else if (q.key === 'beast') {
    const beast = state.world.foes.find((f) => f.kind === 'beast');
    if (beast && beast.hp > 0) { qx = beast.x; qy = beast.y; }
    else { qx = site.x; qy = site.y; }
  } else {
    qx = site.x; qy = site.y;
  }
  // The nearest item the autopilot can actually reach (BFS distance, or
  // Infinity). Reachability changes as gear is found — a rope opens the
  // chasm — so the skip list below is cleared whenever gear is picked up.
  const dist = distanceMap(state);
  const nearestItem = (maxDist) => {
    let bestItem = null;
    let bestD = maxDist;
    for (const item of state.world.items) {
      if (!packRoom(state, item.kind)) continue;
      if (item.kind !== 'stones' && item.kind !== 'herbs' && hasGear(state, item.kind)) continue;
      if (state.skipGoals && state.skipGoals.has(`${item.x},${item.y}`)) continue;
      const d = dist.get(`${item.x},${item.y}`) ?? Infinity;
      if (d < bestD) { bestD = d; bestItem = item; }
    }
    return bestItem;
  };
  let goal = state.autoGoal ?? null;
  if (goal && goal.kind === 'item') {
    const still = state.world.items.some((it) => it.x === goal.x && it.y === goal.y);
    if (!still) goal = null;
  }
  if (goal && goal.x === state.px && goal.y === state.py) goal = null;
  if (!goal) {
    // The guardian at the quest site hits hard: fetch the Iron Axe first, if
    // it is still out there AND reachable. An axe across the chasm without a
    // rope is a wish, not a plan — the rope comes first.
    const axe = state.world.items.find((it) => it.kind === 'axe');
    if (state.phase === PHASE_OUT && !hasGear(state, 'axe') && axe && dist.has(`${axe.x},${axe.y}`)) {
      goal = { x: axe.x, y: axe.y, kind: 'item' };
    } else {
      // Gear on the way: the nearest item within 25 steps, else the quest.
      const bestItem = nearestItem(25);
      goal = bestItem
        ? { x: bestItem.x, y: bestItem.y, kind: 'item' }
        : { x: qx, y: qy, kind: 'quest' };
    }
    state.autoGoal = goal;
  }
  // 4. Walk to the goal.
  state.debugTarget = { x: goal.x, y: goal.y };
  const step = firstStepTo(state, goal.x, goal.y);
  if (step) {
    const before = state.menu;
    const gearBefore = state.gearFound;
    move(state, step.dx, step.dy);
    if (state.gearFound !== gearBefore) state.skipGoals = new Set();
    if (state.menu && !before) return 'menu:opened';
    return `move:${step.dx},${step.dy}`;
  }
  // Unreachable. An item goal that cannot be reached is skipped (the skip
  // clears when new gear is found, since gear opens new ground); a quest
  // goal that cannot be reached means the way is shut without the right
  // gear, so fetch the nearest reachable gear anywhere instead.
  state.autoGoal = null;
  if (goal.kind === 'item') {
    if (!state.skipGoals) state.skipGoals = new Set();
    state.skipGoals.add(`${goal.x},${goal.y}`);
    const questStep = firstStepTo(state, qx, qy);
    if (questStep) { move(state, questStep.dx, questStep.dy); return 'move:to-quest'; }
  } else {
    const bestItem = nearestItem(Infinity);
    if (bestItem) {
      state.autoGoal = { x: bestItem.x, y: bestItem.y, kind: 'item' };
      const step2 = firstStepTo(state, bestItem.x, bestItem.y);
      if (step2) { move(state, step2.dx, step2.dy); return 'move:to-gear'; }
    }
  }
  wait(state);
  return 'wait:stuck';
}

/** Run the autopilot until `stop(state)` is true or the turn cap is hit. */
export function autoPlay(state, stop, maxTurns) {
  let n = 0;
  while (!stop(state) && n < maxTurns && state.phase !== PHASE_DEAD && state.phase !== PHASE_WON) {
    autoAction(state);
    n += 1;
  }
  return n;
}

/** One-line summary for the HUD, the log and the end screen. */
export function summary(state) {
  return `Turn ${state.turn} · Region ${regionOf(state.px, state.py)}/9 · HP ${state.hp}/${PLAYER.maxHp} · Warmth ${state.warmth}/${PLAYER.maxWarmth} · Gear ${state.pack}/${PLAYER.packCap} · Slain ${state.kills}`;
}
