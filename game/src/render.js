// All drawing: the sheet from above, the stones, effects, the HUD (end,
// hammer, score, stones left), a house-cam inset and the title / end /
// match-over screens. Canvas is 960x960; the camera shows about 9 metres of
// sheet and follows the action.
//
// Visual pass: the ice is a pre-rendered full-sheet texture (pebble, scratches,
// sheen bands), the stones are pre-rendered granite sprites with soft drop
// shadows and glossy handles, and a small particle system adds sweep spray,
// collision bursts, scoring glows and title-screen snow. Everything is drawn
// with plain Canvas — no libraries, no network.

import { MATCH, PHYSICS, SHEET } from './config.js';
import { RED, YELLOW } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_ENDOVER = 'endover';
export const SCREEN_MATCHOVER = 'matchover';

const W = 960;
const H = 960;
export const SCALE = 108; // px per metre

// Team colours, lifted a grade: [mid, light, dark].
const TEAM = [
  { fill: '#d8402f', light: '#ff7a68', dark: '#8e1f16' },
  { fill: '#f0bd2a', light: '#ffdf7e', dark: '#9c7410' },
];
const TEAM_FILL = TEAM.map((t) => t.fill);
const TEAM_DARK = TEAM.map((t) => t.dark);

// Deterministic hash noise, so the ice texture looks the same every load.
function hash(n) {
  const h = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return h - Math.floor(h);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let time = 0;

  // ---------------------------------------------------------------- ice texture
  // One offscreen canvas for the whole sheet: gradient base, light blotches,
  // pebble speckle, scratches and sheen bands. Drawn 1:1 each frame.
  const TEX_W = Math.round(SHEET.width * SCALE); // 513
  const TEX_H = Math.round((SHEET.topY + 0.6) * SCALE);
  const iceTex = document.createElement('canvas');
  iceTex.width = TEX_W;
  iceTex.height = TEX_H;
  buildIceTexture(iceTex);

  function buildIceTexture(c) {
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, TEX_H);
    grad.addColorStop(0, '#f2f8fc');
    grad.addColorStop(0.45, '#e6f0f8');
    grad.addColorStop(0.8, '#dfeaf4');
    grad.addColorStop(1, '#d3e3f0');
    g.fillStyle = grad;
    g.fillRect(0, 0, TEX_W, TEX_H);
    // Horizontal light falloff: brighter down the middle.
    const side = g.createLinearGradient(0, 0, TEX_W, 0);
    side.addColorStop(0, 'rgba(120, 155, 190, 0.20)');
    side.addColorStop(0.18, 'rgba(255,255,255,0)');
    side.addColorStop(0.82, 'rgba(255,255,255,0)');
    side.addColorStop(1, 'rgba(120, 155, 190, 0.20)');
    g.fillStyle = side;
    g.fillRect(0, 0, TEX_W, TEX_H);
    // Soft cloudy blotches — worn and polished patches.
    for (let i = 0; i < 90; i++) {
      const x = hash(i * 3 + 1) * TEX_W;
      const y = hash(i * 3 + 2) * TEX_H;
      const r = 60 + hash(i * 3 + 3) * 190;
      const rg = g.createRadialGradient(x, y, 0, x, y, r);
      const warm = hash(i * 7) > 0.5;
      rg.addColorStop(0, warm ? 'rgba(255,255,255,0.10)' : 'rgba(140,175,205,0.08)');
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // Sheen bands: broad diagonal light, like rink lights on polished ice.
    g.save();
    g.translate(TEX_W / 2, TEX_H / 2);
    g.rotate(0.32);
    for (const [off, wdt, a] of [[-1500, 700, 0.05], [-300, 420, 0.07], [900, 560, 0.05], [1900, 380, 0.04]]) {
      const lg = g.createLinearGradient(off, 0, off + wdt, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.5, `rgba(255,255,255,${a})`);
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lg;
      g.fillRect(off, -TEX_H, wdt, TEX_H * 2);
    }
    g.restore();
    // Pebble: thousands of tiny frozen droplets.
    for (let i = 0; i < 26000; i++) {
      const x = hash(i * 2 + 11) * TEX_W;
      const y = hash(i * 2 + 23) * TEX_H;
      const a = 0.04 + hash(i * 5 + 7) * 0.13;
      g.fillStyle = hash(i * 3 + 5) > 0.42 ? `rgba(255,255,255,${a})` : `rgba(130,165,195,${a})`;
      const s = hash(i * 7 + 3) > 0.85 ? 2 : 1;
      g.fillRect(x, y, s, s);
    }
    // Scratches: mostly long skate/stone lines running down the sheet.
    for (let i = 0; i < 420; i++) {
      const x = hash(i * 3 + 31) * TEX_W;
      const y = hash(i * 3 + 41) * TEX_H;
      const len = 20 + hash(i * 3 + 43) * 150;
      const drift = (hash(i * 3 + 47) - 0.5) * 14;
      g.strokeStyle = hash(i * 11) > 0.4 ? `rgba(255,255,255,${0.05 + hash(i * 13) * 0.10})` : `rgba(110,145,180,${0.04 + hash(i * 13) * 0.07})`;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + drift, y + len);
      g.stroke();
    }
    // A few short cross scratches and scuffs.
    for (let i = 0; i < 130; i++) {
      const x = hash(i * 3 + 61) * TEX_W;
      const y = hash(i * 3 + 67) * TEX_H;
      const len = 6 + hash(i * 3 + 71) * 26;
      const ang = hash(i * 3 + 73) * Math.PI;
      g.strokeStyle = `rgba(255,255,255,${0.06 + hash(i * 17) * 0.08})`;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      g.stroke();
    }
  }

  // ------------------------------------------------------------- stone sprites
  // The granite body is rotation-invariant, so it is pre-rendered once at 3x
  // and blitted; only the handle is drawn per frame (it carries the angle).
  const SPR = 4; // sprite supersample
  const stoneSprite = document.createElement('canvas');
  {
    const d = Math.ceil(SHEET.stoneR * 2 * SCALE * SPR);
    stoneSprite.width = d;
    stoneSprite.height = d;
    const g = stoneSprite.getContext('2d');
    const cx = d / 2;
    const cy = d / 2;
    const r = d / 2 - 2;
    const body = g.createRadialGradient(cx - r * 0.38, cy - r * 0.42, r * 0.1, cx, cy, r);
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.35, '#dde1e7');
    body.addColorStop(0.72, '#aeb4be');
    body.addColorStop(0.93, '#878e99');
    body.addColorStop(1, '#6e757f');
    g.fillStyle = body;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
    // Granite speckle.
    for (let i = 0; i < 900; i++) {
      const a = hash(i * 3 + 101) * Math.PI * 2;
      const rr = Math.sqrt(hash(i * 3 + 103)) * r * 0.96;
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      const v = hash(i * 3 + 107);
      g.fillStyle = v > 0.6 ? `rgba(255,255,255,${0.05 + v * 0.10})` : `rgba(52,60,70,${0.04 + v * 0.08})`;
      g.fillRect(x, y, 1.6, 1.6);
    }
    // Running band: a darker polished ring near the rim.
    g.strokeStyle = 'rgba(70, 78, 88, 0.35)';
    g.lineWidth = r * 0.16;
    g.beginPath();
    g.arc(cx, cy, r * 0.90, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.20)';
    g.lineWidth = r * 0.05;
    g.beginPath();
    g.arc(cx, cy, r * 0.80, 0, Math.PI * 2);
    g.stroke();
    // Specular highlight, upper left.
    const spec = g.createRadialGradient(cx - r * 0.40, cy - r * 0.46, 0, cx - r * 0.40, cy - r * 0.46, r * 0.5);
    spec.addColorStop(0, 'rgba(255,255,255,0.85)');
    spec.addColorStop(0.4, 'rgba(255,255,255,0.25)');
    spec.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = spec;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
    // Rim light at the bottom, shadow bite at the very edge.
    g.strokeStyle = 'rgba(30, 38, 48, 0.55)';
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(cx, cy, r - 1, 0, Math.PI * 2);
    g.stroke();
  }

  // ---------------------------------------------------------------- particles
  const particles = []; // {x,y,vx,vy,life,max,size,kind,team}
  const rings = []; // shockwave rings {x,y,life,max}
  const MAX_PARTICLES = 360;

  function spawn(p) {
    if (particles.length >= MAX_PARTICLES) particles.splice(0, particles.length - MAX_PARTICLES + 1);
    particles.push(p);
  }

  function burst(x, y, strength, team) {
    const n = Math.min(22, 6 + Math.round(strength * 9));
    for (let i = 0; i < n; i++) {
      const a = hash(x * 91.7 + y * 57.3 + i * 37.7 + time * 13.1) * Math.PI * 2;
      const sp = 0.25 + hash(i * 7.3 + x) * (0.5 + strength * 0.55);
      spawn({
        x, y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.12,
        life: 0, max: 0.45 + hash(i * 3.1) * 0.4,
        size: 0.012 + hash(i * 5.7) * 0.02,
        kind: 'chip', team,
      });
    }
    rings.push({ x, y, life: 0, max: 0.5 });
    if (rings.length > 10) rings.shift();
  }

  function sparkle(x, y) {
    spawn({
      x: x + (hash(time * 61.3) - 0.5) * 0.5,
      y: y + (hash(time * 47.9) - 0.5) * 0.5,
      vx: 0, vy: 0.12,
      life: 0, max: 0.9,
      size: 0.03 + hash(time * 31.7) * 0.03,
      kind: 'spark', team: -1,
    });
  }

  // Title-screen snow, in screen space.
  const snow = [];
  for (let i = 0; i < 110; i++) {
    snow.push({ x: hash(i * 3 + 201) * W, y: hash(i * 3 + 203) * H, r: 1 + hash(i * 3 + 205) * 2.6, ph: hash(i * 3 + 207) * 6.28, sp: 14 + hash(i * 3 + 209) * 26 });
  }

  // ------------------------------------------------------------- sweep trail
  const trail = []; // { x, y, life } brush marks left while sweeping

  function addTrail(x, y) {
    trail.push({ x, y, life: 1 });
    if (trail.length > 260) trail.splice(0, trail.length - 260);
  }

  // ------------------------------------------------------- slide (wet) trails
  const wetTrails = new Map(); // stone -> { pts: [{x,y}], fade }
  const fadingTrails = [];

  function updateWetTrails(state) {
    const seen = new Set();
    for (const s of state.stones) {
      if (!s.live) continue;
      seen.add(s);
      let t = wetTrails.get(s);
      if (s.moving) {
        if (!t) {
          t = { pts: [], fade: 1 };
          wetTrails.set(s, t);
          // Backfill a short streak behind a stone first seen mid-slide
          // (screenshot staging starts stones already travelling).
          const sp = Math.hypot(s.vx, s.vy);
          if (sp > 0.05) {
            const ux = s.vx / sp;
            const uy = s.vy / sp;
            for (let d = 2.4; d > 0; d -= 0.15) {
              const bx = s.x - ux * d;
              const by = s.y - uy * d;
              if (by < SHEET.hackY - 0.1) continue;
              t.pts.push({ x: bx, y: by });
            }
          }
        }
        const lastPt = t.pts[t.pts.length - 1];
        if (!lastPt || Math.hypot(s.x - lastPt.x, s.y - lastPt.y) > 0.03) {
          t.pts.push({ x: s.x, y: s.y });
          if (t.pts.length > 240) t.pts.shift();
        }
      } else if (t && t.pts.length > 1) {
        fadingTrails.push(t);
        wetTrails.delete(s);
      }
    }
    for (const s of [...wetTrails.keys()]) {
      if (!seen.has(s)) wetTrails.delete(s);
    }
  }

  // ------------------------------------------------------ collision detection
  const prevVel = new Map(); // stone -> {vx, vy}

  function detectEffects(state) {
    for (const s of state.stones) {
      const prev = prevVel.get(s);
      if (prev && s.live) {
        const dv = Math.hypot(s.vx - prev.vx, s.vy - prev.vy);
        if (dv > 0.3) burst(s.x, s.y, Math.min(2.2, dv), s.team);
      }
      prevVel.set(s, { vx: s.vx, vy: s.vy });
    }
    // Sweep spray: chips kicked up in front of the sliding stone.
    if (state.sweeping) {
      const last = state.stones[state.stones.length - 1];
      if (last && last.moving && last.live) {
        for (let i = 0; i < 2; i++) {
          const side = hash(time * 71.7 + i * 19.3) - 0.5;
          spawn({
            x: last.x + side * 0.34, y: last.y - 0.30 - hash(i * 3.3 + time) * 0.1,
            vx: side * 0.55, vy: -0.25 - hash(i * 9.1) * 0.3,
            life: 0, max: 0.4 + hash(i * 5.1) * 0.25,
            size: 0.010 + hash(i * 7.7) * 0.016,
            kind: 'chip', team: last.team,
          });
        }
      }
    }
  }

  // ------------------------------------------------------------- frame tick
  // main.js calls fadeTrail(dt) once per frame; it drives all effect ageing.
  function fadeTrail(dt) {
    time += dt;
    for (let i = trail.length - 1; i >= 0; i--) {
      trail[i].life -= dt * 0.25;
      if (trail[i].life <= 0) trail.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.max) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'chip') {
        p.vy -= 0.55 * dt; // chips settle back onto the ice (screen-down is -y)
        p.vx *= (1 - 1.6 * dt);
      }
    }
    for (let i = rings.length - 1; i >= 0; i--) {
      rings[i].life += dt;
      if (rings[i].life >= rings[i].max) rings.splice(i, 1);
    }
    for (let i = fadingTrails.length - 1; i >= 0; i--) {
      fadingTrails[i].fade -= dt * 0.35;
      if (fadingTrails[i].fade <= 0) fadingTrails.splice(i, 1);
    }
    for (const f of snow) {
      f.y += f.sp * dt;
      f.x += Math.sin(time * 0.7 + f.ph) * 9 * dt;
      if (f.y > H + 4) {
        f.y = -4;
        f.x = hash(f.ph * 91.7 + time) * W;
      }
    }
  }

  // ------------------------------------------------------------ scoring help
  // Same arithmetic as world.houseScore(), for the glow under counting stones.
  function countingStones(state) {
    const inHouse = state.stones
      .filter((s) => s.live)
      .map((s) => ({ stone: s, d: Math.hypot(s.x, s.y - SHEET.teeY) }))
      .filter((e) => e.d - SHEET.stoneR <= SHEET.houseR)
      .sort((a, b) => a.d - b.d);
    if (!inHouse.length) return { team: -1, stones: [] };
    const best = inHouse[0].stone.team;
    const stones = [];
    for (const e of inHouse) {
      if (e.stone.team === best) stones.push(e.stone);
      else break;
    }
    return { team: best, stones };
  }

  // ------------------------------------------------------------------- draw
  function draw(state, ui) {
    detectEffects(state);
    updateWetTrails(state);
    const camY = ui.cameraY;
    const sx = (x) => W / 2 + x * SCALE;
    const sy = (y) => H / 2 - (y - camY) * SCALE;

    drawBoards(sx, sy);
    drawIce(sx, sy);
    drawMarkings(sx, sy);

    // Polished sweep marks.
    for (const t of trail) {
      const px = sx(t.x);
      const py = sy(t.y);
      const a = 0.52 * t.life;
      const rg = ctx.createRadialGradient(px, py, 0, px, py, 0.34 * SCALE);
      rg.addColorStop(0, `rgba(186, 224, 252, ${a})`);
      rg.addColorStop(0.55, `rgba(225, 243, 255, ${a * 0.75})`);
      rg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(px, py, 0.36 * SCALE, 0.19 * SCALE, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Wet slide trails under the stones.
    drawWetTrailSet(wetTrails.values(), 1, sx, sy);
    drawWetTrailSet(fadingTrails, 1, sx, sy);

    // Glow under the stones that are currently counting.
    const counting = (ui.screen === SCREEN_PLAY || ui.screen === SCREEN_ENDOVER || ui.screen === SCREEN_MATCHOVER)
      ? countingStones(state)
      : { team: -1, stones: [] };
    if (counting.team >= 0) {
      const pulse = 0.16 + 0.05 * Math.sin(time * 2.6);
      for (const s of counting.stones) {
        const px = sx(s.x);
        const py = sy(s.y);
        const rg = ctx.createRadialGradient(px, py, 0, px, py, 0.42 * SCALE);
        rg.addColorStop(0, hexA(TEAM[counting.team].fill, pulse + 0.10));
        rg.addColorStop(1, hexA(TEAM[counting.team].fill, 0));
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(px, py, 0.42 * SCALE, 0, Math.PI * 2);
        ctx.fill();
      }
      if (counting.stones.length >= 2 && Math.random() < 0.10) sparkle(0, SHEET.teeY);
    }

    // Aim guide for the player.
    if (ui.screen === SCREEN_PLAY && state.phase === 'aim' && state.throwTeam === RED) {
      drawAim(state, ui, sx, sy);
    }

    // Charge glow behind the stone at the hack.
    if (ui.screen === SCREEN_PLAY && state.phase === 'aim') {
      const px = sx(0);
      const py = sy(SHEET.hackY);
      const glowR = (0.55 + ui.power01 * 0.75) * SCALE;
      const rg = ctx.createRadialGradient(px, py, 0, px, py, glowR);
      rg.addColorStop(0, `rgba(255, 214, 110, ${0.10 + ui.power01 * 0.16})`);
      rg.addColorStop(1, 'rgba(255, 214, 110, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(px, py, glowR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Stones.
    for (const s of state.stones) {
      if (s.live) drawStone(sx(s.x), sy(s.y), s);
    }
    // The stone waiting at the hack while aiming.
    if (ui.screen === SCREEN_PLAY && state.phase === 'aim') {
      drawStone(sx(0), sy(SHEET.hackY), { team: state.throwTeam, angle: ui.aimSpin * 0.6, ghost: false });
    }

    drawParticles(sx, sy);
    drawLighting(sx, sy);
    drawInset(state);
    drawMinimap(state, camY);
    drawHud(state, ui);

    if (ui.screen === SCREEN_TITLE) drawTitle();
    if (ui.screen === SCREEN_ENDOVER) drawEndOver(state);
    if (ui.screen === SCREEN_MATCHOVER) drawMatchOver(state);
  }

  function hexA(hex, a) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`;
  }

  function drawBoards(sx, sy) {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1d4066');
    bg.addColorStop(0.5, '#14304f');
    bg.addColorStop(1, '#0e243c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    // Faint plank seams in the surround.
    ctx.strokeStyle = 'rgba(255,255,255,0.045)';
    ctx.lineWidth = 2;
    for (let x = 60; x < W; x += 120) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
  }

  function drawIce(sx, sy) {
    const iceLeft = sx(-SHEET.width / 2);
    const iceTop = sy(SHEET.topY);
    const iceBot = sy(-0.6);
    // Drop shadow of the sheet onto the boards.
    ctx.fillStyle = 'rgba(4, 12, 22, 0.45)';
    ctx.fillRect(iceLeft - 7, iceTop - 4, TEX_W + 14, iceBot - iceTop + 14);
    const srcY = Math.max(0, Math.round(-iceTop));
    const srcH = Math.min(TEX_H - srcY, Math.round(iceBot) - Math.max(0, Math.round(iceTop)));
    if (srcH > 0) {
      ctx.drawImage(iceTex, 0, srcY, TEX_W, srcH, iceLeft, Math.max(0, iceTop), TEX_W, srcH);
    }
    // Edge shading: the sheet sits in a shallow trough.
    const edgeL = ctx.createLinearGradient(iceLeft, 0, iceLeft + 16, 0);
    edgeL.addColorStop(0, 'rgba(70, 105, 140, 0.35)');
    edgeL.addColorStop(1, 'rgba(70,105,140,0)');
    ctx.fillStyle = edgeL;
    ctx.fillRect(iceLeft, Math.max(0, iceTop), 16, iceBot - Math.max(0, iceTop));
    const edgeR = ctx.createLinearGradient(iceLeft + TEX_W, 0, iceLeft + TEX_W - 16, 0);
    edgeR.addColorStop(0, 'rgba(70, 105, 140, 0.35)');
    edgeR.addColorStop(1, 'rgba(70,105,140,0)');
    ctx.fillStyle = edgeR;
    ctx.fillRect(iceLeft + TEX_W - 16, Math.max(0, iceTop), 16, iceBot - Math.max(0, iceTop));
    // Crisp side lines.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(iceLeft + 1, Math.max(0, iceTop));
    ctx.lineTo(iceLeft + 1, iceBot);
    ctx.moveTo(iceLeft + TEX_W - 1, Math.max(0, iceTop));
    ctx.lineTo(iceLeft + TEX_W - 1, iceBot);
    ctx.stroke();
  }

  function drawMarkings(sx, sy) {
    // Centre line with a soft under-glow.
    ctx.strokeStyle = 'rgba(90, 130, 170, 0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(sx(0), sy(SHEET.topY));
    ctx.lineTo(sx(0), sy(-0.6));
    ctx.stroke();
    ctx.strokeStyle = 'rgba(70, 110, 150, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx(0), sy(SHEET.topY));
    ctx.lineTo(sx(0), sy(-0.6));
    ctx.stroke();
    embossLine(sx, sy, SHEET.hogY, '#c8352a', 5);
    embossLine(sx, sy, SHEET.teeY, '#38618c', 3);
    embossLine(sx, sy, SHEET.backY, '#38618c', 3);
    embossLine(sx, sy, 8.6, '#c8352a', 3); // near hog line
    drawHouse(sx, sy);
  }

  function embossLine(sx, sy, y, color, width) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(sx(-SHEET.width / 2), sy(y) + width * 0.45);
    ctx.lineTo(sx(SHEET.width / 2), sy(y) + width * 0.45);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(sx(-SHEET.width / 2), sy(y));
    ctx.lineTo(sx(SHEET.width / 2), sy(y));
    ctx.stroke();
  }

  function drawHouse(sx, sy) {
    const cx = sx(0);
    const cy = sy(SHEET.teeY);
    // Soft shadow pool under the house, then rings outer → inner.
    const pool = ctx.createRadialGradient(cx, cy + 6, 0, cx, cy + 6, SHEET.houseR * SCALE * 1.04);
    pool.addColorStop(0.82, 'rgba(40, 70, 105, 0)');
    pool.addColorStop(0.97, 'rgba(40, 70, 105, 0.20)');
    pool.addColorStop(1, 'rgba(40, 70, 105, 0)');
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.arc(cx, cy + 6, SHEET.houseR * SCALE * 1.04, 0, Math.PI * 2);
    ctx.fill();
    houseRing(cx, cy, SHEET.houseR, '#2f6fb2', '#5b97cf', '#1d4e80');
    houseRing(cx, cy, 1.22, '#f6fafc', '#ffffff', '#cfdce8');
    houseRing(cx, cy, 0.61, '#c8352a', '#e2604f', '#8e2015');
    houseRing(cx, cy, SHEET.buttonR, '#f6fafc', '#ffffff', '#c8d6e2');
    // Relief arcs: light catches the top edge, shade pools at the bottom.
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, SHEET.houseR * SCALE, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, cy - 2, SHEET.houseR * SCALE - 3, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(20, 45, 75, 0.22)';
    ctx.beginPath();
    ctx.arc(cx, cy + 2, SHEET.houseR * SCALE - 3, Math.PI * 0.12, Math.PI * 0.88);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = 'rgba(25, 55, 90, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, SHEET.houseR * SCALE, 0, Math.PI * 2);
    ctx.stroke();
  }

  function houseRing(cx, cy, r, mid, light, dark) {
    const rp = r * SCALE;
    const g = ctx.createRadialGradient(cx - rp * 0.3, cy - rp * 0.35, rp * 0.1, cx, cy, rp);
    g.addColorStop(0, light);
    g.addColorStop(0.55, mid);
    g.addColorStop(1, dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, rp, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawWetTrailSet(set, _unused, sx, sy) {
    for (const t of set) {
      if (!t.pts || t.pts.length < 2) continue;
      const a = t.fade ?? 1;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = `rgba(130, 178, 222, ${0.20 * a})`;
      ctx.lineWidth = SHEET.stoneR * 2 * SCALE * 1.05;
      ctx.beginPath();
      t.pts.forEach((p, i) => {
        if (i === 0) ctx.moveTo(sx(p.x), sy(p.y));
        else ctx.lineTo(sx(p.x), sy(p.y));
      });
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.16 * a})`;
      ctx.lineWidth = SHEET.stoneR * SCALE * 0.7;
      ctx.stroke();
    }
  }

  function drawStone(px, py, s) {
    const r = SHEET.stoneR * SCALE;
    // Soft contact shadow, offset away from the top light.
    const sh = ctx.createRadialGradient(px + r * 0.16, py + r * 0.42, 0, px + r * 0.16, py + r * 0.42, r * 1.25);
    sh.addColorStop(0, 'rgba(18, 34, 52, 0.42)');
    sh.addColorStop(0.55, 'rgba(18, 34, 52, 0.20)');
    sh.addColorStop(1, 'rgba(18, 34, 52, 0)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.ellipse(px + r * 0.16, py + r * 0.42, r * 1.25, r * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();
    // Granite body sprite.
    ctx.drawImage(stoneSprite, px - r, py - r, r * 2, r * 2);
    // Handle, rotated by the stone's angle, in the team colour.
    const t = TEAM[s.team];
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(s.angle || 0);
    // Handle shadow on the stone top.
    ctx.fillStyle = 'rgba(20, 30, 42, 0.30)';
    ctx.beginPath();
    ctx.roundRect(-r * 0.62, -r * 0.20 + r * 0.14, r * 1.24, r * 0.4, r * 0.18);
    ctx.fill();
    const hg = ctx.createLinearGradient(0, -r * 0.24, 0, r * 0.24);
    hg.addColorStop(0, t.light);
    hg.addColorStop(0.45, t.fill);
    hg.addColorStop(1, t.dark);
    ctx.fillStyle = hg;
    ctx.strokeStyle = t.dark;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-r * 0.62, -r * 0.24, r * 1.24, r * 0.42, r * 0.18);
    ctx.fill();
    ctx.stroke();
    // Highlight streak along the handle top.
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.roundRect(-r * 0.52, -r * 0.20, r * 1.04, r * 0.10, r * 0.05);
    ctx.fill();
    // Centre cap.
    const cap = ctx.createRadialGradient(-r * 0.05, -r * 0.06, 0, 0, 0, r * 0.16);
    cap.addColorStop(0, t.light);
    cap.addColorStop(1, t.dark);
    ctx.fillStyle = cap;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.145, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawParticles(sx, sy) {
    // Shockwave rings first (under the chips).
    for (const r of rings) {
      const k = r.life / r.max;
      const rad = (0.1 + k * 0.55) * SCALE;
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.5 * (1 - k)})`;
      ctx.lineWidth = 2.5 * (1 - k) + 0.5;
      ctx.beginPath();
      ctx.arc(sx(r.x), sy(r.y), rad, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const p of particles) {
      const k = p.life / p.max;
      const a = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
      const px = sx(p.x);
      const py = sy(p.y);
      if (p.kind === 'spark') {
        const s = p.size * SCALE * (0.6 + 0.4 * Math.sin(k * Math.PI));
        ctx.strokeStyle = `rgba(255, 236, 170, ${0.85 * a})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px - s, py);
        ctx.lineTo(px + s, py);
        ctx.moveTo(px, py - s);
        ctx.lineTo(px, py + s);
        ctx.stroke();
      } else {
        ctx.fillStyle = `rgba(255, 255, 255, ${0.75 * a})`;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(0.7, p.size * SCALE), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(170, 205, 235, ${0.4 * a})`;
        ctx.beginPath();
        ctx.arc(px + 1, py + 1, Math.max(0.5, p.size * SCALE * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawLighting(sx, sy) {
    // Spotlight pool over the house when it is on screen.
    const hy = sy(SHEET.teeY);
    if (hy > -260 && hy < H + 260) {
      const spot = ctx.createRadialGradient(W / 2, hy, 0, W / 2, hy, 340);
      spot.addColorStop(0, 'rgba(255, 250, 225, 0.10)');
      spot.addColorStop(1, 'rgba(255, 250, 225, 0)');
      ctx.fillStyle = spot;
      ctx.fillRect(0, Math.max(0, hy - 340), W, 680);
    }
    // Overall vignette.
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.78);
    vg.addColorStop(0, 'rgba(6, 16, 28, 0)');
    vg.addColorStop(1, 'rgba(6, 16, 28, 0.30)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  function drawAim(state, ui, sx, sy) {
    // A cheap ghost run of the real physics, ignoring other stones, so the
    // dotted line honestly shows where this throw would stop.
    let x = 0;
    let y = SHEET.hackY;
    let vx = Math.sin(ui.aimAngle) * ui.aimSpeed;
    let vy = Math.cos(ui.aimAngle) * ui.aimSpeed;
    const dt = 1 / 60;
    const pts = [];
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
      if (i % 6 === 0) pts.push([sx(x), sy(y)]);
    }
    // Glowing path.
    ctx.strokeStyle = 'rgba(64, 140, 220, 0.30)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.stroke();
    ctx.fillStyle = 'rgba(220, 240, 255, 0.9)';
    for (const [px, py] of pts) {
      ctx.beginPath();
      ctx.arc(px, py, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Landing marker: pulsing ring at the predicted stop.
    const pulse = 1 + 0.16 * Math.sin(time * 5);
    ctx.strokeStyle = 'rgba(216, 64, 47, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(sx(x), sy(y), 8 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(216, 64, 47, 0.85)';
    ctx.beginPath();
    ctx.arc(sx(x), sy(y), 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // ------------------------------------------------------------ glass panels
  function glass(x, y, w, h, r, alpha = 0.78) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, `rgba(38, 66, 102, ${alpha})`);
    g.addColorStop(0.5, `rgba(18, 40, 66, ${alpha})`);
    g.addColorStop(1, `rgba(10, 26, 44, ${alpha})`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
    ctx.strokeStyle = 'rgba(190, 220, 250, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Top sheen.
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath();
    ctx.roundRect(x + 1, y + 1, w - 2, h * 0.45, r - 1);
    ctx.fill();
  }

  function drawInset(state) {
    // House cam: a rounded, bevelled magnifier of the 4.6 m around the tee.
    const x0 = W - 226;
    const y0 = 110;
    const size = 212;
    const cx = x0 + size / 2;
    const cy = y0 + size / 2;
    const r = size / 2;
    const k = r / 2.3;
    // Frame shadow + body.
    ctx.fillStyle = 'rgba(5, 14, 24, 0.5)';
    ctx.beginPath();
    ctx.roundRect(x0 - 3, y0 + 4, size + 6, size + 6, 30);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x0, y0, size, size, 27);
    ctx.clip();
    const bg = ctx.createRadialGradient(cx - 30, cy - 36, 10, cx, cy, r * 1.5);
    bg.addColorStop(0, '#f4f9fc');
    bg.addColorStop(1, '#cfdfec');
    ctx.fillStyle = bg;
    ctx.fillRect(x0, y0, size, size);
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
      if (px < x0 - 8 || px > x0 + size + 8 || py < y0 - 8 || py > y0 + size + 8) continue;
      const sr = SHEET.stoneR * k;
      ctx.fillStyle = 'rgba(18, 34, 52, 0.30)';
      ctx.beginPath();
      ctx.ellipse(px + 1.5, py + 2.5, sr, sr * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
      const sg = ctx.createRadialGradient(px - sr * 0.35, py - sr * 0.4, sr * 0.15, px, py, sr);
      sg.addColorStop(0, '#ffffff');
      sg.addColorStop(0.6, '#c6ccd4');
      sg.addColorStop(1, '#868d98');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(px, py, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = TEAM_FILL[s.team];
      ctx.beginPath();
      ctx.arc(px, py, sr * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
    // Magnifier sheen: a soft diagonal gloss across the glass.
    const sheen = ctx.createLinearGradient(x0, y0, x0 + size, y0 + size);
    sheen.addColorStop(0, 'rgba(255,255,255,0.20)');
    sheen.addColorStop(0.35, 'rgba(255,255,255,0.02)');
    sheen.addColorStop(0.6, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(x0, y0, size, size);
    ctx.restore();
    ctx.strokeStyle = 'rgba(225, 240, 252, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x0, y0, size, size, 27);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(20, 40, 64, 0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x0 + 3, y0 + 3, size - 6, size - 6, 24);
    ctx.stroke();
    // Label chip.
    ctx.fillStyle = 'rgba(10, 26, 44, 0.85)';
    ctx.beginPath();
    ctx.roundRect(cx - 58, y0 + size + 8, 116, 26, 13);
    ctx.fill();
    ctx.fillStyle = '#dcecf8';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HOUSE CAM', cx, y0 + size + 26);
    ctx.textAlign = 'left';
  }

  function drawMinimap(state, camY) {
    const x = 18;
    const y = 120;
    const h = 460;
    const wdt = 30;
    const my = (wy) => y + h - (wy / SHEET.topY) * h;
    glass(x - 8, y - 10, wdt + 16, h + 20, 10, 0.6);
    const iceG = ctx.createLinearGradient(0, y, 0, y + h);
    iceG.addColorStop(0, '#eef6fb');
    iceG.addColorStop(1, '#cfdfec');
    ctx.fillStyle = iceG;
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
      ctx.strokeStyle = TEAM_DARK[s.team];
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - 3, my(camY + 4.45), wdt + 6, my(camY - 4.45) - my(camY + 4.45), 4);
    ctx.stroke();
  }

  function drawHud(state, ui) {
    glass(0, -8, W, 72, 10, 0.82);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 25px system-ui, sans-serif';
    ctx.textAlign = 'left';
    const endLabel = state.end > MATCH.ends ? `END ${MATCH.ends} · EXTRA` : `END ${state.end} / ${MATCH.ends}`;
    ctx.fillText(endLabel, 20, 41);
    ctx.font = '21px system-ui, sans-serif';
    ctx.fillText(state.hammer === RED ? '🔨 Hammer: YOU' : '🔨 Hammer: BLIZZARD', 190, 40);
    // Score chips.
    chip(560, 14, TEAM[RED], `YOU ${state.score[RED]}`);
    chip(716, 14, TEAM[YELLOW], `BLZ ${state.score[YELLOW]}`);
    ctx.fillStyle = ui.muted ? '#8aa' : '#fff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(ui.muted ? '🔇 M' : '🔊 M', W - 18, 41);
    ctx.textAlign = 'left';

    // Stones left, as pips under the bar.
    for (let t = 0; t < 2; t++) {
      for (let i = 0; i < MATCH.stonesPerTeam; i++) {
        const used = i < state.thrown[t];
        const px = 30 + i * 17;
        const py = 84 + t * 20;
        if (!used) {
          ctx.fillStyle = 'rgba(18, 34, 52, 0.35)';
          ctx.beginPath();
          ctx.arc(px, py + 1.5, 6, 0, Math.PI * 2);
          ctx.fill();
          const pg = ctx.createRadialGradient(px - 2, py - 2, 0.5, px, py, 6);
          pg.addColorStop(0, TEAM[t].light);
          pg.addColorStop(1, TEAM[t].dark);
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.arc(px, py, 6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          ctx.beginPath();
          ctx.arc(px, py, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Message line.
    if (ui.message) {
      ctx.font = 'bold 24px system-ui, sans-serif';
      const wText = ctx.measureText(ui.message).width + 40;
      glass((W - wText) / 2, H - 120, wText, 46, 12, 0.78);
      ctx.fillStyle = '#ffe9a8';
      ctx.textAlign = 'center';
      ctx.fillText(ui.message, W / 2, H - 89);
      ctx.textAlign = 'left';
    }

    // Power and spin while the player charges.
    if (ui.screen === SCREEN_PLAY && state.phase === 'aim' && state.throwTeam === RED) {
      const bx = W / 2 - 210;
      const by = H - 62;
      glass(bx - 14, by - 34, 448, 82, 12, 0.85);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText('POWER', bx, by - 8);
      // Bar track with inner shadow, then a gradient fill.
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.roundRect(bx + 74, by - 24, 300, 16, 8);
      ctx.fill();
      const p = ui.power01;
      if (p > 0.01) {
        const pg = ctx.createLinearGradient(bx + 74, 0, bx + 374, 0);
        pg.addColorStop(0, '#57b25e');
        pg.addColorStop(0.55, '#f2a541');
        pg.addColorStop(1, '#e0483a');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.roundRect(bx + 74, by - 24, Math.max(10, 300 * p), 16, 8);
        ctx.fill();
        // Glow at the fill head.
        const headX = bx + 74 + 300 * p;
        const hg = ctx.createRadialGradient(headX, by - 16, 0, headX, by - 16, 16);
        hg.addColorStop(0, 'rgba(255, 220, 130, 0.55)');
        hg.addColorStop(1, 'rgba(255, 220, 130, 0)');
        ctx.fillStyle = hg;
        ctx.fillRect(headX - 16, by - 32, 32, 32);
      }
      // The tee-weight marker: the power that dies on the button.
      const teeP = (PHYSICS.drawSpeed / PHYSICS.maxThrowSpeed) ** 2;
      ctx.fillStyle = '#fff';
      ctx.fillRect(bx + 74 + 300 * teeP - 1, by - 28, 3, 24);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 18px system-ui, sans-serif';
      ctx.fillText('ROTATION', bx, by + 28);
      for (let i = -3; i <= 3; i++) {
        const px = bx + 130 + (i + 3) * 38;
        const py = by + 21;
        if (i === ui.aimSpin) {
          const sg = ctx.createRadialGradient(px, py, 0, px, py, 17);
          sg.addColorStop(0, 'rgba(255, 217, 77, 0.5)');
          sg.addColorStop(1, 'rgba(255, 217, 77, 0)');
          ctx.fillStyle = sg;
          ctx.fillRect(px - 17, py - 17, 34, 34);
          ctx.fillStyle = '#ffd94d';
          ctx.beginPath();
          ctx.arc(px, py, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fff2b0';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.beginPath();
          ctx.arc(px, py, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.fillStyle = '#ffe9a8';
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillText(ui.aimSpin === 0 ? 'straight' : ui.aimSpin < 0 ? 'in-turn ◠' : 'out-turn ◠', bx + 380, by + 28);
    }
    if (ui.screen === SCREEN_PLAY && state.phase === 'slide') {
      glass(W / 2 - 237, H - 64, 474, 42, 12, 0.75);
      ctx.fillStyle = state.sweeping ? '#ffe9a8' : '#fff';
      ctx.font = 'bold 19px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(state.sweeping ? '🧹 SWEEPING!' : 'Hold mouse / SPACE to sweep · F fast-forward', W / 2, H - 36);
      ctx.textAlign = 'left';
    }
  }

  function chip(x, y, team, text) {
    const g = ctx.createLinearGradient(0, y, 0, y + 38);
    g.addColorStop(0, team.light);
    g.addColorStop(0.5, team.fill);
    g.addColorStop(1, team.dark);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(x, y, 140, 38, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.roundRect(x + 1, y + 1, 138, 16, 9);
    ctx.fill();
    ctx.fillStyle = '#14202e';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, x + 70, y + 27);
    ctx.textAlign = 'left';
  }

  // ------------------------------------------------------------ full screens
  function dimBackdrop(top = 0.66, bottom = 0.86) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, `rgba(8, 22, 40, ${top})`);
    g.addColorStop(1, `rgba(5, 14, 26, ${bottom})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function panelCard(title, lines, foot, titleSize = 58) {
    const cardW = 780;
    const cardH = 152 + lines.length * 42 + 62;
    const x = (W - cardW) / 2;
    const y = 218;
    ctx.fillStyle = 'rgba(3, 10, 18, 0.45)';
    ctx.beginPath();
    ctx.roundRect(x + 4, y + 10, cardW, cardH, 22);
    ctx.fill();
    glass(x, y, cardW, cardH, 22, 0.82);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.save();
    ctx.shadowColor = 'rgba(120, 190, 255, 0.55)';
    ctx.shadowBlur = 26;
    ctx.font = `bold ${titleSize}px system-ui, sans-serif`;
    ctx.fillText(title, W / 2, y + 96);
    ctx.restore();
    ctx.font = '25px system-ui, sans-serif';
    ctx.fillStyle = '#e8f1f8';
    lines.forEach((ln, i) => ctx.fillText(ln, W / 2, y + 152 + i * 42));
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 25px system-ui, sans-serif';
    const pulse = 0.75 + 0.25 * Math.sin(time * 3);
    ctx.globalAlpha = pulse;
    ctx.fillText(foot, W / 2, y + 152 + lines.length * 42 + 34);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  function drawTitle() {
    dimBackdrop(0.45, 0.78);
    // Falling snow over the rink lights.
    for (const f of snow) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    panelCard('🧊 FROSTLINE CURLING', [
      'A club game of stones and ice, against Skip Blizzard.',
      '',
      'Aim with the mouse · hold to charge power · release to throw',
      'Q / E or ↑ / ↓ set the rotation · hold SPACE to sweep',
      'Closest stones to the button score. Six ends. Hammer to the loser.',
    ], 'Click or press Enter to play', 54);
  }

  function drawEndOver(state) {
    dimBackdrop();
    const s = state.lastEndScore;
    const head = s ? (s.team === RED ? `You take ${s.points}!` : `Blizzard takes ${s.points}`) : 'Blank end — no score';
    panelCard(`End ${Math.min(state.end, MATCH.ends)} over`, [
      head,
      '',
      `You ${state.score[RED]} — ${state.score[YELLOW]} Blizzard`,
      state.end >= MATCH.ends ? '' : `End ${state.end + 1}: hammer to ${state.hammer === RED ? 'YOU' : 'BLIZZARD'}`,
    ], 'Click or press Enter for the next end');
  }

  function drawMatchOver(state) {
    dimBackdrop();
    const win = state.winner === RED;
    panelCard(win ? '🏆 YOU WIN THE MATCH!' : 'Blizzard takes the match', [
      `Final score — You ${state.score[RED]} : ${state.score[YELLOW]} Blizzard`,
      '',
      win ? 'The club trophy is yours. The ice remembers.' : 'Good stones, skip. Run it back.',
    ], 'Click or press Enter to play again');
  }

  return { draw, addTrail, fadeTrail };
}
