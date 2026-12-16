import type { EnemyId } from '../data/types';
import { INK, circle, ellipse, glowDot, hazard, litFill, poly, radialFill, rrect, shade, type Ctx } from './draw';

const RUST = '#8c4a2b';
const IRON = '#4a4340';
const GLOW = '#ff3d8b';

export const ENEMY_FRAMES: Partial<Record<EnemyId, number>> = { drohne: 1, zeppelin: 1, mutter: 4, sturmfestung: 1, kesselwurm: 6 };
export const ENEMY_GLOW: Partial<Record<EnemyId, string>> = { glutkaefer: '#ff8a2a', hochofen: '#ff8a2a', heiler: '#5cff9a', schild: '#5ad1ff', rostkoenig: '#ff3d8b', stoerer: '#ffd24a', kesselwurm: '#ff7a1a', sturmfestung: '#7fc8ff', kaefermutter: '#5ad1ff', schleicher: '#c78bff' };

function legs(ctx: Ctx, n: number, len: number, spread: number, phase: number, body: number, col = '#2c2421', w = 2.4) {
  ctx.strokeStyle = col;
  ctx.lineWidth = w;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : i / (n - 1) - 0.5;
    const x = t * spread;
    const sw = Math.sin(phase * Math.PI * 2 + i * 2.1) * 4;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x, s * body * 0.5);
      ctx.lineTo(x + sw * s * 0.5 + 2, s * (body * 0.5 + len * 0.6));
      ctx.lineTo(x + sw * s + t * 6, s * (body * 0.5 + len));
      ctx.stroke();
    }
  }
}

function eyes(ctx: Ctx, x: number, y: number, r: number, color = GLOW, two = true) {
  if (two) {
    glowDot(ctx, x, y - r * 1.3, r * 2.2, color);
    glowDot(ctx, x, y + r * 1.3, r * 2.2, color);
  } else glowDot(ctx, x, y, r * 2.6, color);
}

/** Draw an enemy facing +x, `f` = animation phase 0..1 */
export function drawEnemy(ctx: Ctx, id: EnemyId, f: number) {
  switch (id) {
    case 'krabbler': {
      legs(ctx, 3, 9, 14, f, 12);
      ellipse(ctx, 0, 0, 12, 9);
      litFill(ctx, RUST, -10, -9, 10, 9);
      ctx.beginPath(); ctx.moveTo(-6, -7); ctx.lineTo(-6, 7); ctx.lineWidth = 1.4; ctx.strokeStyle = shade(RUST, -0.45); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(1, -8.5); ctx.lineTo(1, 8.5); ctx.stroke();
      ellipse(ctx, 9, 0, 5, 6);
      litFill(ctx, IRON, 5, -6, 13, 6, 1.6);
      eyes(ctx, 11, 0, 1.6);
      break;
    }
    case 'flitzer': {
      legs(ctx, 2, 12, 16, f, 8, '#2c2421', 2);
      ellipse(ctx, 0, 0, 14, 6);
      litFill(ctx, '#a8582a', -12, -6, 12, 6);
      ctx.fillStyle = '#e8b62c';
      ctx.fillRect(-8, -5.5, 3, 11);
      ctx.fillRect(-2, -5.8, 3, 11.6);
      ellipse(ctx, 12, 0, 5, 4);
      litFill(ctx, IRON, 8, -4, 16, 4, 1.4);
      eyes(ctx, 14, 0, 1.3, '#ffd23d');
      break;
    }
    case 'panzer': {
      legs(ctx, 3, 8, 20, f, 22, '#221c19', 3.2);
      poly(ctx, 6, 19, 0);
      litFill(ctx, '#5b5450', -18, -18, 18, 18, 2.4);
      poly(ctx, 6, 13, Math.PI / 6);
      litFill(ctx, '#6e6560', -12, -12, 12, 12, 1.6);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        circle(ctx, Math.cos(a) * 16, Math.sin(a) * 16, 1.6);
        ctx.fillStyle = '#b9a98a'; ctx.fill();
      }
      ctx.fillStyle = RUST;
      ctx.globalAlpha = 0.6;
      circle(ctx, -6, 5, 4); ctx.fill();
      circle(ctx, 4, -7, 3); ctx.fill();
      ctx.globalAlpha = 1;
      rrect(ctx, 14, -6, 8, 12, 3);
      litFill(ctx, IRON, 14, -6, 22, 6, 1.6);
      eyes(ctx, 20, 0, 1.5);
      break;
    }
    case 'schwarm': {
      const w = Math.sin(f * Math.PI * 2) * 0.5 + 0.5;
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = '#e9d7c0';
      ellipse(ctx, -1, -5, 6, 2.5 + w * 2, -0.3); ctx.fill();
      ellipse(ctx, -1, 5, 6, 2.5 + w * 2, 0.3); ctx.fill();
      ctx.globalAlpha = 1;
      ellipse(ctx, 0, 0, 7, 4.5);
      litFill(ctx, '#9b4d2c', -6, -4, 6, 4, 1.4);
      eyes(ctx, 5, 0, 1.1, GLOW, false);
      break;
    }
    case 'drohne': {
      for (const [x, y] of [[-9, -9], [9, -9], [-9, 9], [9, 9]]) {
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(x, y); ctx.lineWidth = 3; ctx.strokeStyle = '#2f2926'; ctx.stroke();
        circle(ctx, x, y, 7);
        ctx.fillStyle = 'rgba(220,220,210,0.18)'; ctx.fill();
        ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(20,20,20,0.5)'; ctx.stroke();
        circle(ctx, x, y, 2); ctx.fillStyle = '#2a2a2a'; ctx.fill();
      }
      poly(ctx, 4, 8, Math.PI / 4);
      litFill(ctx, RUST, -6, -6, 6, 6, 1.8);
      eyes(ctx, 4, 0, 1.6, GLOW, false);
      break;
    }
    case 'schild': {
      legs(ctx, 2, 9, 12, f, 14);
      rrect(ctx, -11, -9, 20, 18, 5);
      litFill(ctx, '#55606a', -11, -9, 9, 9);
      circle(ctx, -2, 0, 5);
      radialFill(ctx, '#5ad1ff', -2, 0, 5, 1.2);
      rrect(ctx, 8, -11, 5, 22, 2);
      litFill(ctx, '#3a4248', 8, -11, 13, 11, 1.4);
      eyes(ctx, 12, 0, 1.2, '#5ad1ff');
      break;
    }
    case 'brueter': {
      legs(ctx, 3, 8, 22, f, 22, '#2a201c', 3);
      ellipse(ctx, -2, 0, 18, 15);
      litFill(ctx, '#7a3f2c', -18, -15, 16, 15, 2.2);
      for (const [x, y, r] of [[-8, -6, 4.5], [-4, 7, 5], [5, -3, 4], [-12, 4, 3.5]]) {
        circle(ctx, x, y, r);
        radialFill(ctx, '#ff7ab0', x, y, r, 1.2);
      }
      ellipse(ctx, 15, 0, 6, 7);
      litFill(ctx, IRON, 9, -7, 21, 7, 1.6);
      eyes(ctx, 18, 0, 1.4);
      break;
    }
    case 'heiler': {
      legs(ctx, 2, 9, 12, f, 14);
      circle(ctx, 0, 0, 12);
      litFill(ctx, '#5d6b58', -12, -12, 12, 12);
      ctx.fillStyle = '#5cff9a';
      ctx.fillRect(-2, -7, 4, 14);
      ctx.fillRect(-7, -2, 14, 4);
      ctx.lineWidth = 1; ctx.strokeStyle = INK; ctx.strokeRect(-2, -7, 4, 14);
      // wrench arm
      ctx.lineWidth = 3; ctx.strokeStyle = '#8b8f92';
      ctx.beginPath(); ctx.moveTo(6, 8); ctx.lineTo(16, 12); ctx.stroke();
      circle(ctx, 17, 12, 3); ctx.lineWidth = 2; ctx.stroke();
      eyes(ctx, 10, -3, 1.2, '#5cff9a', false);
      break;
    }
    case 'glutkaefer': {
      legs(ctx, 3, 8, 16, f, 16, '#1a1412');
      ellipse(ctx, 0, 0, 14, 11);
      litFill(ctx, '#2b2220', -12, -11, 12, 11, 2);
      ctx.strokeStyle = '#ff8a2a';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-10, -2); ctx.lineTo(-4, 1); ctx.lineTo(2, -4); ctx.lineTo(8, -1);
      ctx.moveTo(-7, 6); ctx.lineTo(-1, 4); ctx.lineTo(4, 7);
      ctx.moveTo(-3, -8); ctx.lineTo(0, -4);
      ctx.stroke();
      ellipse(ctx, 12, 0, 5, 6);
      litFill(ctx, '#3a2a22', 8, -6, 16, 6, 1.4);
      eyes(ctx, 14, 0, 1.4, '#ffb03d');
      break;
    }
    case 'zeppelin': {
      ellipse(ctx, 0, 0, 26, 13);
      litFill(ctx, '#8a5a3a', -24, -13, 24, 13, 2.4);
      for (const x of [-14, -4, 6, 16]) {
        ctx.beginPath(); ctx.moveTo(x, -12.5); ctx.quadraticCurveTo(x + 2, 0, x, 12.5);
        ctx.lineWidth = 1.2; ctx.strokeStyle = shade('#8a5a3a', -0.4); ctx.stroke();
      }
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(-18, s * 8); ctx.lineTo(-30, s * 16); ctx.lineTo(-26, s * 4); ctx.closePath();
        litFill(ctx, IRON, -30, -16, -18, 16, 1.6);
      }
      rrect(ctx, -6, -4, 16, 8, 2);
      litFill(ctx, '#4b4644', -6, -4, 10, 4, 1.4);
      rrect(ctx, -4, -2, 4, 4, 1); ctx.fillStyle = '#ffcf6b'; ctx.fill();
      eyes(ctx, 22, 0, 1.6, GLOW, false);
      break;
    }
    case 'brecher': {
      // tracks
      for (const s of [-1, 1]) {
        rrect(ctx, -26, s * 18 - 7, 46, 14, 5);
        litFill(ctx, '#2d2a28', -26, s * 18 - 7, 20, s * 18 + 7, 2);
        for (let i = 0; i < 7; i++) {
          const x = -24 + ((i * 7 + f * 7) % 46);
          ctx.fillStyle = '#4a4542'; ctx.fillRect(x, s * 18 - 6, 2.5, 12);
        }
      }
      rrect(ctx, -22, -16, 34, 32, 6);
      litFill(ctx, '#c28a2a', -22, -16, 12, 16, 2.4);
      rrect(ctx, -18, -12, 14, 24, 3);
      litFill(ctx, '#3b4146', -18, -12, -4, 12, 1.6);
      ctx.fillStyle = '#ff3d8b'; ctx.globalAlpha = 0.7; ctx.fillRect(-16, -9, 10, 6); ctx.globalAlpha = 1;
      // arm + claw
      ctx.lineWidth = 7; ctx.strokeStyle = '#a3741f';
      ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(28, 4); ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(26, -8); ctx.lineTo(40, -6); ctx.lineTo(36, 0); ctx.lineTo(40, 8); ctx.lineTo(26, 12); ctx.closePath();
      litFill(ctx, '#55504c', 26, -8, 40, 12, 2);
      eyes(ctx, 12, 0, 2, GLOW);
      break;
    }
    case 'walze': {
      rrect(ctx, -30, -20, 40, 40, 6);
      litFill(ctx, '#47505a', -30, -20, 10, 20, 2.4);
      rrect(ctx, -24, -13, 18, 26, 3);
      litFill(ctx, '#2e3439', -24, -13, -6, 13, 1.6);
      // chimney
      circle(ctx, -18, -12, 5);
      radialFill(ctx, '#2a2a2a', -18, -12, 5, 1.4);
      // roller
      const g = f * 10;
      rrect(ctx, 10, -27, 22, 54, 10);
      litFill(ctx, '#6e6a66', 10, -27, 32, 27, 2.6, 0.45, -0.45);
      for (let i = 0; i < 6; i++) {
        const y = -24 + ((i * 9 + g) % 50);
        ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(12, y, 18, 2.5);
      }
      eyes(ctx, 6, 0, 2.2, GLOW);
      break;
    }
    case 'koloss': {
      legs(ctx, 2, 14, 26, f, 50, '#2a2320', 7);
      for (const s of [-1, 1]) {
        circle(ctx, 6, s * 30, 11);
        litFill(ctx, '#6a5a4c', -5, s * 30 - 11, 17, s * 30 + 11, 2.2);
        rrect(ctx, 10, s * 30 - 5, 18, 10, 3);
        litFill(ctx, '#55606a', 10, s * 30 - 5, 28, s * 30 + 5, 1.6);
      }
      poly(ctx, 7, 30, 0.2);
      litFill(ctx, '#7a5a3e', -28, -28, 28, 28, 2.6);
      // scrap plates
      for (const [x, y, w, h, c] of [[-20, -16, 16, 12, '#5a6d7a'], [-6, 6, 18, 14, '#a8643a'], [-22, 6, 12, 14, '#6e6e5a'], [2, -20, 14, 10, '#b89a5a']] as [number, number, number, number, string][]) {
        rrect(ctx, x, y, w, h, 2);
        litFill(ctx, c, x, y, x + w, y + h, 1.6);
      }
      circle(ctx, 14, 0, 9);
      radialFill(ctx, '#ff3d8b', 14, 0, 9, 2);
      glowDot(ctx, 14, 0, 16, GLOW);
      break;
    }
    case 'mutter': {
      legs(ctx, 4, 16, 40, f, 34, '#2a1f1c', 4);
      // egg sac
      ellipse(ctx, -22, 0, 22, 18);
      litFill(ctx, '#a05a4a', -42, -18, -2, 18, 2.4);
      for (const [x, y] of [[-30, -6], [-22, 8], [-14, -8], [-34, 6], [-18, 0]]) {
        circle(ctx, x, y, 4.5);
        radialFill(ctx, '#ffb0d0', x, y, 4.5, 1.2);
      }
      ellipse(ctx, 6, 0, 18, 16);
      litFill(ctx, '#6a3a2e', -12, -16, 24, 16, 2.4);
      ctx.strokeStyle = '#3a1f18'; ctx.lineWidth = 2;
      for (const x of [-2, 6, 14]) { ctx.beginPath(); ctx.moveTo(x, -15); ctx.lineTo(x, 15); ctx.stroke(); }
      ellipse(ctx, 26, 0, 9, 11);
      litFill(ctx, IRON, 17, -11, 35, 11, 2);
      // mandibles
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(32, s * 5); ctx.quadraticCurveTo(44, s * 8, 40, s * 1); ctx.lineWidth = 3; ctx.strokeStyle = '#2a2320'; ctx.stroke();
      }
      eyes(ctx, 30, 0, 2.4, GLOW);
      break;
    }
    case 'hochofen': {
      legs(ctx, 2, 14, 30, f, 52, '#1e1816', 8);
      rrect(ctx, -30, -30, 56, 60, 8);
      litFill(ctx, '#3a3430', -30, -30, 26, 30, 2.6);
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = '#2a2420'; ctx.fillRect(-26, -26 + i * 15, 48, 3);
      }
      // chimney
      circle(ctx, -18, -18, 8);
      radialFill(ctx, '#252220', -18, -18, 8, 1.8);
      circle(ctx, -18, -18, 4); ctx.fillStyle = '#ff8a2a'; ctx.fill();
      // furnace mouth
      rrect(ctx, 6, -14, 18, 28, 4);
      ctx.fillStyle = '#ffb03d'; ctx.fill(); ctx.lineWidth = 2.4; ctx.strokeStyle = INK; ctx.stroke();
      glowDot(ctx, 15, 0, 22, '#ff7a1a');
      for (let i = 0; i < 3; i++) { ctx.fillStyle = '#2a2420'; ctx.fillRect(6, -10 + i * 9, 18, 2.5); }
      break;
    }
    case 'schleicher': {
      // lean stalker with a cloak generator
      legs(ctx, 2, 11, 12, f, 10, '#241f2a', 2);
      ctx.beginPath();
      ctx.moveTo(16, 0); ctx.lineTo(4, -9); ctx.lineTo(-14, -7); ctx.lineTo(-18, 0); ctx.lineTo(-14, 7); ctx.lineTo(4, 9); ctx.closePath();
      litFill(ctx, '#4b3f5c', -18, -9, 16, 9, 1.8);
      // cloak fins
      for (const sd of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(-4, sd * 7); ctx.lineTo(-16, sd * 15); ctx.lineTo(-10, sd * 6); ctx.closePath();
        litFill(ctx, '#2e2638', -16, -15, -4, 15, 1.2);
      }
      circle(ctx, -6, 0, 4.5);
      radialFill(ctx, '#c78bff', -6, 0, 4.5, 1.2);
      eyes(ctx, 12, 0, 1.4, '#e0b8ff');
      break;
    }
    case 'stoerer': {
      legs(ctx, 3, 9, 18, f, 16, '#2a2320', 2.6);
      rrect(ctx, -16, -12, 30, 24, 5);
      litFill(ctx, '#5b4a30', -16, -12, 14, 12, 2);
      hazard(ctx, -14, -11, 8, 22);
      // dish antenna
      ellipse(ctx, 2, 0, 9, 11);
      litFill(ctx, '#c9c2b0', -7, -11, 11, 11, 1.6);
      ellipse(ctx, 4, 0, 4, 6); ctx.fillStyle = '#6a6458'; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(16, 0); ctx.stroke();
      glowDot(ctx, 16, 0, 7, '#ffd24a');
      break;
    }
    case 'graeber': {
      legs(ctx, 3, 8, 18, f, 18, '#2a201a', 3);
      ellipse(ctx, -2, 0, 16, 11);
      litFill(ctx, '#7a5a3a', -18, -11, 14, 11, 2);
      // segmented plates
      for (let i = 0; i < 3; i++) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-12 + i * 7, -10, 2.2, 20); }
      // drill
      ctx.beginPath(); ctx.moveTo(12, -8); ctx.lineTo(28, 0); ctx.lineTo(12, 8); ctx.closePath();
      litFill(ctx, '#b8b0a0', 12, -8, 28, 8, 1.8);
      ctx.strokeStyle = 'rgba(40,30,20,0.7)'; ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) {
        const x = 14 + i * 4 + (f * 4) % 4;
        ctx.beginPath(); ctx.moveTo(x, -7 + i * 2); ctx.lineTo(x + 3, 6 - i * 2); ctx.stroke();
      }
      eyes(ctx, 8, 0, 1.6, '#ffb03d');
      break;
    }
    case 'kaefermutter': {
      legs(ctx, 4, 14, 36, f, 40, '#201a18', 4.5);
      poly(ctx, 6, 30, 0);
      litFill(ctx, '#3d4a52', -30, -30, 30, 30, 2.6);
      poly(ctx, 6, 22, Math.PI / 6);
      litFill(ctx, '#5a6a72', -22, -22, 22, 22, 2);
      // shield emitter dome
      circle(ctx, -4, 0, 11);
      radialFill(ctx, '#5ad1ff', -4, 0, 11, 1.4);
      glowDot(ctx, -4, 0, 22, '#5ad1ff');
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        bolt2(ctx, Math.cos(a) * 25, Math.sin(a) * 25);
      }
      // mandibles
      for (const sd of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(24, sd * 8); ctx.quadraticCurveTo(38, sd * 10, 36, sd * 2); ctx.lineTo(28, sd * 4); ctx.closePath();
        litFill(ctx, '#8a8a80', 24, -10, 38, 10, 1.6);
      }
      eyes(ctx, 26, 0, 2, GLOW);
      break;
    }
    case 'kesselwurm': {
      // long segmented boiler worm (segments sway with the frame)
      const segs = 5;
      for (let i = segs - 1; i >= 0; i--) {
        const x = 22 - i * 15;
        const y = Math.sin(f * Math.PI * 2 + i * 1.1) * 5;
        const r = 20 - i * 1.6;
        circle(ctx, x, y, r);
        litFill(ctx, i % 2 ? '#6a4a34' : '#82583a', x - r, y - r, x + r, y + r, 2.4);
        // rivets band
        ctx.strokeStyle = 'rgba(30,20,14,0.6)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, r * 0.7, -1.2, 1.2); ctx.stroke();
        if (i > 0 && i % 2 === 0) { circle(ctx, x, y - r * 0.55, 4); ctx.fillStyle = '#2a201a'; ctx.fill(); glowDot(ctx, x, y - r * 0.55, 6, '#ff7a1a'); }
      }
      // drill head
      ctx.beginPath(); ctx.moveTo(34, -16); ctx.lineTo(62, 0); ctx.lineTo(34, 16); ctx.closePath();
      litFill(ctx, '#c9bfa8', 34, -16, 62, 16, 2);
      ctx.strokeStyle = 'rgba(40,30,20,0.6)'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) { const x = 38 + i * 6 + (f * 6) % 6; ctx.beginPath(); ctx.moveTo(x, -14 + i * 3); ctx.lineTo(x + 4, 13 - i * 3); ctx.stroke(); }
      eyes(ctx, 30, 0, 2.6, '#ff7a1a');
      break;
    }
    case 'sturmfestung': {
      // flying fortress: hull, four rotor pods, coil tower
      for (const [x, y] of [[-26, -30], [-26, 30], [22, -28], [22, 28]]) {
        circle(ctx, x, y, 15);
        ctx.fillStyle = 'rgba(200,220,230,0.18)'; ctx.fill();
        ctx.strokeStyle = 'rgba(30,30,30,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
        rrect(ctx, x - 5, y - 5, 10, 10, 2); litFill(ctx, '#4a5258', x - 5, y - 5, x + 5, y + 5, 1.4);
        ctx.strokeStyle = '#3a4046'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x * 0.5, y * 0.5); ctx.lineTo(x, y); ctx.stroke();
      }
      poly(ctx, 8, 34, Math.PI / 8);
      litFill(ctx, '#56606a', -34, -34, 34, 34, 2.8);
      rrect(ctx, -26, -14, 52, 28, 6);
      litFill(ctx, '#6e7882', -26, -14, 26, 14, 2);
      for (let i = 0; i < 4; i++) { ctx.fillStyle = 'rgba(255,220,140,0.85)'; ctx.fillRect(-20 + i * 11, -18, 5, 3); ctx.fillRect(-20 + i * 11, 15, 5, 3); }
      // tesla coil
      for (let i = 0; i < 3; i++) { circle(ctx, 4, 0, 13 - i * 4); litFill(ctx, i % 2 ? '#a65a2a' : '#d9904d', 4 - 13, -13, 4 + 13, 13, 1.5); }
      glowDot(ctx, 4, 0, 26, '#7fc8ff');
      // prow
      ctx.beginPath(); ctx.moveTo(30, -12); ctx.lineTo(48, 0); ctx.lineTo(30, 12); ctx.closePath();
      litFill(ctx, '#3f474e', 30, -12, 48, 12, 1.8);
      break;
    }
    case 'rostkoenig': {
      legs(ctx, 3, 16, 40, f, 56, '#22191a', 6);
      poly(ctx, 8, 36, Math.PI / 8);
      litFill(ctx, '#6a2e3a', -34, -34, 34, 34, 2.8);
      poly(ctx, 8, 26, 0);
      litFill(ctx, '#4a2028', -24, -24, 24, 24, 2);
      // spikes
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.save(); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(32, -5); ctx.lineTo(46, 0); ctx.lineTo(32, 5); ctx.closePath();
        litFill(ctx, '#8a7a6a', 32, -5, 46, 5, 1.6);
        ctx.restore();
      }
      // crown
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const r = i % 2 ? 9 : 16;
        i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      litFill(ctx, '#e0b040', -16, -16, 16, 16, 2);
      circle(ctx, 0, 0, 6);
      radialFill(ctx, GLOW, 0, 0, 6, 1.4);
      glowDot(ctx, 0, 0, 18, GLOW);
      eyes(ctx, 28, 0, 2.4, GLOW);
      break;
    }
  }
}

function bolt2(ctx: Ctx, x: number, y: number) {
  circle(ctx, x, y, 2.2);
  ctx.fillStyle = '#9aa0a4'; ctx.fill();
  ctx.lineWidth = 1; ctx.strokeStyle = INK; ctx.stroke();
}

export function enemySpriteSize(size: number): number {
  return Math.ceil(size * 2 * 2.3 + 16);
}
