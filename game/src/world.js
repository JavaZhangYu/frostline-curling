// The world: stones, physics, ends, scoring. No drawing and no DOM here, so the
// same code can be stepped by the game loop, the AI planner and the shot stager.

import { MATCH, PHYSICS, SHEET } from './config.js';

export const RED = 0;
export const YELLOW = 1;

export function makeStone(team, x, y) {
  return {
    team, x, y,
    vx: 0, vy: 0,
    spin: 0, // -3..3, sign gives the curl direction
    angle: 0, // handle rotation, for the renderer
    moving: false,
    live: true, // false once removed (hogged, out of bounds, burned)
    delivered: false,
  };
}

export function createWorld(random) {
  const state = {
    stones: [], // stones in play this end (both teams)
    end: 1,
    hammer: YELLOW, // team with the last stone of the end; loser of an end takes it
    throwTeam: RED, // whose turn it is to deliver
    thrown: [0, 0], // stones delivered per team this end
    score: [0, 0], // match score
    lastEndScore: null, // { team, points } of the end just finished
    phase: 'aim', // aim | slide | endover | matchover
    winner: null,
    message: '',
    sweeping: false,
    throwCount: 0,
  };

  function startEnd() {
    state.stones = [];
    state.thrown = [0, 0];
    state.throwCount = 0;
    // The team without the hammer delivers first.
    state.throwTeam = state.hammer === RED ? YELLOW : RED;
    state.phase = 'aim';
  }

  function deliver(team, angleRad, speed, spin) {
    const stone = makeStone(team, 0, SHEET.hackY);
    stone.vx = Math.sin(angleRad) * speed;
    stone.vy = Math.cos(angleRad) * speed;
    stone.spin = spin;
    stone.moving = true;
    stone.delivered = true;
    state.stones.push(stone);
    state.thrown[team] += 1;
    state.throwCount += 1;
    state.phase = 'slide';
    return stone;
  }

  function allRest() {
    return state.stones.every((s) => !s.moving);
  }

  // One physics sub-step. Returns events: { type: 'hit'|'hog'|'out', ... }.
  function step(dt) {
    const events = [];
    const sweeping = state.sweeping;
    for (const s of state.stones) {
      if (!s.moving || !s.live) continue;
      const speed = Math.hypot(s.vx, s.vy);
      if (speed <= 0) continue;
      const decel = sweeping && isPlayersStone(s) ? PHYSICS.sweepFriction : PHYSICS.friction;
      const drop = decel * dt;
      const newSpeed = Math.max(0, speed - drop);
      if (newSpeed > 0) {
        const ux = s.vx / speed;
        const uy = s.vy / speed;
        // Curl: a sideways pull toward the spin side that grows as the stone slows.
        const curlKeep = sweeping && isPlayersStone(s) ? PHYSICS.sweepCurlKeep : 1;
        const curl = PHYSICS.curlRate * s.spin * curlKeep * Math.min(1.15, Math.max(0.3, 1.25 - speed / PHYSICS.maxThrowSpeed));
        const px = -uy; // perpendicular, to the stone's left
        const py = ux;
        s.vx += px * curl * dt * (s.spin >= 0 ? 1 : 1); // sign carried by spin itself
        s.vy += py * curl * dt;
        const sp2 = Math.hypot(s.vx, s.vy) || 1;
        s.vx = (s.vx / sp2) * newSpeed;
        s.vy = (s.vy / sp2) * newSpeed;
      } else {
        s.vx = 0;
        s.vy = 0;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.angle += s.spin * dt * Math.max(0.4, speed * 0.55);
      if (Math.hypot(s.vx, s.vy) < PHYSICS.stopSpeed) {
        s.vx = 0;
        s.vy = 0;
        s.moving = false;
      }
    }
    // Stone-on-stone collisions (equal masses, mostly elastic).
    const live = state.stones.filter((s) => s.live);
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i];
        const b = live[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = SHEET.stoneR * 2;
        if (dist === 0 || dist >= min) continue;
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (min - dist) / 2;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;
        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const rel = rvx * nx + rvy * ny;
        if (rel < 0) {
          const impulse = (-(1 + PHYSICS.restitution) * rel) / 2;
          a.vx -= impulse * nx;
          a.vy -= impulse * ny;
          b.vx += impulse * nx;
          b.vy += impulse * ny;
          a.moving = true;
          b.moving = true;
          events.push({ type: 'hit', speed: Math.abs(rel), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        }
      }
    }
    // Bounds and the hog line, judged once a stone stops or leaves the sheet.
    for (const s of state.stones) {
      if (!s.live) continue;
      if (Math.abs(s.x) > SHEET.width / 2 + SHEET.stoneR || s.y > SHEET.topY + SHEET.stoneR || s.y < 0.4) {
        s.live = false;
        s.moving = false;
        s.vx = 0;
        s.vy = 0;
        events.push({ type: 'out', stone: s });
      }
    }
    return events;
  }

  function isPlayersStone(s) {
    return state.stones[state.stones.length - 1] === s && s.moving;
  }

  // After every stone is at rest: apply the hog rule to the delivered stone,
  // then hand the turn over or close the end.
  function settle() {
    const last = state.stones[state.stones.length - 1];
    if (last && last.live && last.delivered) {
      const touched = state.stones.some(
        (s) => s !== last && s.live && Math.hypot(s.x - last.x, s.y - last.y) <= SHEET.stoneR * 2 + 0.01 && s.y > SHEET.hogY,
      );
      if (last.y + SHEET.stoneR < SHEET.hogY && !touched) {
        last.live = false;
        events0.push({ type: 'hog', stone: last });
      }
    }
    state.sweeping = false;
    if (state.thrown[RED] >= MATCH.stonesPerTeam && state.thrown[YELLOW] >= MATCH.stonesPerTeam) {
      finishEnd();
      return;
    }
    state.throwTeam = state.throwTeam === RED ? YELLOW : RED;
    state.phase = 'aim';
  }
  const events0 = [];

  function distances() {
    return state.stones
      .filter((s) => s.live)
      .map((s) => ({ stone: s, d: Math.hypot(s.x, s.y - SHEET.teeY) }))
      .filter((e) => e.d - SHEET.stoneR <= SHEET.houseR)
      .sort((a, b) => a.d - b.d);
  }

  // Points the current house would give if the end ended now: { team, points } or null.
  function houseScore() {
    const inHouse = distances();
    if (inHouse.length === 0) return null;
    const best = inHouse[0].stone.team;
    let points = 0;
    for (const e of inHouse) {
      if (e.stone.team === best) points += 1;
      else break;
    }
    return { team: best, points };
  }

  function finishEnd() {
    const scored = houseScore();
    state.lastEndScore = scored;
    if (scored) {
      state.score[scored.team] += scored.points;
      // The team that was scored on takes the hammer next end.
      state.hammer = scored.team === RED ? YELLOW : RED;
    }
    if (state.end >= MATCH.ends) {
      if (state.score[RED] !== state.score[YELLOW]) {
        state.winner = state.score[RED] > state.score[YELLOW] ? RED : YELLOW;
        state.phase = 'matchover';
        return;
      }
      // Tied: play one extra end, hammer unchanged.
      state.end += 1;
      state.phase = 'endover';
      return;
    }
    state.phase = 'endover';
  }

  function nextEnd() {
    state.end += 1;
    startEnd();
  }

  startEnd();
  return { state, deliver, step, allRest, settle, houseScore, distances, nextEnd, startEnd, drainEvents: () => events0.splice(0) };
}
