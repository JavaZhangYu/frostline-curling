// Frostline Curling — boot and the one loop. The world advances in fixed
// physics sub-steps; input is read every frame; the AI throws on its turn
// after a short thinking pause.
//
// ?seed=N fixes the AI's dice. ?shot=start|play|end (with &seed=N) stages a
// scene for a screenshot instead of running the loop, paints it twice and
// sets window.__shotReady.

import { MATCH, PHYSICS, SHEET, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, RED, YELLOW } from './world.js';
import { aiSweepWanted, planThrow } from './ai.js';
import { createInput } from './input.js';
import { createRenderer, SCREEN_ENDOVER, SCREEN_MATCHOVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

if (shot) {
  const { world, ui, slider } = stageShot(shot, random);
  let painted = 0;
  function paint() {
    if (slider) {
      // A few frozen brush marks behind the sliding stone.
      for (let i = 0; i < 44; i++) {
        renderer.addTrail(slider.x + random.range(-0.2, 0.2), slider.y - 0.28 - i * 0.09);
      }
    }
    renderer.draw(world.state, ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
} else {
  run();
}

function run() {
  const world = createWorld(random);
  const { state } = world;
  window.__world = world; // a handle for automated play-tests
  const inputCtl = createInput(canvas);
  const input = inputCtl.input;

  let screen = SCREEN_TITLE;
  let cameraY = SHEET.teeY - 2;
  let aimAngle = 0;
  let spin = 1;
  let charging = false;
  let charge = 0; // 0..1, ping-pongs while held
  let chargeDir = 1;
  let aiTimer = 0;
  let aiPlan = null;
  let acc = 0;
  let last = performance.now();
  let announced = '';

  const ui = {
    screen,
    cameraY,
    aimAngle: 0,
    aimSpeed: 0,
    aimSpin: spin,
    power01: 0,
    message: '',
    muted: false,
  };

  function powerToSpeed(p) {
    return PHYSICS.maxThrowSpeed * Math.sqrt(p);
  }

  function say(text) {
    if (text !== announced) {
      announced = text;
      status.textContent = text;
    }
  }

  function currentMessage() {
    if (screen === SCREEN_TITLE) return '';
    if (state.phase === 'aim') {
      if (state.throwTeam === RED) {
        const left = MATCH.stonesPerTeam - state.thrown[RED];
        return state.hammer === RED && left === 1
          ? 'Your hammer stone — make it count!'
          : `Your stone ${MATCH.stonesPerTeam - left + 1} of ${MATCH.stonesPerTeam} · aim, hold to charge, release`;
      }
      return 'Blizzard is reading the ice…';
    }
    if (state.phase === 'slide') return '';
    return '';
  }

  function frame(now) {
    const dtReal = Math.min(0.25, (now - last) / 1000);
    last = now;
    const inp = input;

    if (screen === SCREEN_TITLE) {
      cameraY += (SHEET.teeY - 2 - cameraY) * 0.05;
      if (inp.pressed || inputCtl.down('Enter')) {
        audio.unlock();
        screen = SCREEN_PLAY;
        inp.pressed = false;
      }
    } else if (screen === SCREEN_ENDOVER || screen === SCREEN_MATCHOVER) {
      if (inp.pressed || inputCtl.down('Enter')) {
        audio.unlock();
        if (screen === SCREEN_MATCHOVER) {
          world.state.score = [0, 0];
          world.state.end = 1;
          world.state.hammer = YELLOW;
          world.state.winner = null;
          world.startEnd();
        } else {
          world.nextEnd();
        }
        screen = SCREEN_PLAY;
        inp.pressed = false;
      }
    } else {
      // Playing.
      if (state.phase === 'endover') {
        audio.chime(state.lastEndScore?.team === RED);
        screen = SCREEN_ENDOVER;
      } else if (state.phase === 'matchover') {
        audio.chime(state.winner === RED);
        screen = SCREEN_MATCHOVER;
      }

      if (state.phase === 'aim' && state.throwTeam === RED) {
        // Aim: mouse x maps to an angle, keys nudge.
        const rect = canvas.getBoundingClientRect();
        const frac = (inp.mouseX / canvas.width - 0.5) * 2;
        aimAngle = frac * 0.16;
        if (inputCtl.down('ArrowLeft')) aimAngle -= 0.0016;
        if (inputCtl.down('ArrowRight')) aimAngle += 0.0016;
        aimAngle = Math.max(-0.17, Math.min(0.17, aimAngle));
        if (inputCtl.down('KeyQ')) spin = Math.max(-3, spin - 0); // set below on keypress edge
        if (inp.wheel !== 0) spin = Math.max(-3, Math.min(3, spin - Math.sign(inp.wheel)));
        if (charging) {
          charge += chargeDir * dtReal * 0.85;
          if (charge >= 1) {
            charge = 1;
            chargeDir = -1;
          } else if (charge <= 0) {
            charge = 0;
            chargeDir = 1;
          }
          if (inp.released) {
            charging = false;
            const speed = powerToSpeed(Math.max(0.04, charge));
            world.deliver(RED, aimAngle, speed, spin);
            charge = 0;
          }
        } else if (inp.pressed) {
          charging = true;
          charge = 0;
          chargeDir = 1;
        }
        cameraY += (SHEET.hackY + 4.4 - cameraY) * 0.08;
      } else if (state.phase === 'aim' && state.throwTeam === YELLOW) {
        aiTimer += dtReal;
        cameraY += (SHEET.teeY - 2 - cameraY) * 0.04;
        if (!aiPlan && aiTimer > 0.7) aiPlan = planThrow(world, random);
        if (aiPlan && aiTimer > 1.15) {
          world.deliver(YELLOW, aiPlan.angle, aiPlan.speed, aiPlan.spin);
          aiPlan = null;
          aiTimer = 0;
        }
      } else if (state.phase === 'slide') {
        const lastStone = state.stones[state.stones.length - 1];
        if (lastStone) {
          cameraY += (lastStone.y - cameraY) * 0.12;
          cameraY = Math.max(4.4, Math.min(SHEET.topY - 2, cameraY));
          if (lastStone.team === RED) {
            state.sweeping = inp.mouseDown;
          } else {
            state.sweeping = aiSweepWanted(world);
          }
          if (state.sweeping && lastStone.moving) {
            renderer.addTrail(lastStone.x + random.range(-0.15, 0.15), lastStone.y - 0.35);
            renderer.addTrail(lastStone.x + random.range(-0.15, 0.15), lastStone.y - 0.6);
          }
          const speed = Math.hypot(lastStone.vx, lastStone.vy);
          audio.setRumble(lastStone.moving ? speed : 0, state.sweeping);
        }
        // Time flows faster while a stone is travelling the open ice, and
        // slower for the delicate part near the house. F fast-forwards.
        const speedNow = Math.hypot(lastStone.vx, lastStone.vy);
        const travelling = lastStone.moving && speedNow > 1.9 && lastStone.y < SHEET.hogY - 2;
        const scale = inputCtl.down('KeyF') ? 3.2 : travelling ? 2.4 : 1;
        acc += dtReal * scale;
        let hit = false;
        let guard = 0;
        while (acc >= STEP && guard++ < 2400) {
          const events = world.step(STEP);
          for (const e of events) if (e.type === 'hit') hit = Math.max(hit, e.speed);
          acc -= STEP;
        }
        if (hit) audio.click(hit);
        for (const e of world.drainEvents()) {
          if (e.type === 'hog') say('Hogged! That stone never crossed the hog line and comes off.');
          if (e.type === 'out') say('A stone slid out of play.');
        }
        if (world.allRest()) {
          audio.setRumble(0, false);
          world.settle();
          const hs = world.houseScore();
          if (hs && state.phase === 'aim') {
            say(hs.team === RED ? `You are lying ${hs.points}.` : `Blizzard is lying ${hs.points}.`);
          }
        }
      }
    }

    // Rotation keys on discrete presses.
    if (inputCtl.down('KeyE') && !frame._eHeld) {
      spin = Math.min(3, spin + 1);
      frame._eHeld = true;
    } else if (!inputCtl.down('KeyE')) frame._eHeld = false;
    if (inputCtl.down('KeyQ') && !frame._qHeld) {
      spin = Math.max(-3, spin - 1);
      frame._qHeld = true;
    } else if (!inputCtl.down('KeyQ')) frame._qHeld = false;
    if (inputCtl.down('ArrowUp') && !frame._uHeld) {
      spin = Math.min(3, spin + 1);
      frame._uHeld = true;
    } else if (!inputCtl.down('ArrowUp')) frame._uHeld = false;
    if (inputCtl.down('ArrowDown') && !frame._dHeld) {
      spin = Math.max(-3, spin - 1);
      frame._dHeld = true;
    } else if (!inputCtl.down('ArrowDown')) frame._dHeld = false;
    if (inputCtl.down('KeyM') && !frame._mHeld) {
      ui.muted = audio.toggleMute();
      frame._mHeld = true;
    } else if (!inputCtl.down('KeyM')) frame._mHeld = false;
    if (inputCtl.down('KeyR') && screen === SCREEN_PLAY) {
      world.state.score = [0, 0];
      world.state.end = 1;
      world.state.hammer = YELLOW;
      world.startEnd();
    }

    renderer.fadeTrail(dtReal);
    ui.screen = screen;
    ui.cameraY = cameraY;
    ui.aimAngle = aimAngle;
    ui.aimSpeed = powerToSpeed(Math.max(0.04, charging ? charge : 0.42));
    ui.aimSpin = spin;
    ui.power01 = charging ? charge : 0.42;
    ui.message = screen === SCREEN_PLAY ? currentMessage() : '';
    renderer.draw(state, ui);
    inputCtl.endFrame();
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}
