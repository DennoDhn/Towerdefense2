import { Rng, hashString } from '../core/rng';
import type { MapDef, ThemeId, Vec } from '../data/types';
import { Path, roundCorners } from '../game/path';
import { PAD_RADIUS, ROAD_HALF } from '../game/game';
import { INK, circle, ellipse, hazard, litFill, poly, radialFill, rgba, rrect, shade, softShadow, bolt, type Ctx } from './draw';

export const WORLD_W = 1600;
export const WORLD_H = 900;
/** the background extends beyond the playfield so letterboxing shows terrain */
export const BG_X = -260, BG_Y = -160, BG_W = 2120, BG_H = 1220;

export interface Theme {
  ground: string;
  ground2: string;
  road: string;
  roadEdge: string;
  roadLine: string;
  pad: string;
  ambient: 'dust' | 'leaves' | 'snow' | 'embers' | 'rain' | 'spores' | 'storm';
  darkness: number;
  tint: string;
}

export const THEMES: Record<ThemeId, Theme> = {
  scrap: { ground: '#7a6544', ground2: '#5e4c33', road: '#4d433a', roadEdge: '#2f2822', roadLine: '#6b5e50', pad: '#8a8478', ambient: 'dust', darkness: 0, tint: '#ffb066' },
  delta: { ground: '#4f6340', ground2: '#3a4b30', road: '#6e5c45', roadEdge: '#3c3024', roadLine: '#8a7558', pad: '#8d8a7e', ambient: 'leaves', darkness: 0, tint: '#b6ff9a' },
  frost: { ground: '#dfe8ee', ground2: '#b7c8d6', road: '#8b939d', roadEdge: '#59616b', roadLine: '#a9b2bb', pad: '#9aa3ab', ambient: 'snow', darkness: 0, tint: '#bfe6ff' },
  forge: { ground: '#3a302b', ground2: '#2a221f', road: '#4f4540', roadEdge: '#1f1916', roadLine: '#6a5c54', pad: '#7d7670', ambient: 'embers', darkness: 0.32, tint: '#ff8a3a' },
  citadel: { ground: '#30333f', ground2: '#23252f', road: '#46424e', roadEdge: '#1c1b22', roadLine: '#5e5868', pad: '#7a7886', ambient: 'rain', darkness: 0.5, tint: '#c45cff' },
  swamp: { ground: '#3f4a2e', ground2: '#2c3522', road: '#5a5038', roadEdge: '#2a2418', roadLine: '#76694a', pad: '#868472', ambient: 'spores', darkness: 0.22, tint: '#a8ff5c' },
  storm: { ground: '#556058', ground2: '#3d4741', road: '#5c5a55', roadEdge: '#2a2927', roadLine: '#7c7a72', pad: '#8a8a84', ambient: 'storm', darkness: 0.38, tint: '#9fd2ff' },
};

export interface Light { x: number; y: number; r: number; color: string; flicker: number }
export interface Emitter { x: number; y: number; kind: 'smoke' | 'steam' | 'lava' | 'gas' }

export interface MapArt {
  canvas: HTMLCanvasElement;
  lights: Light[];
  emitters: Emitter[];
  lavaGlow: HTMLCanvasElement | null;
  water: Vec[][];
  scale: number;
  spawns: { x: number; y: number; a: number }[];
  exits: { x: number; y: number; a: number }[];
}

/** occupancy grid used to keep decorations off the road and pads */
class Occupancy {
  cell = 10;
  w = Math.ceil(BG_W / 10);
  h = Math.ceil(BG_H / 10);
  grid = new Uint8Array(this.w * this.h);
  mark(x: number, y: number, r: number) {
    const c = this.cell;
    for (let gy = Math.floor((y - r - BG_Y) / c); gy <= Math.ceil((y + r - BG_Y) / c); gy++) {
      for (let gx = Math.floor((x - r - BG_X) / c); gx <= Math.ceil((x + r - BG_X) / c); gx++) {
        if (gx < 0 || gy < 0 || gx >= this.w || gy >= this.h) continue;
        const cx = BG_X + gx * c + c / 2, cy = BG_Y + gy * c + c / 2;
        if ((cx - x) ** 2 + (cy - y) ** 2 <= r * r) this.grid[gy * this.w + gx] = 1;
      }
    }
  }
  free(x: number, y: number, r: number): boolean {
    const c = this.cell;
    for (let gy = Math.floor((y - r - BG_Y) / c); gy <= Math.ceil((y + r - BG_Y) / c); gy++) {
      for (let gx = Math.floor((x - r - BG_X) / c); gx <= Math.ceil((x + r - BG_X) / c); gx++) {
        if (gx < 0 || gy < 0 || gx >= this.w || gy >= this.h) continue;
        if (this.grid[gy * this.w + gx]) {
          const cx = BG_X + gx * c + c / 2, cy = BG_Y + gy * c + c / 2;
          if ((cx - x) ** 2 + (cy - y) ** 2 <= r * r) return false;
        }
      }
    }
    return true;
  }
}

/** extend first/last waypoint outward so the road runs off-screen */
function extended(wp: Vec[]): Vec[] {
  const out = wp.map((p) => ({ ...p }));
  const ext = (a: Vec, b: Vec) => {
    const dx = a.x - b.x, dy = a.y - b.y, l = Math.hypot(dx, dy) || 1;
    a.x += (dx / l) * 320;
    a.y += (dy / l) * 320;
  };
  ext(out[0], out[1]);
  ext(out[out.length - 1], out[out.length - 2]);
  return out;
}

function strokePoly(ctx: Ctx, pts: Vec[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
}

/** smooth closed-ish band (river/lava) along control points */
function bandPoints(ctrl: Vec[]): Vec[] {
  return roundCorners(ctrl, 160);
}

const RIVER: Vec[] = [{ x: -300, y: 860 }, { x: 180, y: 640 }, { x: 470, y: 600 }, { x: 820, y: 330 }, { x: 1150, y: 560 }, { x: 1500, y: 380 }, { x: 1900, y: 420 }];
const BOG: [number, number, number][] = [[140, 790, 70], [1000, 790, 90], [1590, 110, 75], [960, 70, 45]];
const LAVA: Vec[][] = [
  [{ x: -300, y: 380 }, { x: 120, y: 360 }, { x: 260, y: 440 }, { x: 560, y: 560 }, { x: 900, y: 520 }, { x: 1000, y: 420 }],
  [{ x: 1700, y: 120 }, { x: 1480, y: 230 }, { x: 1240, y: 120 }, { x: 1150, y: -200 }],
  [{ x: 1900, y: 860 }, { x: 1500, y: 860 }, { x: 1100, y: 980 }],
];

export function buildMapArt(map: MapDef, scale: number): MapArt {
  const theme = THEMES[map.theme];
  const rng = new Rng(hashString(map.id));
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(BG_W * scale);
  canvas.height = Math.ceil(BG_H * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.translate(-BG_X, -BG_Y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const lights: Light[] = [];
  const emitters: Emitter[] = [];
  const water: Vec[][] = [];
  const occ = new Occupancy();

  const paths = map.paths.map((p) => new Path(extended(p)));
  for (const p of paths) for (let i = 0; i < p.xs.length; i += 2) occ.mark(p.xs[i], p.ys[i], ROAD_HALF + 14);
  for (const pd of map.pads) occ.mark(pd.x, pd.y, PAD_RADIUS + 12);

  // ── ground
  ctx.fillStyle = theme.ground;
  ctx.fillRect(BG_X, BG_Y, BG_W, BG_H);
  for (let i = 0; i < 90; i++) {
    const x = rng.range(BG_X, BG_X + BG_W), y = rng.range(BG_Y, BG_Y + BG_H), r = rng.range(60, 260);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const c = rng.chance(0.5) ? theme.ground2 : shade(theme.ground, 0.12);
    g.addColorStop(0, rgba(toHex(c), rng.range(0.12, 0.3)));
    g.addColorStop(1, rgba(toHex(c), 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // grain
  for (let i = 0; i < 9000; i++) {
    const x = rng.range(BG_X, BG_X + BG_W), y = rng.range(BG_Y, BG_Y + BG_H);
    ctx.fillStyle = rng.chance(0.5) ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.06)';
    const s = rng.range(1, 3.2);
    ctx.fillRect(x, y, s, s);
  }

  // theme ground details
  if (map.theme === 'citadel') {
    // flagstones
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 2;
    for (let y = BG_Y; y < BG_Y + BG_H; y += 56) {
      const off = ((y / 56) % 2) * 40;
      for (let x = BG_X - off; x < BG_X + BG_W; x += 80) {
        ctx.strokeRect(x + rng.range(-2, 2), y, 80, 56);
      }
    }
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(255,255,255,${rng.range(0.02, 0.05)})`;
      ctx.fillRect(rng.range(BG_X, BG_X + BG_W), rng.range(BG_Y, BG_Y + BG_H), 78, 54);
    }
  }
  if (map.theme === 'forge') {
    // cooled cracks
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 70; i++) {
      let x = rng.range(BG_X, BG_X + BG_W), y = rng.range(BG_Y, BG_Y + BG_H);
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += rng.range(-40, 40); y += rng.range(-40, 40); ctx.lineTo(x, y); }
      ctx.stroke();
    }
  }
  if (map.theme === 'frost') {
    // drifts
    for (let i = 0; i < 40; i++) {
      const x = rng.range(BG_X, BG_X + BG_W), y = rng.range(BG_Y, BG_Y + BG_H);
      ellipse(ctx, x, y, rng.range(40, 120), rng.range(10, 26), rng.range(-0.3, 0.3));
      ctx.fillStyle = 'rgba(150,175,200,0.18)';
      ctx.fill();
      ellipse(ctx, x - 4, y - 4, rng.range(30, 90), rng.range(6, 16), rng.range(-0.3, 0.3));
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fill();
    }
  }

  // ── features: river / lava (under the road)
  let lavaGlow: HTMLCanvasElement | null = null;
  if (map.features?.includes('river')) {
    const pts = bandPoints(RIVER);
    water.push(pts);
    ctx.save();
    strokePoly(ctx, pts);
    ctx.lineWidth = 120; ctx.strokeStyle = '#3c4a2c'; ctx.stroke();
    ctx.lineWidth = 96; ctx.strokeStyle = '#6b6a48'; ctx.stroke();
    ctx.lineWidth = 84; ctx.strokeStyle = '#2b5a5c'; ctx.stroke();
    ctx.lineWidth = 50; ctx.strokeStyle = '#2f6a6c'; ctx.stroke();
    ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(120,200,200,0.18)'; ctx.stroke();
    ctx.restore();
    for (let i = 0; i < pts.length; i += 2) occ.mark(pts[i].x, pts[i].y, 60);
    // reeds along banks
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1];
      const a = Math.atan2(q.y - p.y, q.x - p.x);
      for (const s of [-1, 1]) {
        if (!rng.chance(0.55)) continue;
        const x = p.x - Math.sin(a) * s * 52, y = p.y + Math.cos(a) * s * 52;
        if (!occ.free(x, y, 6)) continue;
        reeds(ctx, x, y, rng);
      }
    }
  }
  if (map.features?.includes('bog')) {
    lavaGlow = document.createElement('canvas');
    const gs = 0.25;
    lavaGlow.width = Math.ceil(BG_W * gs);
    lavaGlow.height = Math.ceil(BG_H * gs);
    const lg = lavaGlow.getContext('2d')!;
    lg.scale(gs, gs);
    lg.translate(-BG_X, -BG_Y);
    for (const [bx, by, br] of BOG) {
      // irregular toxic pool built from overlapping blobs
      const blobs: [number, number, number][] = [];
      for (let i = 0; i < 7; i++) {
        const a = rng.next() * Math.PI * 2, d = rng.range(0, br * 0.45);
        blobs.push([bx + Math.cos(a) * d, by + Math.sin(a) * d * 0.7, br * rng.range(0.45, 0.7)]);
      }
      for (const [layer, col] of [[14, '#2c3320'], [6, '#4a5a2a'], [0, '#3d6a1c'], [-10, '#58901f']] as [number, string][]) {
        ctx.fillStyle = col;
        for (const [x, y, r] of blobs) { ctx.beginPath(); ctx.ellipse(x, y, r + layer, (r + layer) * 0.75, 0, 0, Math.PI * 2); ctx.fill(); }
      }
      // scum and bubbles
      for (let i = 0; i < 18; i++) {
        const [x, y, r] = blobs[i % blobs.length];
        const a = rng.next() * Math.PI * 2, d = rng.range(0, r * 0.7);
        ctx.fillStyle = rng.chance(0.5) ? 'rgba(190,255,90,0.35)' : 'rgba(40,60,20,0.4)';
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, rng.range(2, 7), 0, Math.PI * 2); ctx.fill();
      }
      const g = lg.createRadialGradient(bx, by, 0, bx, by, br * 1.6);
      g.addColorStop(0, 'rgba(150,255,60,0.5)');
      g.addColorStop(1, 'rgba(150,255,60,0)');
      lg.fillStyle = g;
      lg.beginPath(); lg.arc(bx, by, br * 1.6, 0, Math.PI * 2); lg.fill();
      occ.mark(bx, by, br + 20);
      water.push([{ x: bx, y: by }]);
      emitters.push({ x: bx, y: by, kind: 'gas' });
      lights.push({ x: bx, y: by, r: br * 1.5, color: '#9bff3a', flicker: 0.15 });
      // dead reeds around
      for (let i = 0; i < 6; i++) {
        const a = rng.next() * Math.PI * 2;
        const x = bx + Math.cos(a) * (br + 10), y = by + Math.sin(a) * (br + 10) * 0.75;
        if (occ.free(x, y, 6)) reeds(ctx, x, y, rng);
      }
    }
  }
  if (map.features?.includes('lava')) {
    lavaGlow = document.createElement('canvas');
    const gs = 0.25;
    lavaGlow.width = Math.ceil(BG_W * gs);
    lavaGlow.height = Math.ceil(BG_H * gs);
    const lg = lavaGlow.getContext('2d')!;
    lg.scale(gs, gs);
    lg.translate(-BG_X, -BG_Y);
    lg.lineCap = lg.lineJoin = 'round';
    for (const ctrl of LAVA) {
      const pts = bandPoints(ctrl);
      strokePoly(ctx, pts);
      ctx.lineWidth = 78; ctx.strokeStyle = '#1a1210'; ctx.stroke();
      ctx.lineWidth = 58; ctx.strokeStyle = '#7a1e08'; ctx.stroke();
      ctx.lineWidth = 40; ctx.strokeStyle = '#e0490f'; ctx.stroke();
      ctx.lineWidth = 18; ctx.strokeStyle = '#ffb347'; ctx.stroke();
      // crust plates
      for (let i = 0; i < pts.length; i += 3) {
        if (rng.chance(0.5)) {
          poly(ctx, 5, rng.range(6, 14), rng.next() * 6, pts[i].x + rng.range(-16, 16), pts[i].y + rng.range(-16, 16));
          ctx.fillStyle = 'rgba(40,20,14,0.85)';
          ctx.fill();
        }
      }
      strokePoly(lg, pts);
      lg.lineWidth = 140; lg.strokeStyle = 'rgba(255,90,20,0.25)'; lg.stroke();
      lg.lineWidth = 70; lg.strokeStyle = 'rgba(255,140,40,0.45)'; lg.stroke();
      for (let i = 0; i < pts.length; i += 2) occ.mark(pts[i].x, pts[i].y, 50);
      for (let i = 4; i < pts.length; i += 14) emitters.push({ x: pts[i].x, y: pts[i].y, kind: 'lava' });
    }
  }

  // ── road
  for (const p of paths) {
    const pts = p.points;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 18 * scale;
    ctx.shadowOffsetY = 4 * scale;
    strokePoly(ctx, pts);
    ctx.lineWidth = ROAD_HALF * 2 + 10;
    ctx.strokeStyle = theme.roadEdge;
    ctx.stroke();
    ctx.restore();
  }
  for (const p of paths) {
    strokePoly(ctx, p.points);
    ctx.lineWidth = ROAD_HALF * 2;
    ctx.strokeStyle = theme.road;
    ctx.stroke();
  }
  for (const p of paths) {
    strokePoly(ctx, p.points);
    ctx.lineWidth = ROAD_HALF * 2 - 18;
    ctx.strokeStyle = rgba(toHex(shade(theme.road, 0.08)), 0.7);
    ctx.stroke();
  }
  // tracks + texture
  for (const p of paths) {
    for (const off of [-13, 13]) {
      ctx.beginPath();
      for (let i = 0; i < p.xs.length; i++) {
        const j = Math.min(i + 1, p.xs.length - 1), k = Math.max(i - 1, 0);
        const a = Math.atan2(p.ys[j] - p.ys[k], p.xs[j] - p.xs[k]);
        const x = p.xs[i] - Math.sin(a) * off, y = p.ys[i] + Math.cos(a) * off;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(0,0,0,0.14)';
      ctx.stroke();
    }
    for (let i = 0; i < p.xs.length; i += 1) {
      if (!rng.chance(0.6)) continue;
      const j = Math.min(i + 1, p.xs.length - 1);
      const a = Math.atan2(p.ys[j] - p.ys[i], p.xs[j] - p.xs[i]);
      const o = rng.range(-ROAD_HALF + 4, ROAD_HALF - 4);
      const x = p.xs[i] - Math.sin(a) * o, y = p.ys[i] + Math.cos(a) * o;
      ctx.fillStyle = rng.chance(0.5) ? 'rgba(0,0,0,0.12)' : rgba(toHex(theme.roadLine), 0.35);
      const s = rng.range(1.5, 4);
      ctx.fillRect(x, y, s, s);
    }
    // edge stones
    if (map.theme === 'citadel' || map.theme === 'forge') {
      for (const off of [-ROAD_HALF - 2, ROAD_HALF + 2]) {
        for (let i = 0; i < p.xs.length; i += 4) {
          const j = Math.min(i + 1, p.xs.length - 1);
          const a = Math.atan2(p.ys[j] - p.ys[i], p.xs[j] - p.xs[i]);
          const x = p.xs[i] - Math.sin(a) * off, y = p.ys[i] + Math.cos(a) * off;
          ctx.save(); ctx.translate(x, y); ctx.rotate(a);
          ctx.fillStyle = map.theme === 'citadel' ? '#5a5666' : '#3a322e';
          ctx.fillRect(-6, -3, 12, 6);
          ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1; ctx.strokeRect(-6, -3, 12, 6);
          ctx.restore();
        }
      }
    }
  }
  // bridges over water
  if (water.length) {
    for (const p of paths) {
      for (let i = 0; i < p.xs.length; i += 3) {
        let wet = false;
        for (const w of water) for (const q of w) if ((q.x - p.xs[i]) ** 2 + (q.y - p.ys[i]) ** 2 < 46 * 46) { wet = true; break; }
        if (!wet) continue;
        const j = Math.min(i + 1, p.xs.length - 1);
        const a = Math.atan2(p.ys[j] - p.ys[i], p.xs[j] - p.xs[i]);
        ctx.save(); ctx.translate(p.xs[i], p.ys[i]); ctx.rotate(a);
        ctx.fillStyle = i % 2 ? '#8a6a44' : '#7a5c3a';
        ctx.fillRect(-6.5, -ROAD_HALF - 6, 13, ROAD_HALF * 2 + 12);
        ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 1.2;
        ctx.strokeRect(-6.5, -ROAD_HALF - 6, 13, ROAD_HALF * 2 + 12);
        ctx.restore();
      }
    }
  }

  // ── decorations
  const decoCount = 150;
  const kinds = DECOR[map.theme];
  for (let i = 0, tries = 0; i < decoCount && tries < 4000; tries++) {
    const k = rng.pick(kinds);
    const s = rng.range(0.75, 1.3);
    const x = rng.range(BG_X + 20, BG_X + BG_W - 20), y = rng.range(BG_Y + 20, BG_Y + BG_H - 20);
    const r = DECOR_R[k] * s;
    if (!occ.free(x, y, r)) continue;
    occ.mark(x, y, r * 0.8);
    drawDecor(ctx, k, x, y, s, rng, lights, emitters);
    i++;
  }
  // small tufts everywhere free
  if (map.theme === 'scrap' || map.theme === 'delta') {
    for (let i = 0; i < 500; i++) {
      const x = rng.range(BG_X, BG_X + BG_W), y = rng.range(BG_Y, BG_Y + BG_H);
      if (!occ.free(x, y, 6)) continue;
      tuft(ctx, x, y, rng, map.theme === 'delta' ? '#6f8a45' : '#8d8440');
    }
  }

  // ── pads
  for (const pd of map.pads) drawPad(ctx, pd.x, pd.y, theme);

  // ── spawn / exit set pieces
  const spawns: MapArt['spawns'] = [];
  const exits: MapArt['exits'] = [];
  const seenExit = new Set<string>();
  for (const wp of map.paths) {
    const s = edgePoint(wp[0], wp[1]);
    spawns.push(s);
    const e = edgePoint(wp[wp.length - 1], wp[wp.length - 2]);
    const key = `${Math.round(e.x)},${Math.round(e.y)}`;
    if (!seenExit.has(key)) { seenExit.add(key); exits.push(e); }
  }
  for (const e of exits) drawBastion(ctx, e.x, e.y, e.a, lights);

  // vignette
  const vg = ctx.createRadialGradient(WORLD_W / 2, WORLD_H / 2, 300, WORLD_W / 2, WORLD_H / 2, 1250);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = vg;
  ctx.fillRect(BG_X, BG_Y, BG_W, BG_H);

  return { canvas, lights, emitters, lavaGlow, water, scale, spawns, exits };
}

/** where the path crosses the playfield border, and its inward heading */
function edgePoint(outside: Vec, inside: Vec): { x: number; y: number; a: number } {
  const a = Math.atan2(inside.y - outside.y, inside.x - outside.x);
  let t = 0;
  const dx = inside.x - outside.x, dy = inside.y - outside.y;
  if (outside.x < 0) t = (0 - outside.x) / dx;
  else if (outside.x > WORLD_W) t = (WORLD_W - outside.x) / dx;
  else if (outside.y < 0) t = (0 - outside.y) / dy;
  else if (outside.y > WORLD_H) t = (WORLD_H - outside.y) / dy;
  return { x: outside.x + dx * t, y: outside.y + dy * t, a };
}

function toHex(c: string): string {
  if (c.startsWith('#')) return c;
  const m = c.match(/\d+/g)!.map(Number);
  return '#' + m.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('');
}

export function drawPad(ctx: Ctx, x: number, y: number, theme: Theme) {
  ctx.save();
  ctx.translate(x, y);
  softShadow(ctx, 3, 5, PAD_RADIUS + 4, PAD_RADIUS - 2, 0.35);
  poly(ctx, 8, PAD_RADIUS, Math.PI / 8);
  litFill(ctx, theme.pad, -PAD_RADIUS, -PAD_RADIUS, PAD_RADIUS, PAD_RADIUS, 2.4, 0.18, -0.3);
  poly(ctx, 8, PAD_RADIUS - 7, Math.PI / 8);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.stroke();
  // corner hazard marks
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate(i * Math.PI / 2 + Math.PI / 4);
    hazard(ctx, PAD_RADIUS - 17, -4, 10, 8);
    ctx.restore();
  }
  // socket
  circle(ctx, 0, 0, 9);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fill();
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    bolt(ctx, Math.cos(a) * 14, Math.sin(a) * 14, 1.6);
  }
  ctx.restore();
}

function drawBastion(ctx: Ctx, x: number, y: number, a: number, lights: Light[]) {
  // a points into the playfield; the bastion sits just inside the border across the road
  const cx = x + Math.cos(a) * 34, cy = y + Math.sin(a) * 34;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(a + Math.PI);
  softShadow(ctx, 8, 8, 70, 90, 0.5);
  for (const s of [-1, 1]) {
    rrect(ctx, -8, s * 46 - 22, 46, 44, 6);
    litFill(ctx, '#6c6a5e', -8, s * 46 - 22, 38, s * 46 + 22, 2.6);
    rrect(ctx, -2, s * 46 - 16, 34, 32, 4);
    litFill(ctx, '#545246', -2, s * 46 - 16, 32, s * 46 + 16, 1.6);
    circle(ctx, 15, s * 46, 7);
    radialFill(ctx, '#3a3c3e', 15, s * 46, 7, 1.6);
  }
  // gate
  rrect(ctx, 0, -24, 24, 48, 3);
  litFill(ctx, '#5a4632', 0, -24, 24, 24, 2.2);
  for (let i = 0; i < 5; i++) { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(2, -22 + i * 9.5, 20, 2); }
  hazard(ctx, -7, -24, 7, 48);
  ctx.restore();
  const px = -Math.sin(a), py = Math.cos(a);
  lights.push({ x: cx + px * 46, y: cy + py * 46, r: 55, color: '#ffcf6b', flicker: 0.1 });
  lights.push({ x: cx - px * 46, y: cy - py * 46, r: 55, color: '#ffcf6b', flicker: 0.1 });
}

type DecorKind = 'wreck' | 'tires' | 'barrel' | 'crate' | 'scrap' | 'rock' | 'tree' | 'pine' | 'stump' | 'lamp' | 'pillar' | 'pipe' | 'chimney' | 'ice' | 'skull' | 'bush' | 'puddle' | 'grate' | 'lily';

const DECOR: Record<ThemeId, DecorKind[]> = {
  scrap: ['wreck', 'wreck', 'tires', 'barrel', 'barrel', 'crate', 'scrap', 'scrap', 'rock', 'skull', 'puddle', 'bush'],
  delta: ['tree', 'tree', 'tree', 'bush', 'bush', 'rock', 'stump', 'barrel', 'crate', 'wreck'],
  frost: ['pine', 'pine', 'pine', 'pine', 'rock', 'rock', 'ice', 'crate', 'barrel', 'skull'],
  forge: ['pipe', 'chimney', 'grate', 'rock', 'rock', 'barrel', 'scrap', 'crate', 'skull'],
  citadel: ['lamp', 'lamp', 'pillar', 'pillar', 'puddle', 'crate', 'barrel', 'skull', 'rock', 'grate'],
  swamp: ['stump', 'stump', 'tree', 'bush', 'bush', 'puddle', 'puddle', 'barrel', 'wreck', 'pipe', 'rock'],
  storm: ['rock', 'rock', 'rock', 'lamp', 'pillar', 'wreck', 'crate', 'barrel', 'tires', 'scrap'],
};
const DECOR_R: Record<DecorKind, number> = {
  wreck: 40, tires: 18, barrel: 12, crate: 16, scrap: 22, rock: 18, tree: 38, pine: 30, stump: 14, lamp: 12,
  pillar: 22, pipe: 46, chimney: 26, ice: 34, skull: 20, bush: 20, puddle: 26, grate: 26, lily: 10,
};

function tuft(ctx: Ctx, x: number, y: number, rng: Rng, col: string) {
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + rng.range(-0.8, 0.8);
    const l = rng.range(4, 9);
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
  }
  ctx.stroke();
}

function reeds(ctx: Ctx, x: number, y: number, rng: Rng) {
  ctx.strokeStyle = '#7a8a48';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 7; i++) {
    const ox = rng.range(-8, 8);
    ctx.moveTo(x + ox, y);
    ctx.lineTo(x + ox + rng.range(-4, 4), y - rng.range(8, 16));
  }
  ctx.stroke();
  ctx.fillStyle = '#5a3a22';
  for (let i = 0; i < 3; i++) { ellipse(ctx, x + rng.range(-6, 6), y - rng.range(10, 15), 1.6, 3.5); ctx.fill(); }
}

function drawDecor(ctx: Ctx, k: DecorKind, x: number, y: number, s: number, rng: Rng, lights: Light[], emitters: Emitter[]) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  const rot = rng.range(0, Math.PI * 2);
  switch (k) {
    case 'wreck': {
      ctx.rotate(rot);
      softShadow(ctx, 4, 6, 40, 24, 0.45);
      const col = rng.pick(['#8a4a2b', '#5a6d7a', '#7a7a4a', '#6a3a3a']);
      for (const [wx, wy] of [[-20, -17], [18, -17], [-20, 17], [18, 17]]) { ellipse(ctx, wx, wy, 7, 4); ctx.fillStyle = '#1e1a18'; ctx.fill(); }
      rrect(ctx, -34, -17, 68, 34, 9);
      litFill(ctx, col, -34, -17, 34, 17);
      rrect(ctx, -12, -13, 28, 26, 5);
      litFill(ctx, shade(col, -0.15), -12, -13, 16, 13, 1.4);
      rrect(ctx, 14, -12, 6, 24, 2); ctx.fillStyle = 'rgba(30,40,45,0.85)'; ctx.fill();
      rrect(ctx, -16, -12, 5, 24, 2); ctx.fill();
      for (let i = 0; i < 4; i++) { circle(ctx, rng.range(-28, 28), rng.range(-12, 12), rng.range(3, 7)); ctx.fillStyle = 'rgba(110,50,25,0.6)'; ctx.fill(); }
      break;
    }
    case 'tires': {
      softShadow(ctx, 3, 4, 20, 16, 0.4);
      for (const [tx, ty] of [[-7, 4], [8, 3], [0, -8]]) {
        circle(ctx, tx, ty, 9); ctx.fillStyle = '#211d1b'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = INK; ctx.stroke();
        circle(ctx, tx, ty, 4); ctx.fillStyle = '#3a3532'; ctx.fill();
      }
      break;
    }
    case 'barrel': {
      softShadow(ctx, 2, 4, 13, 11, 0.4);
      const col = rng.pick(['#b8361f', '#3d6c9a', '#c9a227', '#5d7a3a', '#7a5a3a']);
      circle(ctx, 0, 0, 10);
      radialFill(ctx, col, 0, 0, 10);
      circle(ctx, 0, 0, 6.5); ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
      circle(ctx, 3, -2, 1.6); ctx.fillStyle = '#222'; ctx.fill();
      break;
    }
    case 'crate': {
      ctx.rotate(rot);
      softShadow(ctx, 3, 5, 18, 16, 0.4);
      rrect(ctx, -13, -13, 26, 26, 2);
      litFill(ctx, '#9a7444', -13, -13, 13, 13);
      ctx.strokeStyle = 'rgba(60,40,20,0.7)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-13, -13); ctx.lineTo(13, 13); ctx.moveTo(-13, 0); ctx.lineTo(13, 0); ctx.stroke();
      break;
    }
    case 'scrap': {
      softShadow(ctx, 3, 5, 24, 18, 0.4);
      for (let i = 0; i < 7; i++) {
        ctx.save();
        ctx.translate(rng.range(-12, 12), rng.range(-9, 9));
        ctx.rotate(rng.range(0, 6));
        poly(ctx, rng.int(3, 5), rng.range(5, 10), 0);
        litFill(ctx, rng.pick(['#6a6460', '#8a4a2b', '#5a6d7a', '#9a8a6a']), -8, -8, 8, 8, 1.3);
        ctx.restore();
      }
      break;
    }
    case 'rock': {
      softShadow(ctx, 3, 5, 18, 14, 0.4);
      ctx.beginPath();
      const n = rng.int(6, 9);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, r = rng.range(10, 16);
        i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.85) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r * 0.85);
      }
      ctx.closePath();
      litFill(ctx, '#7d7670', -14, -14, 14, 14, 1.8, 0.3, -0.35);
      break;
    }
    case 'tree': {
      softShadow(ctx, 10, 12, 40, 32, 0.45);
      const base = rng.pick(['#3f6a32', '#4a7a3a', '#356030']);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + rot, r = rng.range(12, 18);
        circle(ctx, Math.cos(a) * 14, Math.sin(a) * 12, r);
        radialFill(ctx, base, Math.cos(a) * 14, Math.sin(a) * 12, r, 1.8);
      }
      circle(ctx, -2, -3, 17);
      radialFill(ctx, shade(base, 0.1), -2, -3, 17, 1.8);
      break;
    }
    case 'pine': {
      softShadow(ctx, 10, 12, 30, 24, 0.4);
      for (let layer = 0; layer < 3; layer++) {
        const r = 26 - layer * 7;
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2 + rot + layer;
          const rr = i % 2 ? r * 0.62 : r;
          i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath();
        litFill(ctx, layer === 2 ? '#e9f1f5' : layer ? '#2f5a44' : '#244636', -r, -r, r, r, 1.6, 0.25, -0.3);
      }
      break;
    }
    case 'stump': {
      softShadow(ctx, 2, 4, 14, 12, 0.4);
      circle(ctx, 0, 0, 10);
      radialFill(ctx, '#7a5a3a', 0, 0, 10);
      circle(ctx, 0, 0, 6); ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.stroke();
      break;
    }
    case 'bush': {
      softShadow(ctx, 3, 5, 20, 16, 0.35);
      const base = rng.pick(['#5a7a3a', '#6a7a3a', '#4a6a34']);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + rot;
        circle(ctx, Math.cos(a) * 7, Math.sin(a) * 6, 9);
        radialFill(ctx, base, Math.cos(a) * 7, Math.sin(a) * 6, 9, 1.4);
      }
      break;
    }
    case 'lamp': {
      softShadow(ctx, 3, 5, 12, 10, 0.4);
      circle(ctx, 0, 0, 7);
      radialFill(ctx, '#3a3844', 0, 0, 7);
      const col = rng.pick(['#ff3d8b', '#5ad1ff', '#c45cff', '#ffcf6b']);
      circle(ctx, 0, 0, 3.5); ctx.fillStyle = col; ctx.fill();
      ctx.restore();
      lights.push({ x, y, r: 90 * s, color: col, flicker: 0.15 });
      return;
    }
    case 'pillar': {
      softShadow(ctx, 6, 8, 24, 20, 0.45);
      poly(ctx, 8, 18, Math.PI / 8);
      litFill(ctx, '#6a6676', -18, -18, 18, 18);
      poly(ctx, 8, 12, Math.PI / 8 + 0.3);
      litFill(ctx, '#7a768a', -12, -12, 12, 12, 1.4);
      break;
    }
    case 'pipe': {
      ctx.rotate(rot);
      softShadow(ctx, 4, 6, 46, 14, 0.4);
      rrect(ctx, -44, -8, 88, 16, 8);
      litFill(ctx, '#5a504a', -44, -8, -44, 8, 2, 0.4, -0.45);
      for (const px of [-30, 0, 30]) { rrect(ctx, px - 4, -10, 8, 20, 2); litFill(ctx, '#7a6a5a', px - 4, -10, px - 4, 10, 1.4); }
      break;
    }
    case 'chimney': {
      softShadow(ctx, 6, 8, 26, 22, 0.45);
      rrect(ctx, -20, -20, 40, 40, 4);
      litFill(ctx, '#5a3a2e', -20, -20, 20, 20);
      circle(ctx, 0, 0, 12);
      radialFill(ctx, '#2a2220', 0, 0, 12, 2);
      circle(ctx, 0, 0, 6); ctx.fillStyle = '#ff7a2a'; ctx.fill();
      ctx.restore();
      emitters.push({ x, y, kind: 'smoke' });
      lights.push({ x, y, r: 60, color: '#ff7a2a', flicker: 0.3 });
      return;
    }
    case 'grate': {
      ctx.rotate(Math.round(rot / (Math.PI / 2)) * (Math.PI / 2));
      rrect(ctx, -22, -22, 44, 44, 3);
      litFill(ctx, '#4a4a4e', -22, -22, 22, 22, 2);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      for (let i = -16; i <= 12; i += 7) ctx.fillRect(i, -18, 4, 36);
      break;
    }
    case 'ice': {
      ctx.rotate(rot);
      ellipse(ctx, 0, 0, 34, 20);
      ctx.fillStyle = 'rgba(170,215,240,0.75)'; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-18, -6); ctx.lineTo(10, -10); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2; ctx.stroke();
      break;
    }
    case 'skull': {
      // flattened, burnt-out remains of a rust-bug
      ctx.rotate(rot);
      ellipse(ctx, 0, 0, 16, 11);
      ctx.fillStyle = 'rgba(20,16,14,0.35)'; ctx.fill();
      ctx.strokeStyle = 'rgba(60,56,52,0.9)'; ctx.lineWidth = 2;
      for (const [lx, ly] of [[-7, 8], [3, 9], [-5, -8], [6, -9], [10, 2]]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(lx, ly); ctx.stroke(); }
      poly(ctx, 5, 7, rot, 0, 0);
      ctx.fillStyle = '#4a4542'; ctx.fill();
      ctx.lineWidth = 1; ctx.strokeStyle = INK; ctx.stroke();
      break;
    }
    case 'puddle': {
      ctx.rotate(rot);
      ellipse(ctx, 0, 0, 26, 14);
      ctx.fillStyle = 'rgba(20,22,30,0.5)'; ctx.fill();
      ellipse(ctx, -6, -3, 14, 5);
      ctx.fillStyle = 'rgba(160,170,220,0.12)'; ctx.fill();
      break;
    }
    case 'lily': {
      circle(ctx, 0, 0, 7);
      ctx.fillStyle = '#4a7a3a'; ctx.fill();
      break;
    }
  }
  ctx.restore();
}
