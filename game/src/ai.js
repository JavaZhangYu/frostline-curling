// Skip Blizzard, the house AI. It reads the house, picks a shot the way a club
// skip would (draw to the button, hit a counting stone, guard its own), then
// throws with human-sized errors. Speeds come from inverting the same friction
// the world steps, so its draws really do die where it means them to.

import { PHYSICS, SHEET } from './config.js';
import { RED, YELLOW } from './world.js';

// Release speed that lets a stone travel `dist` metres and arrive with
// `arriveSpeed` left (0 for a draw that should stop there).
function speedFor(dist, arriveSpeed) {
  return Math.sqrt(Math.max(0.05, arriveSpeed * arriveSpeed + 2 * PHYSICS.friction * dist));
}

export function planThrow(world, random) {
  const { state } = world;
  const me = YELLOW;
  const foe = RED;
  const travel = SHEET.teeY - SHEET.hackY;
  const inHouse = world.distances();
  const myBest = inHouse.find((e) => e.stone.team === me);
  const foeBest = inHouse.find((e) => e.stone.team === foe);
  const stonesLeft = 8 - state.thrown[me];
  const foeStonesLeft = 8 - state.thrown[foe];
  const iHaveHammer = state.hammer === me;

  let targetX = 0;
  let targetY = SHEET.teeY;
  let arrive = 0;
  let spin = random.gauss() > 0 ? 1 : -1;
  let kind = 'draw';

  if (!foeBest && !myBest) {
    // Empty house: draw to the button, or park a centre guard late with hammer.
    if (iHaveHammer && stonesLeft <= 2 && random.next() < 0.5) {
      targetY = SHEET.teeY - 2.6;
      kind = 'guard';
    }
  } else if (foeBest && (!myBest || foeBest.d < myBest.d)) {
    // The foe is counting. Hit it if it sits open, otherwise draw past it.
    const s = foeBest.stone;
    const open = Math.abs(s.x) < 1.2;
    if (open && random.next() < 0.75) {
      targetX = s.x;
      targetY = s.y;
      arrive = 2.1;
      spin = 0;
      kind = 'takeout';
    } else {
      targetX = s.x * 0.35;
      targetY = SHEET.teeY + 0.1;
      kind = 'draw';
    }
  } else if (myBest && foeBest) {
    // I am counting: add another point stone or guard the shot rock.
    if (random.next() < 0.55) {
      targetX = myBest.stone.x * -0.4 + random.range(-0.3, 0.3);
      targetY = SHEET.teeY - 2.4;
      kind = 'guard';
    } else {
      targetX = random.range(-0.5, 0.5);
      targetY = SHEET.teeY + random.range(-0.3, 0.5);
      kind = 'draw';
    }
  } else if (myBest && !foeBest) {
    // Counting and the foe is out of the house: draw a second point.
    targetX = random.range(-0.7, 0.7);
    targetY = SHEET.teeY + random.range(-0.2, 0.6);
    kind = 'draw';
  }
  if (foeStonesLeft === 0 && stonesLeft === 1 && foeBest && myBest && foeBest.d < myBest.d) {
    // Last stone against a counting foe stone: always try the hit.
    targetX = foeBest.stone.x;
    targetY = foeBest.stone.y;
    arrive = 2.0;
    spin = 0;
    kind = 'takeout';
  }

  const dist = Math.hypot(targetX, targetY - SHEET.hackY);
  let speed = speedFor(dist, arrive);
  speed = Math.min(speed, PHYSICS.maxThrowSpeed);
  // Aim from the hack at the target. A spinning stone curls sideways as it
  // goes (about 80 x curlRate x spin metres over a full draw, measured in the
  // world sim), so aim off by that much the other way, then add human error.
  const curlDrift = -80 * PHYSICS.curlRate * spin;
  let angle = Math.atan2(targetX - curlDrift, targetY - SHEET.hackY);
  angle += random.gauss() * 0.006; // about a third of a degree
  speed *= 1 + random.gauss() * 0.022;
  if (kind === 'draw') speed *= 1 + random.gauss() * 0.012;
  return { angle, speed, spin: kind === 'takeout' ? 0 : spin, kind };
}

// While its stone slides, the AI sweeps when the stone is running short.
export function aiSweepWanted(world) {
  const { state } = world;
  const last = state.stones[state.stones.length - 1];
  if (!last || !last.moving || last.team !== YELLOW) return false;
  const speed = Math.hypot(last.vx, last.vy);
  if (speed <= 0) return false;
  const stoppingAt = last.y + (speed * speed) / (2 * PHYSICS.friction);
  return stoppingAt < SHEET.teeY - 0.4 && last.y > SHEET.hogY - 6;
}
