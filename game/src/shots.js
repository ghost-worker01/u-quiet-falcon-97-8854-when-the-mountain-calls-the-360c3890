// The screenshot scenes behind ?shot=cover|start|encounter|return|end. Each one plays
// the real rules forward from a fresh world, steered by the same autopilot a
// headless test uses, so every frame is what a short game really looks like
// and the same seed always gives the same frame. No scene is faked.
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { autoAction, autoPlay, createGame } from './engine.js';

// How far the autopilot may walk before a scene gives up and shows what it has.
const ENCOUNTER_CAP = 1500;
const RETURN_CAP = 3000;
const END_CAP = 4000;
// Turns walked home after the storm, so the changed pass is on screen.
const RETURN_WALK = 25;

/**
 * Set up the named scene and return the screen to draw over it.
 * `random` is the world's own RNG stream, so the scene is deterministic.
 */
export function stageShot(name, world, random) {
  const state = createGame(world, random);
  if (name === 'cover') {
    // The cover: a few real turns in, the full HUD on screen — the map, the
    // quest and clue, the gear, the minimap and the log, all at once. Menus
    // are played through, so the cover never coincides with the encounter shot.
    let n = 0;
    while (n < 16 && state.phase !== 'dead' && state.phase !== 'won') {
      autoAction(state);
      n += 1;
    }
    let guard = 0;
    while (state.menu && guard < 4) {
      autoAction(state);
      guard += 1;
    }
    return { screen: SCREEN_PLAY, state };
  }
  if (name === 'encounter') {
    // Walk until a foe blocks the way and the choice menu opens.
    let n = 0;
    while (!state.menu && n < ENCOUNTER_CAP && state.phase !== 'dead' && state.phase !== 'won') {
      autoAction(state);
      n += 1;
    }
    return { screen: SCREEN_PLAY, state };
  }
  if (name === 'return') {
    // Finish the quest, let the storm change the pass, then walk home a while.
    autoPlay(state, (s) => s.phase === 'return' || s.phase === 'dead', RETURN_CAP);
    let n = 0;
    while (state.phase === 'return' && n < RETURN_WALK) {
      autoAction(state);
      n += 1;
    }
    return { screen: SCREEN_PLAY, state };
  }
  if (name === 'end') {
    // Play the whole run to its outcome: home, or death.
    autoPlay(state, (s) => s.phase === 'won' || s.phase === 'dead', END_CAP);
    return { screen: SCREEN_OVER, state };
  }
  // start (and any other name): the title over the fresh mountain.
  return { screen: SCREEN_TITLE, state };
}
