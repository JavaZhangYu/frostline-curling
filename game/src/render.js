// All drawing: the sheet from above, the stones, the brush trail, the HUD
// (end, hammer, score, stones left), a house-cam inset and the title / end /
// match-over screens. Canvas is 960x960; the camera shows about 9 metres of
// sheet and follows the action.

import { MATCH, PHYSICS, SHEET } from './config.js';
import { RED, YELLOW } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_ENDOVER = 'endover';
export const SCREEN_MATCHOVER = 'matchover';

const W = 960;
const H = 960;
export const SCALE = 108; // px per metre

const TEAM_FILL = ['#d43a2f', '#f2c230'];
const TEAM_DARK = ['#8f1f16', '#a87c10'];

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const trail = []; // { x, y, life } brush marks left while sweeping

  function addTrail(x, y) {
    trail.push({ x, y, life: 1 });
    if (trail.length > 260) trail.splice(0, trail.length - 260);
  }

  function fadeTrail(dt) {
    for (let i = trail.length - 1; i >= 0; i--) {
      trail[i].life -= dt * 0.25;
      if (trail[i].life <= 0) trail.splice(i, 1);
    }
  }

  function draw(state, ui) {
    const camY = ui.cameraY;
    const sx = (x) => W / 2 + x * SCALE;
    const sy = (y) => H / 2 - (y - camY) * SCALE;

    // Surround (the boards) and ice.
    ctx.fillStyle = '#173a5e';
    ctx.fillRect(0, 0, W, H);
    const iceTop = sy(SHEET.topY);
    const iceBottom = sy(-0.6);
    const iceGrad = ctx.createLinearGradient(0, iceTop, 0, iceBottom);
    iceGrad.addColorStop(0, '#eef6fb');
    iceGrad.addColorStop(0.5, '#e2eef7');
    iceGrad.addColorStop(1, '#d7e7f3');
    ctx.fillStyle = iceGrad;
    ctx.fillRect(sx(-SHEET.width / 2), iceTop, SHEET.width * SCALE, iceBottom - iceTop);
    // Pebble speckle, deterministic per metre grid cell.
    ctx.fillStyle = 'rgba(160, 190, 215, 0.35)';
    const y0 = Math.max(0, Math.floor(camY - 5));
    const y1 = Math.min(SHEET.topY, Math.ceil(camY + 5));
    for (let gy = y0; gy <= y1; gy++) {
      for (let gx = -2; gx <= 2; gx++) {
        for (let k = 0; k < 7; k++) {
          const h = Math.sin(gx * 127.1 + gy * 311.7 + k * 74.7) * 43758.5453;
          const fx = h - Math.floor(h);
          const h2 = Math.cos(gx * 269.5 + gy * 183.3 + k * 39.4) * 28001.8384;
          const fy = h2 - Math.floor(h2);
          ctx.fillRect(sx(gx + fx) , sy(gy + fy), 2, 2);
        }
      }
    }
    // Sheet markings.
    ctx.strokeStyle = 'rgba(90, 130, 170, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx(0), iceTop);
    ctx.lineTo(sx(0), iceBottom);
    ctx.stroke();
    line(sx, sy, SHEET.hogY, '#c8352a', 5);
    line(sx, sy, SHEET.teeY, '#38618c', 3);
    line(sx, sy, SHEET.backY, '#38618c', 3);
    line(sx, sy, 8.6, '#c8352a', 3); // near hog line
    // The house.
    ring(sx, sy, SHEET.houseR, '#2f6fb2');
    ring(sx, sy, 1.22, '#f4f8fb');
    ring(sx, sy, 0.61, '#c8352a');
    ring(sx, sy, SHEET.buttonR, '#f4f8fb');

    // Brush trail.
    for (const t of trail) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.5 * t.life})`;
      ctx.beginPath();
      ctx.ellipse(sx(t.x), sy(t.y), 0.3 * SCALE, 0.16 * SCALE, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Aim guide for the player.
    if (ui.screen === SCREEN_PLAY && state.phase === 'aim' && state.throwTeam === RED) {
      drawAim(state, ui, sx, sy);
    }

    // Stones.
    for (const s of state.stones) {
      if (s.live) drawStone(sx(s.x), sy(s.y), s);
    }
    // The stone waiting at the hack while aiming.
    if (ui.screen === SCREEN_PLAY && state.phase === 'aim') {
      drawStone(sx(0), sy(SHEET.hackY), { team: state.throwTeam, angle: ui.aimSpin * 0.6, ghost: false });
    }

    drawInset(state, sx, sy);
    drawMinimap(state, camY);
    drawHud(state, ui);

    if (ui.screen === SCREEN_TITLE) drawTitle();
    if (ui.screen === SCREEN_ENDOVER) drawEndOver(state);
    if (ui.screen === SCREEN_MATCHOVER) drawMatchOver(state);
  }

  function line(sx, sy, y, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(sx(-SHEET.width / 2), sy(y));
    ctx.lineTo(sx(SHEET.width / 2), sy(y));
    ctx.stroke();
  }

  function ring(sx, sy, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(sx(0), sy(SHEET.teeY), r * SCALE, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawStone(px, py, s) {
    const r = SHEET.stoneR * SCALE;
    const grad = ctx.createRadialGradient(px - r * 0.35, py - r * 0.4, r * 0.15, px, py, r);
    grad.addColorStop(0, '#fdfdfd');
    grad.addColorStop(0.55, '#c9ccd2');
    grad.addColorStop(1, '#878d97');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40, 50, 60, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Handle, rotated by the stone's angle, in the team colour.
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(s.angle || 0);
    ctx.fillStyle = TEAM_FILL[s.team];
    ctx.strokeStyle = TEAM_DARK[s.team];
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-r * 0.62, -r * 0.2, r * 1.24, r * 0.4, r * 0.18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = TEAM_DARK[s.team];
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawAim(state, ui, sx, sy) {
    // A cheap ghost run of the real physics, ignoring other stones, so the
    // dotted line honestly shows where this throw would stop.
    let x = 0;
    let y = SHEET.hackY;
    let vx = Math.sin(ui.aimAngle) * ui.aimSpeed;
    let vy = Math.cos(ui.aimAngle) * ui.aimSpeed;
    const dt = 1 / 60;
    ctx.fillStyle = 'rgba(30, 90, 160, 0.55)';
    for (let i = 0; i < 60 * 14; i++) {
      const speed = Math.hypot(vx, vy);
      if (speed <= 0.02) break;
      const drop = PHYSICS.friction * dt;
      const ns = Math.max(0, speed - drop);
      const curl = PHYSICS.curlRate * ui.aimSpin * Math.min(1.15, Math.max(0.3, 1.25 - speed / PHYSICS.maxThrowSpeed));
      const ux = vx / speed;
      const uy = vy / speed;
      vx += -uy * curl * dt;
      vy += ux * curl * dt;
      const sp = Math.hypot(vx, vy) || 1;
      vx = (vx / sp) * ns;
      vy = (vy / sp) * ns;
      x += vx * dt;
      y += vy * dt;
      if (i % 9 === 0) {
        ctx.beginPath();
        ctx.arc(sx(x), sy(y), 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = 'rgba(200, 53, 42, 0.8)';
    ctx.beginPath();
    ctx.arc(sx(x), sy(y), 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawInset(state) {
    // House cam: a round inset of the 4.6 m around the tee, top right.
    const cx = W - 118;
    const cy = 216;
    const r = 104;
    const k = r / 2.3;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#e8f1f8';
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    const rings = [[SHEET.houseR, '#2f6fb2'], [1.22, '#ffffff'], [0.61, '#c8352a'], [SHEET.buttonR, '#ffffff']];
    for (const [rr, c] of rings) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(cx, cy, rr * k, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const s of state.stones) {
      if (!s.live) continue;
      const px = cx + s.x * k;
      const py = cy - (s.y - SHEET.teeY) * k;
      if (Math.hypot(px - cx, py - cy) > r) continue;
      ctx.fillStyle = TEAM_FILL[s.team];
      ctx.beginPath();
      ctx.arc(px, py, SHEET.stoneR * k, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = TEAM_DARK[s.team];
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HOUSE CAM', cx, cy + r + 22);
  }

  function drawMinimap(state, camY) {
    const x = 18;
    const y = 120;
    const h = 460;
    const wdt = 30;
    const my = (wy) => y + h - (wy / SHEET.topY) * h;
    ctx.fillStyle = 'rgba(10, 30, 55, 0.55)';
    ctx.beginPath();
    ctx.roundRect(x - 6, y - 8, wdt + 12, h + 16, 8);
    ctx.fill();
    ctx.fillStyle = '#dcebf6';
    ctx.fillRect(x, my(SHEET.topY), wdt, my(0) - my(SHEET.topY));
    ctx.fillStyle = '#2f6fb2';
    ctx.fillRect(x, my(SHEET.teeY + SHEET.houseR), wdt, my(SHEET.teeY - SHEET.houseR) - my(SHEET.teeY + SHEET.houseR));
    ctx.fillStyle = '#c8352a';
    ctx.fillRect(x, my(SHEET.hogY), wdt, 2);
    for (const s of state.stones) {
      if (!s.live) continue;
      ctx.fillStyle = TEAM_FILL[s.team];
      ctx.beginPath();
      ctx.arc(x + wdt / 2 + s.x * 5, my(s.y), 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 3, my(camY + 4.45), wdt + 6, my(camY - 4.45) - my(camY + 4.45));
  }

  function drawHud(state, ui) {
    ctx.fillStyle = 'rgba(10, 30, 55, 0.78)';
    ctx.fillRect(0, 0, W, 64);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 25px system-ui, sans-serif';
    ctx.textAlign = 'left';
    const endLabel = state.end > MATCH.ends ? `END ${MATCH.ends} · EXTRA` : `END ${state.end} / ${MATCH.ends}`;
    ctx.fillText(endLabel, 20, 41);
    ctx.font = '21px system-ui, sans-serif';
    ctx.fillText(state.hammer === RED ? '🔨 Hammer: YOU' : '🔨 Hammer: BLIZZARD', 190, 40);
    // Score chips.
    chip(560, 14, TEAM_FILL[RED], `YOU ${state.score[RED]}`);
    chip(716, 14, TEAM_FILL[YELLOW], `BLZ ${state.score[YELLOW]}`);
    ctx.fillStyle = ui.muted ? '#8aa' : '#fff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(ui.muted ? '🔇 M' : '🔊 M', W - 18, 41);
    ctx.textAlign = 'left';

    // Stones left, as pips under the bar.
    for (let t = 0; t < 2; t++) {
      for (let i = 0; i < MATCH.stonesPerTeam; i++) {
        const used = i < state.thrown[t];
        ctx.fillStyle = used ? 'rgba(255,255,255,0.18)' : TEAM_FILL[t];
        ctx.beginPath();
        ctx.arc(30 + i * 17, 84 + t * 20, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Message line.
    if (ui.message) {
      ctx.font = 'bold 24px system-ui, sans-serif';
      const wText = ctx.measureText(ui.message).width + 36;
      ctx.fillStyle = 'rgba(10, 30, 55, 0.72)';
      ctx.beginPath();
      ctx.roundRect((W - wText) / 2, H - 118, wText, 44, 10);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.textAlign = 'center';
      ctx.fillText(ui.message, W / 2, H - 88);
      ctx.textAlign = 'left';
    }

    // Power and spin while the player charges.
    if (ui.screen === SCREEN_PLAY && state.phase === 'aim' && state.throwTeam === RED) {
      const bx = W / 2 - 210;
      const by = H - 62;
      ctx.fillStyle = 'rgba(10,30,55,0.8)';
      ctx.beginPath();
      ctx.roundRect(bx - 12, by - 30, 444, 76, 10);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText('POWER', bx, by - 8);
      ctx.fillStyle = '#3d3d3d';
      ctx.fillRect(bx + 74, by - 24, 300, 16);
      const p = ui.power01;
      ctx.fillStyle = p > 0.86 ? '#e0483a' : p > 0.55 ? '#f2a541' : '#57b25e';
      ctx.fillRect(bx + 74, by - 24, 300 * p, 16);
      // The tee-weight marker: the power that dies on the button.
      const teeP = (PHYSICS.drawSpeed / PHYSICS.maxThrowSpeed) ** 2;
      ctx.fillStyle = '#fff';
      ctx.fillRect(bx + 74 + 300 * teeP - 1, by - 28, 3, 24);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText('ROTATION', bx, by + 28);
      for (let i = -3; i <= 3; i++) {
        ctx.fillStyle = i === ui.aimSpin ? '#ffd94d' : 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        ctx.arc(bx + 130 + (i + 3) * 38, by + 21, i === ui.aimSpin ? 10 : 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffe9a8';
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillText(ui.aimSpin === 0 ? 'straight' : ui.aimSpin < 0 ? 'in-turn ◠' : 'out-turn ◠', bx + 380, by + 28);
    }
    if (ui.screen === SCREEN_PLAY && state.phase === 'slide') {
      ctx.fillStyle = 'rgba(10,30,55,0.7)';
      ctx.beginPath();
      ctx.roundRect(W / 2 - 235, H - 62, 470, 40, 10);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 19px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(state.sweeping ? '🧹 SWEEPING!' : 'Hold mouse / SPACE to sweep · F fast-forward', W / 2, H - 35);
      ctx.textAlign = 'left';
    }
  }

  function chip(x, y, color, text) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, 140, 38, 9);
    ctx.fill();
    ctx.fillStyle = '#14202e';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, x + 70, y + 27);
    ctx.textAlign = 'left';
  }

  function panel(title, lines, foot) {
    ctx.fillStyle = 'rgba(8, 24, 44, 0.82)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(title, W / 2, 300);
    ctx.font = '26px system-ui, sans-serif';
    lines.forEach((ln, i) => ctx.fillText(ln, W / 2, 380 + i * 44));
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(foot, W / 2, 380 + lines.length * 44 + 40);
    ctx.textAlign = 'left';
  }

  function drawTitle() {
    panel('🧊 FROSTLINE CURLING', [
      'A club game of stones and ice, against Skip Blizzard.',
      '',
      'Aim with the mouse · hold to charge power · release to throw',
      'Q / E or ↑ / ↓ set the rotation · hold SPACE to sweep',
      'Closest stones to the button score. Six ends. Hammer to the loser.',
    ], 'Click or press Enter to play');
  }

  function drawEndOver(state) {
    const s = state.lastEndScore;
    const head = s ? (s.team === RED ? `You take ${s.points}!` : `Blizzard takes ${s.points}`) : 'Blank end — no score';
    panel(`End ${Math.min(state.end, MATCH.ends)} over`, [
      head,
      '',
      `You ${state.score[RED]} — ${state.score[YELLOW]} Blizzard`,
      state.end >= MATCH.ends ? '' : `End ${state.end + 1}: hammer to ${state.hammer === RED ? 'YOU' : 'BLIZZARD'}`,
    ], 'Click or press Enter for the next end');
  }

  function drawMatchOver(state) {
    const win = state.winner === RED;
    panel(win ? '🏆 YOU WIN THE MATCH!' : 'Blizzard takes the match', [
      `Final score — You ${state.score[RED]} : ${state.score[YELLOW]} Blizzard`,
      '',
      win ? 'The club trophy is yours. The ice remembers.' : 'Good stones, skip. Run it back.',
    ], 'Click or press Enter to play again');
  }

  return { draw, addTrail, fadeTrail };
}
