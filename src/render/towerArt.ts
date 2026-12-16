import type { TowerId } from '../data/types';
import {
  INK, bolt, circle, ellipse, hazard, litFill, poly, radialFill, rrect, shade, softShadow, glowDot, type Ctx,
} from './draw';

/** Accent colours per tower – also used by the UI. */
export const TOWER_COLORS: Record<TowerId, string> = {
  bolzer: '#8a8f3c',
  rattler: '#9aa3a8',
  frost: '#7fd3e8',
  glut: '#d0532a',
  donner: '#5f7a45',
  funken: '#c9783a',
  moerser: '#6b6658',
  lanze: '#b23a48',
  aetzer: '#7fae3a',
  hangar: '#5b6e86',
  leitstand: '#c9a23a',
};

let STEEL = '#5d6266';
let DARK = '#3a3d40';
let TRIM = '#6a6e70';
let paintId = 'werk';

/** cosmetic paint job: changes hull colours of every tower (callers must flush sprite caches) */
export function setPaint(p: { id: string; steel: string; dark: string; trim: string }): boolean {
  if (p.id === paintId) return false;
  paintId = p.id;
  STEEL = p.steel;
  DARK = p.dark;
  TRIM = p.trim;
  return true;
}
export const currentPaint = () => paintId;

/** Base plate (not rotating). Drawn centred, ~72 units across. */
export function drawTowerBase(ctx: Ctx, type: TowerId, level: number, spec: number) {
  softShadow(ctx, 4, 7, 38, 32, 0.45);
  const acc = TOWER_COLORS[type];
  if (type === 'moerser') {
    // sandbag ring
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      ellipse(ctx, 30, 0, 7, 11);
      litFill(ctx, '#9b8a62', 24, -10, 36, 10, 1.6, 0.25, -0.3);
      ctx.restore();
    }
    poly(ctx, 4, 27, Math.PI / 4);
    litFill(ctx, STEEL, -20, -20, 20, 20);
    poly(ctx, 4, 20, Math.PI / 4);
    litFill(ctx, DARK, -14, -14, 14, 14, 1.5);
  } else if (type === 'frost' || type === 'funken') {
    circle(ctx, 0, 0, 31);
    litFill(ctx, STEEL, -25, -25, 25, 25);
    circle(ctx, 0, 0, 24);
    litFill(ctx, type === 'frost' ? '#3d4a52' : '#4a3d33', -20, -20, 20, 20, 1.5);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      bolt(ctx, Math.cos(a) * 27.5, Math.sin(a) * 27.5);
    }
    if (type === 'frost') {
      // pipes to the side
      for (const s of [-1, 1]) {
        rrect(ctx, s * 24 - 5, -6, 10, 12, 3);
        litFill(ctx, '#8fa7b0', -5, -6, 5, 6, 1.4);
      }
    } else {
      for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.rotate((i / 4) * Math.PI * 2 + Math.PI / 4);
        rrect(ctx, 20, -4, 12, 8, 2);
        litFill(ctx, '#b0653a', 20, -4, 32, 4, 1.3);
        ctx.restore();
      }
    }
  } else if (type === 'hangar') {
    rrect(ctx, -33, -33, 66, 66, 8);
    litFill(ctx, STEEL, -33, -33, 33, 33);
    rrect(ctx, -27, -27, 54, 54, 5);
    litFill(ctx, '#3b4148', -27, -27, 27, 27, 1.4);
    hazard(ctx, -27, -27, 54, 5);
    hazard(ctx, -27, 22, 54, 5);
    // landing marks
    ctx.strokeStyle = 'rgba(255,230,160,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.stroke();
    for (const [x, y] of [[-29, -29], [29, -29], [-29, 29], [29, 29]]) bolt(ctx, x, y);
  } else if (type === 'leitstand') {
    poly(ctx, 6, 33, 0);
    litFill(ctx, STEEL, -30, -30, 30, 30);
    poly(ctx, 6, 26, 0);
    litFill(ctx, '#4a4436', -24, -24, 24, 24, 1.5);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      bolt(ctx, Math.cos(a) * 26, Math.sin(a) * 26);
    }
    circle(ctx, 0, 0, 18);
    ctx.strokeStyle = 'rgba(255,210,90,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  } else {
    poly(ctx, 8, 33, Math.PI / 8);
    litFill(ctx, STEEL, -28, -28, 28, 28);
    poly(ctx, 8, 26, Math.PI / 8);
    litFill(ctx, DARK, -22, -22, 22, 22, 1.5);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      bolt(ctx, Math.cos(a) * 29.5, Math.sin(a) * 29.5);
    }
    // accent wedges
    ctx.save();
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(-8, -26);
      ctx.lineTo(8, -26);
      ctx.lineTo(6, -22);
      ctx.lineTo(-6, -22);
      ctx.closePath();
      ctx.fillStyle = acc;
      ctx.fill();
    }
    ctx.restore();
  }
  // ── visible upgrade dressing: armour plates, warning lamps, brass rim
  if (level >= 1) {
    const n = level >= 2 ? 8 : 4;
    for (let i = 0; i < n; i++) {
      ctx.save();
      ctx.rotate((i / n) * Math.PI * 2 + Math.PI / 4);
      rrect(ctx, 30, -7, 8, 14, 2);
      litFill(ctx, level >= 3 ? '#7a6a48' : TRIM, 30, -7, 38, 7, 1.5);
      ctx.restore();
    }
  }
  if (level >= 2) {
    for (const a of [Math.PI * 0.75, Math.PI * 0.25]) {
      circle(ctx, Math.cos(a) * 33, Math.sin(a) * 33, 3);
      ctx.fillStyle = level >= 3 ? '#ffcf4a' : '#e0583a'; ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = INK; ctx.stroke();
    }
  }
  if (level >= 3) {
    ctx.beginPath();
    ctx.arc(0, 0, 39, 0, Math.PI * 2);
    ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = spec === 0 ? '#e8b64a' : '#7fd8ff'; ctx.stroke();
  }
  // level pips
  const pips = Math.min(level, 2) + 1;
  for (let i = 0; i < pips; i++) {
    const x = (i - (pips - 1) / 2) * 7;
    circle(ctx, x, 27, 2.6);
    ctx.fillStyle = level >= 3 ? '#ffd36b' : '#d9c48e';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
  if (level >= 3) {
    // spec star
    ctx.save();
    ctx.translate(0, -27);
    star(ctx, 5, spec === 0 ? '#ffcf4a' : '#7fe0ff');
    ctx.restore();
  }
}

function star(ctx: Ctx, r: number, color: string) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
    const rr = i % 2 ? r * 0.45 : r;
    i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

function barrel(ctx: Ctx, x: number, y: number, len: number, w: number, col = '#4b4f52', brake = false) {
  rrect(ctx, x, y - w / 2, len, w, Math.min(2, w / 3));
  litFill(ctx, col, x, y - w / 2, x, y + w / 2, 1.8, 0.4, -0.45);
  if (brake) {
    rrect(ctx, x + len - 6, y - w / 2 - 2, 7, w + 4, 1.5);
    litFill(ctx, shade(col, -0.1), x, y - w / 2 - 2, x, y + w / 2 + 2, 1.5);
  }
}

/** Rotating part, facing +x. Coordinates ~ within radius 46. */
export function drawTurret(ctx: Ctx, type: TowerId, level: number, spec: number) {
  const acc = TOWER_COLORS[type];
  const L = Math.min(level, 2);
  switch (type) {
    case 'bolzer': {
      if (level === 3 && spec === 0) {
        barrel(ctx, 6, 0, 44, 5, '#3f4346', true);
        rrect(ctx, -2, -11, 14, 6, 2); // scope
        litFill(ctx, '#2c2f31', -2, -11, 12, -5, 1.4);
        circle(ctx, 12, -8, 2); ctx.fillStyle = '#7fd8ff'; ctx.fill();
        poly(ctx, 6, 15, 0);
        litFill(ctx, '#6d7232', -15, -15, 15, 15);
        rrect(ctx, -18, -5, 8, 10, 2);
        litFill(ctx, '#4e5224', -18, -5, -10, 5, 1.3);
      } else if (level === 3 && spec === 1) {
        barrel(ctx, 6, -6, 30, 6, '#45494c', true);
        barrel(ctx, 6, 6, 30, 6, '#45494c', true);
        rrect(ctx, -16, -16, 30, 32, 7);
        litFill(ctx, acc, -16, -16, 14, 16);
        rrect(ctx, -12, -4, 18, 8, 2);
        ctx.fillStyle = shade(acc, -0.35); ctx.fill();
        bolt(ctx, -9, -11); bolt(ctx, -9, 11);
      } else {
        barrel(ctx, 4, 0, 22 + L * 4, 6 + L, '#46494c', L >= 2);
        circle(ctx, 0, 0, 13 + L * 1.5);
        radialFill(ctx, acc, 0, 0, 13 + L * 1.5);
        if (L >= 1) {
          for (const s of [-1, 1]) {
            rrect(ctx, -10, s * (12 + L) - 3, 16, 6, 2);
            litFill(ctx, shade(acc, -0.2), -10, -3, 6, 3, 1.4);
          }
        }
        circle(ctx, -3, 0, 5);
        ctx.fillStyle = shade(acc, -0.4); ctx.fill();
        bolt(ctx, -3, 0, 2);
      }
      break;
    }
    case 'rattler': {
      const big = level === 3 && spec === 0;
      const dark = level === 3 && spec === 1;
      // ammo box
      rrect(ctx, -16, 8, 16, 12 + L, 2);
      litFill(ctx, dark ? '#4a3a2a' : '#6a6a3a', -16, 8, 0, 20);
      hazard(ctx, -14, 10, 12, 3);
      // body
      rrect(ctx, -18, -13, 30, 22, 5);
      litFill(ctx, dark ? '#4c5054' : acc, -18, -13, 12, 9);
      // barrel housing (static), spinning bits drawn dynamically
      rrect(ctx, 10, -7 - (big ? 2 : 0), 28 + L * 3 + (big ? 6 : 0), 14 + (big ? 4 : 0), 3);
      litFill(ctx, '#3c4043', 10, -8, 10, 8, 1.6, 0.35, -0.45);
      rrect(ctx, 32 + L * 3 + (big ? 6 : 0), -8 - (big ? 2 : 0), 6, 16 + (big ? 4 : 0), 2);
      litFill(ctx, dark ? '#c8662a' : '#2a2d2f', 30, -8, 30, 8, 1.5);
      hazard(ctx, -14, -11, 20, 4);
      break;
    }
    case 'frost': {
      const r = 16 + L * 2 + (level === 3 ? 3 : 0);
      circle(ctx, 0, 0, r + 4);
      litFill(ctx, '#d9e6ea', -r, -r, r, r);
      circle(ctx, 0, 0, r);
      radialFill(ctx, level === 3 && spec === 1 ? '#a8d8ff' : acc, 0, 0, r, 1.6);
      // vents
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i / 6) * Math.PI * 2);
        rrect(ctx, r + 1, -2.5, 6, 5, 1.5);
        ctx.fillStyle = '#e8f4f7'; ctx.fill();
        ctx.lineWidth = 1; ctx.strokeStyle = INK; ctx.stroke();
        ctx.restore();
      }
      if (level === 3 && spec === 0) {
        for (let i = 0; i < 5; i++) {
          ctx.save();
          ctx.rotate((i / 5) * Math.PI * 2 + 0.3);
          ctx.beginPath();
          ctx.moveTo(4, -4); ctx.lineTo(r - 1, 0); ctx.lineTo(4, 4); ctx.closePath();
          ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.85; ctx.fill(); ctx.globalAlpha = 1;
          ctx.restore();
        }
      }
      break;
    }
    case 'glut': {
      const blue = level === 3 && spec === 1;
      const inferno = level === 3 && spec === 0;
      const tank = blue ? '#3d76c9' : inferno ? '#e07a1f' : '#b8361f';
      const n = inferno ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const y = (i - (n - 1) / 2) * 11;
        rrect(ctx, -24, y - 5, 20, 10, 5);
        litFill(ctx, tank, -24, y - 5, -4, y + 5);
        rrect(ctx, -20, y - 1.2, 12, 2.4, 1);
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fill();
      }
      rrect(ctx, -8, -10, 20, 20, 5);
      litFill(ctx, '#5a4b40', -8, -10, 12, 10);
      barrel(ctx, 10, 0, 18 + L * 3 + (blue ? 6 : 0), 7, '#3b3633');
      rrect(ctx, 26 + L * 3 + (blue ? 6 : 0), -5.5, 6, 11, 2);
      litFill(ctx, '#77706a', 26, -5, 32, 5, 1.4);
      break;
    }
    case 'donner': {
      if (level === 3 && spec === 1) {
        rrect(ctx, -22, -9, 34, 18, 3);
        litFill(ctx, '#3e4a2f', -22, -9, 12, 9);
        // heavy rocket
        rrect(ctx, -14, -5, 44, 10, 5);
        litFill(ctx, '#d7d2c3', -14, -5, 30, 5);
        ctx.beginPath(); ctx.moveTo(28, -5); ctx.lineTo(38, 0); ctx.lineTo(28, 5); ctx.closePath();
        litFill(ctx, '#c23b25', 28, -5, 38, 5, 1.5);
        for (const s of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(-12, s * 5); ctx.lineTo(-18, s * 11); ctx.lineTo(-6, s * 5); ctx.closePath();
          ctx.fillStyle = '#7a7466'; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = INK; ctx.stroke();
        }
      } else {
        const pods = level === 3 ? 2 : 1;
        const rows = level === 3 ? 2 : L >= 1 ? 2 : 1;
        for (let p = 0; p < pods; p++) {
          const oy = pods === 2 ? (p ? 11 : -11) : 0;
          const h = 9 + rows * 8;
          rrect(ctx, -14, oy - h / 2, 32, h, 4);
          litFill(ctx, acc, -14, oy - h / 2, 18, oy + h / 2);
          for (let r = 0; r < rows; r++) for (let c = 0; c < 2; c++) {
            const y = oy - (rows - 1) * 4 + r * 8 + (c - 0.5) * 0;
            circle(ctx, 18, y + (c ? 0 : 0), 3.4);
            ctx.fillStyle = '#c23b25'; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = INK; ctx.stroke();
          }
          rrect(ctx, -10, oy - h / 2 + 2, 6, h - 4, 1.5);
          ctx.fillStyle = shade(acc, -0.35); ctx.fill();
        }
        circle(ctx, -6, 0, 6);
        radialFill(ctx, '#55603c', -6, 0, 6, 1.4);
      }
      break;
    }
    case 'funken': {
      const storm = level === 3 && spec === 0;
      const over = level === 3 && spec === 1;
      const rings = 2 + L + (storm ? 2 : 0);
      for (let i = 0; i < rings; i++) {
        const r = 20 - i * (16 / rings);
        circle(ctx, 0, 0, r);
        litFill(ctx, i % 2 ? '#a65a2a' : '#d9904d', -r, -r, r, r, 1.6, 0.35, -0.35);
      }
      if (storm) {
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
          circle(ctx, Math.cos(a) * 22, Math.sin(a) * 22, 6);
          litFill(ctx, '#d9904d', -6, -6, 6, 6, 1.4);
        }
      }
      if (over) {
        circle(ctx, 0, 0, 9);
        radialFill(ctx, '#5b3a8a', 0, 0, 9, 1.4);
      }
      break;
    }
    case 'lanze': {
      const focus = level === 3 && spec === 0;
      const prism = level === 3 && spec === 1;
      // housing
      rrect(ctx, -18, -12, 30, 24, 6);
      litFill(ctx, '#4a4044', -18, -12, 12, 12);
      // heat coils
      const coils = 2 + L + (focus ? 2 : 0);
      for (let i = 0; i < coils; i++) {
        const x = -14 + i * (22 / coils);
        for (const sd of [-1, 1]) {
          rrect(ctx, x, sd * 12 - 3, 4, 6, 1.5);
          ctx.fillStyle = '#c9783a'; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = INK; ctx.stroke();
        }
      }
      // emitter tube
      const len = 22 + L * 4 + (focus ? 10 : 0);
      barrel(ctx, 8, 0, len, focus ? 11 : 8, '#3d3a3e');
      for (let i = 0; i < 2 + L; i++) {
        rrect(ctx, 12 + i * (len / (2 + L)), -(focus ? 7.5 : 6), 3, focus ? 15 : 12, 1);
        ctx.fillStyle = acc; ctx.fill();
      }
      if (prism) {
        ctx.beginPath(); ctx.moveTo(8 + len, -9); ctx.lineTo(8 + len + 12, 0); ctx.lineTo(8 + len, 9); ctx.closePath();
        litFill(ctx, '#b8f0ff', 8 + len, -9, 20 + len, 9, 1.4);
      } else {
        circle(ctx, 8 + len, 0, focus ? 7 : 5);
        radialFill(ctx, '#ff9aa8', 8 + len, 0, focus ? 7 : 5, 1.2);
      }
      circle(ctx, -4, 0, 6);
      radialFill(ctx, acc, -4, 0, 6, 1.4);
      break;
    }
    case 'aetzer': {
      const plague = level === 3 && spec === 0;
      const diss = level === 3 && spec === 1;
      const liquid = plague ? '#9bff3a' : diss ? '#e8ff5a' : '#7fe04a';
      const tanks = diss ? 1 : plague ? 3 : 1 + Math.min(1, L);
      for (let i = 0; i < tanks; i++) {
        const y = (i - (tanks - 1) / 2) * 12;
        const r = diss ? 13 : 8 + L;
        circle(ctx, -12, y, r);
        litFill(ctx, '#d8e8d0', -12 - r, y - r, -12 + r, y + r, 1.6);
        // liquid level
        ctx.save(); circle(ctx, -12, y, r - 2); ctx.clip();
        ctx.fillStyle = liquid; ctx.fillRect(-12 - r, y - r * 0.2, r * 2, r * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(-12 - r * 0.5, y - r * 0.6, r * 0.4, r * 0.4);
        ctx.restore();
      }
      rrect(ctx, -4, -9, 16, 18, 4);
      litFill(ctx, '#55603a', -4, -9, 12, 9);
      barrel(ctx, 10, 0, 16 + L * 3, 8, '#4a4f3a');
      rrect(ctx, 24 + L * 3, -6, 6, 12, 2);
      litFill(ctx, '#7a8a4a', 24, -6, 30, 6, 1.4);
      if (plague) { glowDot(ctx, -12, 0, 10, '#9bff3a'); }
      break;
    }
    case 'hangar': {
      // radar mast (the dish spins in the dynamic layer)
      rrect(ctx, -9, -9, 18, 18, 4);
      litFill(ctx, acc, -9, -9, 9, 9);
      bolt(ctx, 0, 0, 2.5);
      break;
    }
    case 'leitstand': {
      const radar = level === 3 && spec === 1;
      const cmd = level === 3 && spec === 0;
      circle(ctx, 0, 0, 13 + L);
      litFill(ctx, '#8a7a4a', -14, -14, 14, 14, 1.6);
      if (cmd) {
        rrect(ctx, -12, -8, 24, 16, 3);
        litFill(ctx, '#3a3f44', -12, -8, 12, 8, 1.4);
        for (let i = 0; i < 3; i++) { ctx.fillStyle = i === 1 ? '#5cff9a' : '#ffd34a'; ctx.fillRect(-8 + i * 6, -4, 4, 3); }
      }
      circle(ctx, 0, 0, radar ? 5 : 4);
      ctx.fillStyle = '#2a2a2a'; ctx.fill();
      break;
    }
    case 'moerser': {
      const how = level === 3 && spec === 0;
      const clu = level === 3 && spec === 1;
      const bw = how ? 18 : 13 + L * 1.5;
      rrect(ctx, -16, -15, 26, 30, 5);
      litFill(ctx, acc, -16, -15, 10, 15);
      if (clu) {
        for (const s of [-1, 1]) {
          rrect(ctx, 0, s * 8 - 6, 26, 12, 3);
          litFill(ctx, '#45423a', 0, s * 8 - 6, 26, s * 8 + 6, 1.6);
          circle(ctx, 24, s * 8, 4.2); ctx.fillStyle = '#121010'; ctx.fill();
        }
      } else {
        rrect(ctx, -2, -bw / 2, 30 + (how ? 6 : 0), bw, bw / 2.5);
        litFill(ctx, '#45423a', -2, -bw / 2, -2, bw / 2, 1.8, 0.4, -0.45);
        circle(ctx, 26 + (how ? 6 : 0), 0, bw / 2 - 2);
        ctx.fillStyle = '#121010'; ctx.fill();
        rrect(ctx, 6, -bw / 2 - 2, 5, bw + 4, 1.5);
        litFill(ctx, '#57534a', 6, 0, 11, 0, 1.3);
      }
      bolt(ctx, -10, -9); bolt(ctx, -10, 9);
      break;
    }
  }
}

/** Dynamic per-frame overlays (spinning barrels, glows…). */
export function drawTurretDynamic(ctx: Ctx, type: TowerId, level: number, spec: number, time: number, spin: number, flash: number, firing: boolean) {
  const L = Math.min(level, 2);
  if (type === 'rattler') {
    const big = level === 3 && spec === 0;
    const n = big ? 6 : 3;
    const len = 28 + L * 3 + (big ? 6 : 0);
    const ph = time * (4 + spin * 40);
    for (let i = 0; i < n; i++) {
      const a = ph + (i / n) * Math.PI * 2;
      const y = Math.sin(a) * (big ? 6 : 4.5);
      const z = Math.cos(a);
      ctx.globalAlpha = 0.55 + z * 0.45;
      ctx.fillStyle = z > 0 ? '#9aa0a4' : '#2b2e30';
      ctx.fillRect(12, y - 1.3, len, 2.6);
    }
    ctx.globalAlpha = 1;
  } else if (type === 'glut') {
    const blue = level === 3 && spec === 1;
    const x = 32 + L * 3 + (blue ? 6 : 0);
    // pilot light
    const f = 0.7 + Math.sin(time * 30) * 0.3;
    glowDot(ctx, x + 2, 0, 6 * f + (firing ? 4 : 0), blue ? '#58a8ff' : '#ff8a2a');
  } else if (type === 'frost') {
    const r = 10 + L * 2;
    const p = 0.6 + Math.sin(time * 3) * 0.25 + flash * 1.2;
    ctx.globalCompositeOperation = 'lighter';
    glowDot(ctx, 0, 0, r * p + 4, level === 3 && spec === 1 ? '#7fb8ff' : '#7fe6ff');
    ctx.globalCompositeOperation = 'source-over';
  } else if (type === 'funken') {
    const over = level === 3 && spec === 1;
    const p = 0.7 + Math.sin(time * 8) * 0.15 + flash * 3;
    ctx.globalCompositeOperation = 'lighter';
    glowDot(ctx, 0, 0, (over ? 14 : 10) * p, over ? '#c07bff' : '#8fd4ff');
    // idle arcs
    if (Math.sin(time * 13.7) > 0.6) {
      ctx.strokeStyle = over ? '#e3c4ff' : '#cfeeff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      let a = time * 5;
      ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6);
      for (let i = 0; i < 4; i++) {
        a += 0.5;
        const r = 8 + i * 4;
        ctx.lineTo(Math.cos(a) * r + Math.sin(time * 50 + i) * 2, Math.sin(a) * r);
      }
      ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  } else if (type === 'lanze') {
    const p = 0.6 + Math.sin(time * 6) * 0.2 + (firing ? 0.6 : 0);
    const len = 22 + L * 4 + (level === 3 && spec === 0 ? 10 : 0);
    ctx.globalCompositeOperation = 'lighter';
    glowDot(ctx, 8 + len, 0, 7 * p, level === 3 && spec === 1 ? '#9fe8ff' : '#ff4a6a');
    ctx.globalCompositeOperation = 'source-over';
  } else if (type === 'hangar' || type === 'leitstand') {
    // rotating dish
    const big = type === 'leitstand' && level === 3 && spec === 1;
    const r = type === 'hangar' ? 11 : big ? 22 : 12 + L * 2;
    ctx.save();
    ctx.rotate(time * (type === 'hangar' ? 1.6 : big ? 0.9 : 1.3));
    ctx.beginPath();
    ctx.ellipse(r * 0.35, 0, r * 0.4, r, 0, -Math.PI / 2, Math.PI / 2);
    ctx.closePath();
    ctx.fillStyle = '#d8d2c2'; ctx.fill();
    ctx.lineWidth = 1.4; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = '#6a6458';
    ctx.fillRect(0, -1.5, r * 0.8, 3);
    ctx.restore();
    if (type === 'leitstand') {
      const blink = Math.sin(time * 4) > 0.3;
      ctx.globalCompositeOperation = 'lighter';
      glowDot(ctx, 0, 0, blink ? 8 : 4, '#ffd24a');
      ctx.globalCompositeOperation = 'source-over';
    }
  } else if (type === 'aetzer') {
    const p = 0.5 + Math.sin(time * 4) * 0.2;
    ctx.globalCompositeOperation = 'lighter';
    glowDot(ctx, -12, 0, 8 * p, '#8aff4a');
    ctx.globalCompositeOperation = 'source-over';
  }
}

/** Muzzle distance (from tower centre) for a muzzle flash */
export function muzzleLen(type: TowerId, level: number, spec: number): number {
  const L = Math.min(level, 2);
  switch (type) {
    case 'bolzer': return level === 3 ? (spec === 0 ? 50 : 38) : 28 + L * 4;
    case 'rattler': return 40 + L * 3 + (level === 3 && spec === 0 ? 6 : 0);
    case 'glut': return 34 + L * 3;
    case 'moerser': return 30;
    case 'lanze': return 30 + L * 4 + (level === 3 && spec === 0 ? 10 : 0);
    case 'aetzer': return 28 + L * 3;
    default: return 22;
  }
}
