// Keyboard and pointer input for a turn-based game: every keypress is one
// queued action, taken once by the loop, so a press between two frames is
// never lost and never counted twice. Held keys do not auto-repeat turns:
// each turn is a decision.
import { FIELD, MAP } from './config.js';

export const MOVES = {
  ArrowUp: [0, -1], KeyW: [0, -1], KeyK: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1], KeyJ: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0], KeyH: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0], KeyL: [1, 0],
};

export function createInput(canvas) {
  const queue = [];

  function push(action) {
    queue.push(action);
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const move = MOVES[event.code];
    if (move) {
      push({ type: 'move', dx: move[0], dy: move[1] });
      event.preventDefault();
      return;
    }
    if (event.code === 'Space' || event.code === 'Enter') {
      push({ type: 'confirm' });
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      push({ type: 'pause' });
      event.preventDefault();
    } else if (event.code === 'Period' || event.code === 'NumpadDecimal') {
      push({ type: 'wait' });
    } else if (event.code === 'KeyQ') {
      push({ type: 'quest' });
    } else if (event.code === 'KeyU') {
      push({ type: 'herbs' });
    } else if (event.code === 'KeyE') {
      push({ type: 'shrine' });
    } else if (event.code >= 'Digit1' && event.code <= 'Digit6') {
      push({ type: 'menu', key: event.code.slice(-1) });
    } else if (event.code.startsWith('Numpad') && event.code.length === 7) {
      const digit = event.code.slice(-1);
      if (digit >= '1' && digit <= '6') push({ type: 'menu', key: digit });
    }
  });

  // Mouse: click a neighbouring map cell to step there (or bump the foe in
  // it), click a menu option to choose it, click anywhere else to confirm.
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
    const ox = (rect.width - FIELD.width * scale) / 2;
    const oy = (rect.height - FIELD.height * scale) / 2;
    const lx = (event.clientX - rect.left - ox) / scale;
    const ly = (event.clientY - rect.top - oy) / scale;
    push({ type: 'click', x: lx, y: ly });
  });

  return {
    /** Take and clear every queued action since the last call. */
    takeActions() {
      return queue.splice(0, queue.length);
    },
  };
}

/** Which map cell (if any) a logical point falls in. */
export function cellAt(lx, ly) {
  const cx = Math.floor((lx - MAP.x) / MAP.cellW);
  const cy = Math.floor((ly - MAP.y) / MAP.cellH);
  if (cx < 0 || cy < 0 || cx >= MAP.cols || cy >= MAP.rows) return null;
  return { x: cx, y: cy };
}
