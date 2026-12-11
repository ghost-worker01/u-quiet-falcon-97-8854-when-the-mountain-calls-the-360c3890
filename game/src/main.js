// Boot and the one loop: a turn-based game, so there is no frame loop doing
// simulation — each queued keypress is one turn, then the renderer paints
// what is there. The game moves between four screens: title, play, paused
// and game over.
//
// ?seed=N fixes the mountain. ?shot=start|encounter|return|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { autoAction, chooseMenu, createGame, endTurnAfterMenu, move, questAction, readShrine, useHerbs, wait } from './engine.js';
import { cellAt, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);

function newRun(seedValue) {
  const random = createRandom(seedValue);
  const world = createWorld(random, seedValue);
  return createGame(world, random);
}

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const random = createRandom(seed);
  const world = createWorld(random, seed);
  const scene = stageShot(name, world, random);
  let painted = 0;
  function paint() {
    renderer.draw(scene.state, scene.screen, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let state = newRun(seed);
  let screen = SCREEN_TITLE;
  let best = readBest();

  // Screen readers (and anyone watching the page's text) hear the screen
  // changes and the last log line.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    state = newRun(Math.floor(Math.random() * 4294967296));
    screen = SCREEN_PLAY;
    announce(`Playing. ${state.world.quest.name}. ${state.world.quest.clueTrue}`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    const turns = state.phase === 'won' ? state.wonTurns : state.turn;
    if (turns > best) {
      best = turns;
      saveBest(best);
    }
    announce(state.phase === 'won'
      ? `You made it home in ${turns} turns.`
      : `You died after ${turns} turns. ${state.deathCause}.`);
  }

  /** A click on the encounter menu's rows, if the click lands on one. */
  function menuClick(stateNow, lx, ly) {
    const menu = stateNow.menu;
    if (!menu) return false;
    const w = 620;
    const h = 120 + menu.options.length * 30;
    // Same geometry as the renderer's drawMenu: centred on the map area.
    const x = 8 + (960 - w) / 2;
    const y = (800 - h) / 2 - 40;
    if (lx < x + 24 || lx > x + w - 24 || ly < y + 92 - 15 || ly > y + 92 + menu.options.length * 30 - 15) return false;
    const index = Math.floor((ly - (y + 92 - 15)) / 30);
    const option = menu.options[index];
    if (!option) return false;
    const foe = menu.foe;
    if (chooseMenu(stateNow, option.id)) endTurnAfterMenu(stateNow, foe);
    return true;
  }

  function handleAction(action) {
    if (screen === SCREEN_TITLE) {
      if (action.type === 'confirm' || action.type === 'click') startGame();
      return;
    }
    if (screen === SCREEN_OVER) {
      if (action.type === 'confirm' || action.type === 'click') startGame();
      return;
    }
    if (screen === SCREEN_PAUSED) {
      if (action.type === 'pause' || action.type === 'confirm') {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    // SCREEN_PLAY.
    if (action.type === 'pause') {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (state.menu) {
      if (action.type === 'menu') {
        const option = state.menu.options.find((o) => o.key === action.key);
        if (option) {
          const foe = state.menu.foe;
          if (chooseMenu(state, option.id)) endTurnAfterMenu(state, foe);
        }
      } else if (action.type === 'click') {
        menuClick(state, action.x, action.y);
      }
      if (state.phase === 'dead') endGame();
      return;
    }
    if (action.type === 'move') {
      move(state, action.dx, action.dy);
    } else if (action.type === 'wait') {
      wait(state);
    } else if (action.type === 'quest') {
      questAction(state);
    } else if (action.type === 'herbs') {
      useHerbs(state);
    } else if (action.type === 'shrine') {
      readShrine(state);
    } else if (action.type === 'click') {
      const cell = cellAt(action.x, action.y);
      if (cell) {
        const dx = Math.sign(cell.x - state.px);
        const dy = Math.sign(cell.y - state.py);
        if ((dx !== 0 || dy !== 0) && Math.abs(cell.x - state.px) <= 1 && Math.abs(cell.y - state.py) <= 1) {
          move(state, dx, dy);
        }
      }
    }
    if (state.phase === 'dead' || state.phase === 'won') endGame();
    else {
      const last = state.log[state.log.length - 1];
      if (last) announce(last);
    }
  }

  function frame() {
    requestAnimationFrame(frame);
    const actions = input.takeActions();
    for (const action of actions) handleAction(action);
    renderer.draw(state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting foes act unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('When the Mountain Calls. Press Space or click to start.');
  // For headless checks: the live run's state, read-only from the outside.
  window.__gameState = () => ({ turn: state.turn, x: state.px, y: state.py, hp: state.hp, phase: state.phase, menu: !!state.menu, seed: state.world.seed });
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
