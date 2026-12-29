// Staged scenes for the entry screenshots (?shot=start|play|end&seed=N).
// Each builds a fixed, seeded position with the game's own code, so a
// screenshot is a real render of the game, never a mock-up.

import { SHEET } from './config.js';
import { createWorld, makeStone, RED, YELLOW } from './world.js';
import { SCREEN_ENDOVER, SCREEN_MATCHOVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function place(world, team, x, y) {
  const s = makeStone(team, x, y);
  s.delivered = true;
  world.state.stones.push(s);
  world.state.thrown[team] += 1;
  return s;
}

export function stageShot(name, random) {
  const world = createWorld(random);
  const { state } = world;
  const ui = {
    screen: SCREEN_PLAY,
    cameraY: SHEET.teeY - 2,
    aimAngle: 0,
    aimSpeed: 0,
    aimSpin: 1,
    power01: 0,
    message: '',
    muted: false,
  };

  if (name === 'start') {
    ui.screen = SCREEN_TITLE;
    state.end = 1;
    state.score = [0, 0];
    place(world, RED, 0.2, SHEET.teeY - 0.4);
    place(world, YELLOW, -0.5, SHEET.teeY + 0.6);
    ui.cameraY = SHEET.teeY - 1;
    return { world, ui };
  }

  if (name === 'end') {
    // The last end is in: a tight house, a 7–6 final, match over.
    state.end = 6;
    state.score = [7, 6];
    state.winner = RED;
    state.phase = 'matchover';
    state.hammer = RED;
    state.lastEndScore = { team: RED, points: 2 };
    place(world, RED, 0.12, SHEET.teeY - 0.1);
    place(world, RED, -0.55, SHEET.teeY + 0.5);
    place(world, YELLOW, 0.5, SHEET.teeY - 0.55);
    place(world, YELLOW, -0.2, SHEET.teeY + 1.3);
    place(world, RED, 0.9, SHEET.teeY + 1.6);
    ui.screen = SCREEN_MATCHOVER;
    ui.cameraY = SHEET.teeY - 1;
    return { world, ui };
  }

  // play: end 4, Blizzard leads 3–2, your hammer stone is on its way with the
  // brushes on it, stones from both teams already in the house.
  state.end = 4;
  state.score = [2, 3];
  state.hammer = RED;
  state.phase = 'slide';
  state.lastEndScore = null;
  place(world, YELLOW, 0.3, SHEET.teeY - 0.25);
  place(world, RED, -0.62, SHEET.teeY + 0.55);
  place(world, YELLOW, -0.15, SHEET.teeY - 2.5); // a centre guard
  place(world, RED, 1.05, SHEET.teeY + 1.1);
  const slider = place(world, RED, 0.1, SHEET.teeY - 3.5);
  slider.moving = true;
  slider.vy = 1.1;
  slider.spin = 1;
  state.sweeping = true;
  ui.cameraY = SHEET.teeY - 2.3;
  ui.message = 'End 4 · your hammer stone — sweep it home!';
  return { world, ui, slider };
}
