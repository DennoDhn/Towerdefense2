import { TAU, clamp, easeOutBack } from '../core/math';
import type { Game } from '../game/game';
import { INTERRUPT_STUN, PAD_RADIUS } from '../game/game';
import type { Enemy, FxEvent, Tower } from '../game/types';
import type { EnemyId, TowerId } from '../data/types';
import { ENEMIES } from '../data/enemies';
import { TOWERS } from '../data/towers';
import { SpriteCache, blit, rgba, type Ctx } from './draw';
import { drawTowerBase, drawTurret, drawTurretDynamic, muzzleLen, TOWER_COLORS } from './towerArt';
import { ENEMY_FRAMES, ENEMY_GLOW, drawEnemy, enemySpriteSize } from './enemyArt';
import { Particles, PT, glowSprite } from './particles';
import { BG_H, BG_W, BG_X, BG_Y, THEMES, WORLD_H, WORLD_W, buildMapArt, type MapArt, type Theme } from './mapArt';

export interface Settings {
  shake: boolean;
  dmgNumbers: boolean;
  quality: 'high' | 'low';
}

export interface UiOverlay {
  selectedPad: number;
  hoverPad: number;
  preview: { type: TowerId; pad: number } | null;
  ability: { id: string; x: number; y: number; r: number; valid: boolean } | null;
  showRange: boolean;
}

interface Beam { pts: number[]; life: number; max: number; color: string; width: number; jag: number }
interface FloatText { x: number; y: number; text: string; color: string; life: number; max: number; size: number }

const ENEMY_COLORS = ['#8c4a2b', '#4a4340', '#5a2e1c', '#b8743a'];

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: Ctx;
  dpr = 1;
  w = 0;
  h = 0;
  scale = 1;
  ox = 0;
  oy = 0;
  sprites = new SpriteCache();
  particles = new Particles();
  art: MapArt | null = null;
  theme: Theme = THEMES.scrap;
  private game: Game | null = null;
  private decals!: HTMLCanvasElement;
  private dctx!: Ctx;
  private light!: HTMLCanvasElement;
  private lctx!: Ctx;
  private beams: Beam[] = [];
  private texts: FloatText[] = [];
  private shake = 0;
  private shakeX = 0;
  private shakeY = 0;
  private time = 0;
  private ambientT = 0;
  private flashRed = 0;
  private flashWhite = 0;
  private lightning = 0;
  settings: Settings = { shake: true, dmgNumbers: true, quality: 'high' };
  private artKey = '';

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.decals = document.createElement('canvas');
    this.decals.width = WORLD_W / 2;
    this.decals.height = WORLD_H / 2;
    this.dctx = this.decals.getContext('2d')!;
    this.dctx.scale(0.5, 0.5);
    this.light = document.createElement('canvas');
    this.light.width = Math.ceil(BG_W / 5);
    this.light.height = Math.ceil(BG_H / 5);
    this.lctx = this.light.getContext('2d')!;
    this.resize();
  }

  /** dynamic resolution: drops when the device cannot hold the frame rate */
  resScale = 1;
  private frameEma = 16.7;
  private slowT = 0;
  private fastT = 0;
  private capFrames = 0;
  private seenFrames = 0;

  /**
   * Called once per displayed frame with the real frame interval. If frames are
   * consistently slow (and not simply capped at 30 Hz by a battery saver) the
   * backing-store resolution steps down; it steps back up once there is headroom.
   */
  monitor(ms: number) {
    if (ms <= 0 || ms > 250) return; // tab switch / breakpoint
    this.frameEma += (ms - this.frameEma) * 0.08;
    this.seenFrames++;
    if (ms > 31 && ms < 36) this.capFrames++;
    if (this.seenFrames > 240) { this.seenFrames = 0; this.capFrames = 0; }
    const capped = this.seenFrames > 60 && this.capFrames / this.seenFrames > 0.75;
    const sec = ms / 1000;
    if (this.frameEma > 21 && !capped) { this.slowT += sec; this.fastT = 0; }
    else if (this.frameEma < 15) { this.fastT += sec; this.slowT = 0; }
    else { this.slowT = Math.max(0, this.slowT - sec); this.fastT = 0; }
    if (this.slowT > 1.5 && this.resScale > 0.6) {
      this.resScale = Math.max(0.6, Math.round((this.resScale - 0.15) * 100) / 100);
      this.slowT = 0;
      this.resize();
    } else if (this.fastT > 8 && this.resScale < 1) {
      this.resScale = Math.min(1, Math.round((this.resScale + 0.15) * 100) / 100);
      this.fastT = 0;
      this.resize();
    }
  }

  /** particle budget factor under load: many enemies → fewer cosmetic particles */
  get fxBudget() {
    const n = this.game?.enemies.length ?? 0;
    return n < 90 ? 1 : Math.max(0.3, 1 - (n - 90) / 200);
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2) * this.resScale;
    const r = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, r.width);
    this.h = Math.max(1, r.height);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.scale = Math.min(this.w / WORLD_W, this.h / WORLD_H);
    this.ox = (this.w - WORLD_W * this.scale) / 2;
    this.oy = (this.h - WORLD_H * this.scale) / 2;
    this.sprites.setScale(this.scale * this.dpr * (this.settings.quality === 'low' ? 0.75 : 1));
    if (this.game) this.ensureArt(this.game);
  }

  private ensureArt(g: Game) {
    const s = Math.min(1.6, Math.max(0.5, this.scale * this.dpr * (this.settings.quality === 'low' ? 0.7 : 1)));
    const q = Math.round(s * 4) / 4;
    const key = g.cfg.map.id + '@' + q;
    if (key === this.artKey) return;
    this.artKey = key;
    this.art = buildMapArt(g.cfg.map, q);
  }

  setGame(g: Game) {
    this.game = g;
    this.theme = THEMES[g.cfg.map.theme];
    this.artKey = '';
    this.ensureArt(g);
    this.dctx.clearRect(0, 0, WORLD_W, WORLD_H);
    this.particles.list.length = 0;
    this.beams.length = 0;
    this.texts.length = 0;
    this.particles.max = this.settings.quality === 'low' ? 900 : 2400;
    // pre-warm ambient
    for (let i = 0; i < 120; i++) this.ambient(1 / 30);
  }

  screenToWorld(x: number, y: number) {
    return { x: (x - this.ox) / this.scale, y: (y - this.oy) / this.scale };
  }
  worldToScreen(x: number, y: number) {
    return { x: this.ox + x * this.scale, y: this.oy + y * this.scale };
  }

  addShake(a: number) {
    if (this.settings.shake) this.shake = Math.min(18, this.shake + a);
  }

  text(x: number, y: number, text: string, color: string, size = 18, life = 1) {
    if (this.texts.length > 60) this.texts.shift();
    // Bungee has no sharp s
    this.texts.push({ x, y, text: text.replace(/ß/g, 'ss'), color, life, max: life, size });
  }

  // ───────────────────────────── FX events ─────────────────────────────

  handleFx(ev: FxEvent) {
    const P = this.particles;
    const rnd = Math.random;
    const lowQ = this.settings.quality === 'low';
    switch (ev.t) {
      case 'shot': {
        const t = ev.tower;
        if (t.def.kind === 'gun' || t.def.kind === 'minigun') {
          const ml = muzzleLen(t.type, t.level, t.spec);
          const sideOff = t.stats.barrels === 2 ? (t.barrel ? 6 : -6) : 0;
          const mx = t.x + Math.cos(t.angle) * ml - Math.sin(t.angle) * sideOff;
          const my = t.y + Math.sin(t.angle) * ml + Math.cos(t.angle) * sideOff;
          P.spawn(PT.Flash, mx, my, 0, 0, 0.06, t.def.kind === 'minigun' ? 10 : t.spec === 0 && t.level === 3 ? 22 : 15, '#ffd27a');
          if (!lowQ) {
            const ca = t.angle + Math.PI / 2 + rnd() * 0.5;
            P.spawn(PT.Casing, t.x, t.y, Math.cos(ca) * 60, Math.sin(ca) * 60, 0.9, 1, '#e6c25a', { vz: 90 + rnd() * 50, vr: 20 });
            if (rnd() < 0.5) P.spawn(PT.Smoke, mx, my, Math.cos(t.angle) * 30, Math.sin(t.angle) * 30, 0.5, 6, '#c9c2b8', { grow: 18, drag: 3, alpha: 0.5 });
          }
        } else if (t.def.kind === 'drone') {
          P.spawn(PT.Flash, ev.x + Math.cos(ev.a) * 8, ev.y + Math.sin(ev.a) * 8, 0, 0, 0.05, 9, '#ffd27a');
        } else if (t.def.kind === 'tesla') {
          P.spawn(PT.Flash, t.x, t.y - 4, 0, 0, 0.15, 30, t.spec === 1 && t.level === 3 ? '#c07bff' : '#8fd4ff');
        }
        break;
      }
      case 'tracer':
        this.beams.push({ pts: [ev.x1, ev.y1, ev.x2, ev.y2], life: ev.heavy ? 0.14 : 0.05, max: ev.heavy ? 0.14 : 0.05, color: ev.heavy ? '#fff2c4' : '#ffd27a', width: ev.heavy ? 3 : 1.3, jag: 0 });
        break;
      case 'hit': {
        const n = ev.kind === 'sniper' ? 10 : 3;
        for (let i = 0; i < n; i++) {
          const a = rnd() * TAU, sp = 80 + rnd() * 160;
          P.spawn(PT.Spark, ev.x, ev.y, Math.cos(a) * sp, Math.sin(a) * sp, 0.15 + rnd() * 0.1, 1.4, '#ffd27a', { drag: 4 });
        }
        if (ev.kind === 'sniper') P.spawn(PT.Flash, ev.x, ev.y, 0, 0, 0.12, 22, '#fff2c4');
        break;
      }
      case 'explode': this.explosion(ev.x, ev.y, ev.r, ev.big); break;
      case 'chain':
        this.beams.push({ pts: ev.pts, life: 0.2, max: 0.2, color: ev.heavy ? '#d9a8ff' : '#a8e4ff', width: ev.heavy ? 3.2 : 2.2, jag: 9 });
        for (let i = 2; i < ev.pts.length; i += 2) {
          P.spawn(PT.Flash, ev.pts[i], ev.pts[i + 1], 0, 0, 0.18, 16, ev.heavy ? '#c07bff' : '#7fc8ff');
          for (let k = 0; k < 3; k++) {
            const a = rnd() * TAU;
            P.spawn(PT.Spark, ev.pts[i], ev.pts[i + 1], Math.cos(a) * 140, Math.sin(a) * 140, 0.15, 1.2, '#cfeeff', { drag: 5 });
          }
        }
        break;
      case 'pulse': {
        P.spawn(PT.Ring, ev.x, ev.y, 0, 0, 0.5, ev.r, ev.freeze ? '#ffffff' : '#9ae8ff', { vr: ev.freeze ? 6 : 4, alpha: 0.8 });
        P.spawn(PT.Flash, ev.x, ev.y, 0, 0, 0.3, 50, '#7fe6ff', { alpha: 0.6 });
        const n = lowQ ? 8 : 18;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + rnd() * 0.3, sp = ev.r * (1.2 + rnd() * 0.8);
          P.spawn(PT.Shard, ev.x, ev.y, Math.cos(a) * sp, Math.sin(a) * sp, 0.4 + rnd() * 0.2, 3 + rnd() * 2, '#bff4ff', { drag: 3 });
        }
        break;
      }
      case 'death': this.death(ev.e); break;
      case 'leak':
        this.flashRed = 0.5;
        this.addShake(6);
        for (let i = 0; i < 16; i++) {
          const a = rnd() * TAU;
          P.spawn(PT.Spark, ev.e.x, ev.e.y, Math.cos(a) * 200, Math.sin(a) * 200, 0.3, 2, '#ff4a4a', { drag: 3 });
        }
        break;
      case 'gold':
        this.text(ev.x, ev.y, `+${ev.n}`, '#ffd34a', ev.n >= 50 ? 24 : 16, 0.9);
        break;
      case 'dmg':
        if (this.settings.dmgNumbers) this.text(ev.x + (rnd() - 0.5) * 14, ev.y, String(ev.n), ev.crit ? '#ff5a3d' : '#ffffff', ev.crit ? 24 : 17, 0.8);
        break;
      case 'build':
      case 'upgrade': {
        P.spawn(PT.Ring, ev.x, ev.y, 0, 0, 0.5, PAD_RADIUS + 20, ev.t === 'upgrade' ? '#ffd34a' : '#e8dcc0', { vr: 4, alpha: 0.9 });
        for (let i = 0; i < 16; i++) {
          const a = rnd() * TAU;
          P.spawn(PT.Smoke, ev.x + Math.cos(a) * 30, ev.y + Math.sin(a) * 30, Math.cos(a) * 50, Math.sin(a) * 50, 0.7, 10, '#b8ad98', { grow: 14, drag: 2, alpha: 0.6 });
        }
        if (ev.t === 'upgrade') {
          for (let i = 0; i < 22; i++) {
            const a = rnd() * TAU, r = rnd() * 30;
            P.spawn(PT.Ember, ev.x + Math.cos(a) * r, ev.y + Math.sin(a) * r, (rnd() - 0.5) * 40, -60 - rnd() * 90, 0.8 + rnd() * 0.5, 3 + rnd() * 2, '#ffd34a', { drag: 1 });
          }
          this.addShake(1.5);
        }
        break;
      }
      case 'sell':
        for (let i = 0; i < 14; i++) {
          const a = rnd() * TAU;
          P.spawn(PT.Debris, ev.x, ev.y, Math.cos(a) * 120, Math.sin(a) * 120, 1, 6, '#6a6460', { vz: 150, vr: 10 });
        }
        break;
      case 'rank':
        this.text(ev.tower.x, ev.tower.y - 46, '★ Veteran ' + 'I'.repeat(ev.tower.rank), '#ffd34a', 17, 1.6);
        P.spawn(PT.Ring, ev.tower.x, ev.tower.y, 0, 0, 0.7, 60, '#ffd34a', { vr: 5 });
        break;
      case 'boss':
        this.addShake(8);
        break;
      case 'phase':
        this.addShake(10);
        P.spawn(PT.Ring, ev.e.x, ev.e.y, 0, 0, 0.8, 160, '#ff3d8b', { vr: 8 });
        P.spawn(PT.Flash, ev.e.x, ev.e.y, 0, 0, 0.4, 120, '#ff3d8b');
        break;
      case 'shieldbreak':
        for (let i = 0; i < 14; i++) {
          const a = rnd() * TAU, sp = 100 + rnd() * 120;
          P.spawn(PT.Shard, ev.e.x, ev.e.y, Math.cos(a) * sp, Math.sin(a) * sp, 0.45, 3, '#5ad1ff', { drag: 3 });
        }
        P.spawn(PT.Ring, ev.e.x, ev.e.y, 0, 0, 0.35, ev.e.def.size * 2.2, '#5ad1ff', { vr: 3 });
        break;
      case 'launch':
        if (ev.kind === 'mortar') {
          P.spawn(PT.Flash, ev.x, ev.y, 0, 0, 0.15, 40, '#ffb35a');
          for (let i = 0; i < 8; i++) {
            const a = rnd() * TAU;
            P.spawn(PT.Smoke, ev.x, ev.y, Math.cos(a) * 60, Math.sin(a) * 60, 1, 12, '#a8a090', { grow: 20, drag: 2, alpha: 0.7 });
          }
          this.addShake(1.2);
        } else if (ev.kind === 'acid') {
          for (let i = 0; i < 4; i++) P.spawn(PT.Bubble, ev.x, ev.y, (rnd() - 0.5) * 40, (rnd() - 0.5) * 40, 0.4, 3, '#a8ff5c');
        } else {
          for (let i = 0; i < 5; i++) {
            const a = rnd() * TAU;
            P.spawn(PT.Smoke, ev.x, ev.y, Math.cos(a) * 40, Math.sin(a) * 40, 0.8, 8, '#bdb5a8', { grow: 16, drag: 2, alpha: 0.6 });
          }
        }
        break;
      case 'ability':
        if (ev.id === 'emp') {
          P.spawn(PT.Ring, ev.x, ev.y, 0, 0, 0.7, 170, '#7fe0ff', { vr: 10 });
          P.spawn(PT.Ring, ev.x, ev.y, 0, 0, 0.9, 150, '#ffffff', { vr: 4 });
          P.spawn(PT.Flash, ev.x, ev.y, 0, 0, 0.5, 170, '#5ad1ff');
          this.addShake(6);
        } else if (ev.id === 'airstrike') {
          this.text(ev.x, ev.y - 30, 'Luftschlag!', '#ffb35a', 18, 1);
        } else if (ev.id === 'barricade') {
          for (let i = 0; i < 18; i++) {
            const a = rnd() * TAU;
            P.spawn(PT.Smoke, ev.x, ev.y, Math.cos(a) * 70, Math.sin(a) * 70, 0.8, 10, '#a8a090', { grow: 16, drag: 2 });
          }
          this.addShake(3);
        }
        break;
      case 'victory':
        for (let i = 0; i < 6; i++) setTimeout(() => this.fireworks(), i * 300);
        break;
      case 'telegraph':
        this.text(ev.tg.boss.x, ev.tg.boss.y - ev.tg.boss.def.size - 34, '⚠ ' + ev.tg.name, '#ff6a4a', 19, ev.tg.T + 0.4);
        break;
      case 'bossability': {
        if (ev.kind === 'disable') {
          // lightning / heat strike onto the tower cluster
          const pts: number[] = [ev.x + (rnd() - 0.5) * 40, ev.y - 420];
          for (let i = 1; i <= 7; i++) pts.push(ev.x + (rnd() - 0.5) * 50 * (1 - i / 8), ev.y - 420 + i * 60);
          this.beams.push({ pts, life: 0.3, max: 0.3, color: '#e8f4ff', width: 5, jag: 14 });
          P.spawn(PT.Flash, ev.x, ev.y, 0, 0, 0.5, ev.r * 1.6, '#9fd2ff');
          P.spawn(PT.Ring, ev.x, ev.y, 0, 0, 0.6, ev.r, '#ffffff', { vr: 6 });
          this.flashWhite = 0.25;
          this.addShake(10);
        } else if (ev.kind === 'quake') {
          P.spawn(PT.Ring, ev.x, ev.y, 0, 0, 0.7, ev.r, '#c9a870', { vr: 8 });
          P.spawn(PT.Ring, ev.x, ev.y, 0, 0, 1, ev.r * 1.2, '#8a7050', { vr: 4 });
          for (let i = 0; i < (lowQ ? 10 : 30); i++) {
            const a = rnd() * TAU, r = rnd() * ev.r;
            P.spawn(PT.Debris, ev.x + Math.cos(a) * r, ev.y + Math.sin(a) * r, Math.cos(a) * 60, Math.sin(a) * 60, 0.9, 3 + rnd() * 4, '#5a4a38', { vz: 120 + rnd() * 160, vr: 10 });
            if (i % 3 === 0) P.spawn(PT.Smoke, ev.x + Math.cos(a) * r, ev.y + Math.sin(a) * r, 0, -20, 1.2, 14, '#8a7a60', { grow: 20, alpha: 0.6 });
          }
          this.addShake(14);
          // ground cracks decal
          const d = this.dctx;
          d.strokeStyle = 'rgba(20,14,10,0.35)';
          d.lineWidth = 3;
          for (let i = 0; i < 7; i++) {
            let a = rnd() * TAU, x = ev.x, y = ev.y;
            d.beginPath(); d.moveTo(x, y);
            for (let k = 0; k < 5; k++) { a += (rnd() - 0.5) * 0.8; x += Math.cos(a) * ev.r * 0.18; y += Math.sin(a) * ev.r * 0.18; d.lineTo(x, y); }
            d.stroke();
          }
        } else if (ev.kind === 'charge') {
          this.addShake(5);
          P.spawn(PT.Ring, ev.x, ev.y, 0, 0, 0.4, 80, '#ff6a4a', { vr: 5 });
        } else if (ev.kind === 'ward') {
          P.spawn(PT.Ring, ev.x, ev.y, 0, 0, 0.7, ev.r, '#5ad1ff', { vr: 6 });
          P.spawn(PT.Flash, ev.x, ev.y, 0, 0, 0.4, ev.r, '#3aa8ff', { alpha: 0.5 });
        }
        break;
      }
      case 'disabled': {
        const t = ev.tower;
        for (let i = 0; i < 10; i++) {
          const a = rnd() * TAU;
          P.spawn(PT.Spark, t.x, t.y, Math.cos(a) * 160, Math.sin(a) * 160, 0.3, 1.6, '#bfe4ff', { drag: 4 });
        }
        break;
      }
      case 'synergy':
        this.text(ev.x, ev.y, ev.name, ev.color, 16, 1.1);
        P.spawn(PT.Flash, ev.x, ev.y + 12, 0, 0, 0.2, 36, ev.color, { alpha: 0.7 });
        break;
      case 'burrow': {
        const e = ev.e;
        for (let i = 0; i < (lowQ ? 5 : 12); i++) {
          const a = rnd() * TAU;
          P.spawn(PT.Debris, e.x, e.y, Math.cos(a) * 90, Math.sin(a) * 90, 0.7, 2 + rnd() * 3, '#5a4630', { vz: 100 + rnd() * 100, vr: 10 });
        }
        P.spawn(PT.Smoke, e.x, e.y, 0, -10, 1, e.def.size, '#8a7458', { grow: 20, alpha: 0.6 });
        break;
      }
      case 'splat': {
        for (let i = 0; i < (lowQ ? 5 : 12); i++) {
          const a = rnd() * TAU, sp = 40 + rnd() * ev.r * 2;
          P.spawn(PT.Bubble, ev.x + Math.cos(a) * ev.r * 0.4, ev.y + Math.sin(a) * ev.r * 0.4, Math.cos(a) * sp * 0.3, Math.sin(a) * sp * 0.3, 0.5 + rnd() * 0.4, 4 + rnd() * 4, '#a8ff5c');
        }
        P.spawn(PT.Flash, ev.x, ev.y, 0, 0, 0.2, ev.r * 1.4, '#7fe04a', { alpha: 0.6 });
        P.spawn(PT.Smoke, ev.x, ev.y, 0, -12, 1.4, ev.r * 0.6, '#6a8a30', { grow: ev.r * 0.6, alpha: 0.35 });
        const d = this.dctx;
        d.fillStyle = 'rgba(90,130,30,0.16)';
        for (let i = 0; i < 3; i++) {
          d.beginPath();
          d.arc(ev.x + (rnd() - 0.5) * ev.r * 0.8, ev.y + (rnd() - 0.5) * ev.r * 0.8, ev.r * (0.2 + rnd() * 0.3), 0, TAU);
          d.fill();
        }
        break;
      }
    }
  }

  private fireworks() {
    const x = 200 + Math.random() * 1200, y = 150 + Math.random() * 400;
    const col = ['#ffd34a', '#5ad1ff', '#ff7ab0', '#9aff7a'][Math.floor(Math.random() * 4)];
    for (let i = 0; i < 50; i++) {
      const a = Math.random() * TAU, sp = 60 + Math.random() * 220;
      this.particles.spawn(PT.Ember, x, y, Math.cos(a) * sp, Math.sin(a) * sp, 1 + Math.random(), 3, col, { drag: 1.5 });
    }
    this.particles.spawn(PT.Flash, x, y, 0, 0, 0.3, 90, col);
  }

  private explosion(x: number, y: number, r: number, big: boolean) {
    const P = this.particles;
    const rnd = Math.random;
    const lowQ = this.settings.quality === 'low';
    P.spawn(PT.Flash, x, y, 0, 0, big ? 0.3 : 0.2, r * 1.6, '#ffb35a');
    P.spawn(PT.Ring, x, y, 0, 0, big ? 0.5 : 0.35, r * 1.2, '#ffe2b0', { vr: big ? 6 : 3, alpha: 0.7 });
    const nf = lowQ ? 6 : big ? 22 : 12;
    for (let i = 0; i < nf; i++) {
      const a = rnd() * TAU, sp = rnd() * r * 2.2;
      P.spawn(PT.Fire, x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2, Math.cos(a) * sp, Math.sin(a) * sp, 0.3 + rnd() * 0.3, r * 0.35 + rnd() * 8, '#ffcf6b', { drag: 4 });
    }
    const ns = lowQ ? 3 : big ? 12 : 6;
    for (let i = 0; i < ns; i++) {
      const a = rnd() * TAU, sp = rnd() * r;
      P.spawn(PT.Smoke, x, y, Math.cos(a) * sp, Math.sin(a) * sp - 10, 1 + rnd() * 0.8, r * 0.3, '#5a524a', { grow: r * 0.5, drag: 2, alpha: 0.75 });
    }
    if (!lowQ) for (let i = 0; i < (big ? 12 : 5); i++) {
      const a = rnd() * TAU, sp = 100 + rnd() * 200;
      P.spawn(PT.Debris, x, y, Math.cos(a) * sp, Math.sin(a) * sp, 1.2, 3 + rnd() * 3, '#3a3028', { vz: 100 + rnd() * 200, vr: rnd() * 20 });
    }
    for (let i = 0; i < (big ? 14 : 6); i++) {
      const a = rnd() * TAU, sp = 150 + rnd() * 250;
      P.spawn(PT.Spark, x, y, Math.cos(a) * sp, Math.sin(a) * sp, 0.25 + rnd() * 0.2, 1.6, '#ffd27a', { drag: 3 });
    }
    // scorch decal
    const d = this.dctx;
    const g = d.createRadialGradient(x, y, 0, x, y, r * 0.8);
    g.addColorStop(0, 'rgba(15,10,8,0.32)');
    g.addColorStop(1, 'rgba(15,10,8,0)');
    d.fillStyle = g;
    d.beginPath();
    d.arc(x, y, r * 0.8, 0, TAU);
    d.fill();
    this.addShake(big ? 4 : 1.2);
  }

  private death(e: Enemy) {
    const P = this.particles;
    const rnd = Math.random;
    const big = !!e.def.boss;
    const s = e.def.size;
    const n = this.settings.quality === 'low' ? 5 : Math.min(26, 6 + s * 0.6);
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, sp = 60 + rnd() * 160 * (big ? 2 : 1);
      P.spawn(PT.Debris, e.x, e.y, Math.cos(a) * sp, Math.sin(a) * sp, 1 + rnd() * 0.6, 2 + rnd() * s * 0.25, ENEMY_COLORS[i % 4], { vz: 80 + rnd() * 160, vr: (rnd() - 0.5) * 30 });
    }
    P.spawn(PT.Flash, e.x, e.y, 0, 0, 0.18, s * 2.5, ENEMY_GLOW[e.type] ?? '#ff3d8b', { alpha: 0.8 });
    for (let i = 0; i < 6; i++) {
      const a = rnd() * TAU;
      P.spawn(PT.Smoke, e.x, e.y, Math.cos(a) * 30, Math.sin(a) * 30, 0.8, s * 0.6, '#4a4440', { grow: 20, drag: 2, alpha: 0.6 });
    }
    if (e.def.flying) {
      for (let i = 0; i < 6; i++) {
        const a = rnd() * TAU;
        P.spawn(PT.Fire, e.x, e.y, Math.cos(a) * 80, Math.sin(a) * 80, 0.4, 10, '#ffcf6b', { drag: 3 });
      }
    }
    if (big) {
      for (let i = 0; i < 5; i++) setTimeout(() => this.explosion(e.x + (rnd() - 0.5) * 80, e.y + (rnd() - 0.5) * 80, 60, true), i * 140);
      this.addShake(14);
    }
    // oil splat decal
    const d = this.dctx;
    d.fillStyle = 'rgba(25,15,12,0.22)';
    for (let i = 0; i < 4; i++) {
      d.beginPath();
      d.arc(e.x + (rnd() - 0.5) * s, e.y + (rnd() - 0.5) * s, s * (0.2 + rnd() * 0.35), 0, TAU);
      d.fill();
    }
  }

  // ───────────────────────────── per-frame ─────────────────────────────

  private ambient(dt: number) {
    const P = this.particles;
    const rnd = Math.random;
    const lowQ = this.settings.quality === 'low';
    this.ambientT += dt;
    const rate = lowQ ? 0.4 : 1;
    switch (this.theme.ambient) {
      case 'snow':
        for (let i = 0; i < 3 * rate; i++) if (rnd() < 0.6) P.spawn(PT.Snow, rnd() * (WORLD_W + 200) - 100, -20 + rnd() * 40 - 40, -10 + rnd() * 20, 30 + rnd() * 40, 14 + rnd() * 6, 1.5 + rnd() * 2, '#fff', { rot: rnd() * 6, vr: 1 + rnd() });
        break;
      case 'rain':
        for (let i = 0; i < 6 * rate; i++) P.spawn(PT.Rain, rnd() * (WORLD_W + 300) - 100, rnd() * WORLD_H, -120, 700, 0.25 + rnd() * 0.5, 1, '#a9c4ff');
        break;
      case 'embers':
        if (rnd() < 0.5 * rate) P.spawn(PT.Ember, rnd() * WORLD_W, WORLD_H + 10, (rnd() - 0.5) * 20, -30 - rnd() * 50, 6 + rnd() * 6, 1.5 + rnd() * 1.5, '#ff8a3a');
        break;
      case 'leaves':
        if (rnd() < 0.12 * rate) P.spawn(PT.Leaf, -20, rnd() * WORLD_H, 40 + rnd() * 40, (rnd() - 0.5) * 20, 18 + rnd() * 10, 3 + rnd() * 2, rnd() < 0.5 ? '#8aa04a' : '#b0a040', { vr: 1 + rnd() * 2, rot: rnd() * 6 });
        break;
      case 'spores':
        if (rnd() < 0.35 * rate) P.spawn(PT.Ember, rnd() * WORLD_W, rnd() * WORLD_H, (rnd() - 0.5) * 12, -6 - rnd() * 10, 5 + rnd() * 5, 1.5 + rnd() * 1.5, rnd() < 0.7 ? '#b6ff6a' : '#e8ffb0');
        if (rnd() < 0.06 * rate) P.spawn(PT.Smoke, rnd() * WORLD_W, rnd() * WORLD_H, 8 + rnd() * 8, (rnd() - 0.5) * 4, 14, 50 + rnd() * 40, '#8aa860', { alpha: 0.12, grow: 6 });
        break;
      case 'storm':
        for (let i = 0; i < 8 * rate; i++) P.spawn(PT.Rain, rnd() * (WORLD_W + 400) - 100, rnd() * WORLD_H, -260, 760, 0.25 + rnd() * 0.4, 1, '#b8d4ff');
        if (this.lightning <= 0 && rnd() < dt * 0.12) {
          this.lightning = 0.35;
          const x = rnd() * WORLD_W;
          const pts: number[] = [x, -40];
          for (let k = 1; k <= 8; k++) pts.push(x + (rnd() - 0.5) * 160, -40 + k * 60);
          if (!lowQ) this.beams.push({ pts, life: 0.22, max: 0.22, color: '#eaf4ff', width: 3, jag: 18 });
        }
        break;
      case 'dust':
        if (rnd() < 0.15 * rate) P.spawn(PT.Smoke, -40, rnd() * WORLD_H, 60 + rnd() * 50, (rnd() - 0.5) * 10, 20, 30 + rnd() * 30, '#c9a870', { alpha: 0.18, grow: 4 });
        break;
    }
    if (this.art) {
      for (const em of this.art.emitters) {
        if (em.kind === 'smoke' && rnd() < 0.25 * rate) P.spawn(PT.Smoke, em.x, em.y, 15 + rnd() * 10, -25 - rnd() * 15, 3 + rnd(), 8, '#3a3230', { grow: 10, alpha: 0.6 });
        if (em.kind === 'gas' && rnd() < 0.1 * rate) {
          P.spawn(PT.Bubble, em.x + (rnd() - 0.5) * 70, em.y + (rnd() - 0.5) * 40, 0, 0, 0.9, 4 + rnd() * 4, '#b6ff6a');
          if (rnd() < 0.3) P.spawn(PT.Smoke, em.x + (rnd() - 0.5) * 60, em.y, 6, -12, 4, 20, '#8ab050', { grow: 24, alpha: 0.25 });
        }
        if (em.kind === 'lava' && rnd() < 0.08 * rate) {
          P.spawn(PT.Ember, em.x + (rnd() - 0.5) * 30, em.y + (rnd() - 0.5) * 20, (rnd() - 0.5) * 20, -40 - rnd() * 40, 1.5 + rnd(), 2.5, '#ffb347');
          P.spawn(PT.Bubble, em.x + (rnd() - 0.5) * 30, em.y + (rnd() - 0.5) * 20, 0, 0, 0.6, 5, '#ffcf6b');
        }
      }
      if (this.art.water.length && this.theme.ambient !== 'spores' && rnd() < 0.2 * rate) {
        const w = this.art.water[0];
        const q = w[Math.floor(rnd() * w.length)];
        P.spawn(PT.Bubble, q.x + (rnd() - 0.5) * 50, q.y + (rnd() - 0.5) * 30, 0, 0, 1, 6, '#bfe8e0');
      }
    }
  }

  frame(dt: number, ui: UiOverlay) {
    const g = this.game;
    if (!g || !this.art) return;
    this.time += dt;
    const ctx = this.ctx;
    this.ambient(dt);
    this.particles.update(dt);
    // shake
    if (this.shake > 0.05) {
      this.shake *= Math.pow(0.002, dt);
      this.shakeX = (Math.random() - 0.5) * this.shake;
      this.shakeY = (Math.random() - 0.5) * this.shake;
    } else this.shakeX = this.shakeY = 0;

    const k = this.scale * this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(k, 0, 0, k, (this.ox + this.shakeX * this.scale) * this.dpr, (this.oy + this.shakeY * this.scale) * this.dpr);
    ctx.imageSmoothingEnabled = true;
    // background
    ctx.drawImage(this.art.canvas, BG_X, BG_Y, BG_W, BG_H);
    ctx.drawImage(this.decals, 0, 0, WORLD_W, WORLD_H);
    if (this.art.lavaGlow) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.35 + Math.sin(this.time * 1.7) * 0.12;
      ctx.drawImage(this.art.lavaGlow, BG_X, BG_Y, BG_W, BG_H);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    this.drawSpawns(ctx);
    this.drawPadsOverlay(ctx, g, ui);
    this.drawZones(ctx, g);
    this.drawAuras(ctx, g);
    this.drawBarricades(ctx, g);
    this.drawTelegraphs(ctx, g, false);
    // ground enemies
    for (const e of g.enemies) if (!e.def.flying) this.drawEnemyShadow(ctx, e);
    for (const e of g.enemies) if (!e.def.flying) this.drawEnemy(ctx, e);
    this.drawTowers(ctx, g, dt);
    this.particles.drawNormal(ctx);
    this.drawProjectiles(ctx, g, dt);
    // flyers above everything on the ground
    for (const e of g.enemies) if (e.def.flying) this.drawEnemyShadow(ctx, e);
    for (const e of g.enemies) if (e.def.flying) this.drawEnemy(ctx, e);
    this.drawDrones(ctx, g);
    this.drawStrikes(ctx, g);
    this.drawLasers(ctx, g);
    this.particles.drawAdditive(ctx);
    this.drawBeams(ctx, dt);
    if (this.theme.darkness > 0 && this.settings.quality === 'high') this.drawLighting(ctx, g);
    else if (this.theme.darkness > 0) {
      ctx.fillStyle = `rgba(6,4,18,${this.theme.darkness * 0.5})`;
      ctx.fillRect(BG_X, BG_Y, BG_W, BG_H);
    }
    this.drawLampGlows(ctx);
    this.drawTelegraphs(ctx, g, true);
    this.drawBars(ctx, g);
    this.drawRanges(ctx, g, ui);
    this.drawTexts(ctx, dt);
    if (this.lightning > 0) {
      this.lightning -= dt;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const f = this.lightning > 0.25 || (this.lightning > 0.08 && this.lightning < 0.14) ? 0.22 : 0;
      if (f) { ctx.fillStyle = `rgba(220,235,255,${f})`; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height); }
    }
    if (this.flashWhite > 0) {
      this.flashWhite -= dt;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = `rgba(230,240,255,${clamp(this.flashWhite, 0, 0.3)})`;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    if (this.flashRed > 0) {
      this.flashRed -= dt;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const grd = ctx.createRadialGradient(this.canvas.width / 2, this.canvas.height / 2, this.canvas.height * 0.3, this.canvas.width / 2, this.canvas.height / 2, this.canvas.width * 0.7);
      grd.addColorStop(0, 'rgba(255,0,0,0)');
      grd.addColorStop(1, `rgba(200,20,20,${clamp(this.flashRed, 0, 0.5)})`);
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  private drawSpawns(ctx: Ctx) {
    if (!this.art) return;
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.art.spawns) {
      const p = 0.7 + Math.sin(this.time * 3) * 0.2;
      ctx.globalAlpha = 0.55 * p;
      ctx.drawImage(glowSprite('#ff3d8b'), s.x - 70, s.y - 70, 140, 140);
      if (Math.random() < 0.15) this.particles.spawn(PT.Ember, s.x + (Math.random() - 0.5) * 40, s.y + (Math.random() - 0.5) * 40, Math.cos(s.a) * 40, Math.sin(s.a) * 40, 0.8, 2.5, '#ff3d8b');
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawPadsOverlay(ctx: Ctx, g: Game, ui: UiOverlay) {
    const pads = g.cfg.map.pads;
    for (let i = 0; i < pads.length; i++) {
      if (g.towers[i]) continue;
      const p = pads[i];
      const sel = ui.selectedPad === i;
      const hov = ui.hoverPad === i;
      if (!sel && !hov && g.phase !== 'build') continue;
      const pulse = 0.5 + Math.sin(this.time * 4 + i) * 0.5;
      ctx.lineWidth = sel ? 4 : 2.5;
      ctx.strokeStyle = sel ? '#ffd34a' : hov ? 'rgba(255,240,200,0.8)' : `rgba(255,220,140,${0.12 + pulse * 0.12})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PAD_RADIUS - 3, 0, TAU);
      ctx.stroke();
      if (!sel && !hov && g.phase === 'build') {
        // plus sign
        ctx.strokeStyle = `rgba(255,230,170,${0.25 + pulse * 0.2})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.x - 7, p.y); ctx.lineTo(p.x + 7, p.y);
        ctx.moveTo(p.x, p.y - 7); ctx.lineTo(p.x, p.y + 7);
        ctx.stroke();
      }
    }
  }

  private drawZones(ctx: Ctx, g: Game) {
    if (!g.zones.length) return;
    ctx.globalCompositeOperation = 'lighter';
    for (const z of g.zones) {
      const f = z.t / z.T;
      ctx.globalAlpha = Math.min(1, f * 2) * 0.55;
      ctx.drawImage(glowSprite('#ff6a1a'), z.x - z.r * 1.4, z.y - z.r * 1.4, z.r * 2.8, z.r * 2.8);
      if (Math.random() < 0.35) this.particles.spawn(PT.Fire, z.x + (Math.random() - 0.5) * z.r * 1.4, z.y + (Math.random() - 0.5) * z.r, 0, -40, 0.4, 7, '#ffcf6b');
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawBarricades(ctx: Ctx, g: Game) {
    for (const b of g.barricades) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.a + Math.PI / 2);
      for (let i = -2; i <= 2; i++) {
        const x = i * 13;
        ctx.save();
        ctx.translate(x, 0);
        ctx.rotate(i % 2 ? 0.6 : -0.6);
        ctx.fillStyle = '#3a3c3e';
        ctx.fillRect(-3, -16, 6, 32);
        ctx.rotate(i % 2 ? -1.2 : 1.2);
        ctx.fillStyle = '#55585a';
        ctx.fillRect(-3, -16, 6, 32);
        ctx.restore();
      }
      ctx.fillStyle = '#e8b62c';
      ctx.fillRect(-36, -3, 72, 6);
      ctx.restore();
      // hp bar
      const f = b.hp / b.maxHp;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(b.x - 22, b.y - 32, 44, 5);
      ctx.fillStyle = '#e8b62c';
      ctx.fillRect(b.x - 22, b.y - 32, 44 * f, 5);
    }
  }

  private drawEnemyShadow(ctx: Ctx, e: Enemy) {
    const s = e.def.size;
    const fly = e.def.flying;
    const img = this.sprites.get('shadow', 64, (c) => {
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 30);
      g.addColorStop(0, 'rgba(0,0,0,0.45)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(-32, -32, 64, 64);
    });
    const r = s * (fly ? 1.3 : 1.5);
    ctx.globalAlpha = e.spawnFade * (fly ? 0.6 : 1);
    ctx.drawImage(img, e.x - r + (fly ? 14 : 3), e.y - r * 0.8 + (fly ? 24 : 4), r * 2, r * 1.6);
    ctx.globalAlpha = 1;
  }

  private drawEnemy(ctx: Ctx, e: Enemy) {
    const def = e.def;
    const frames = ENEMY_FRAMES[e.type] ?? 4;
    const animRate = def.flying ? 0 : (e.speed * e.speedMult * (e.slowT > 0 ? 1 - e.slow : 1)) / 14;
    const frozen = e.stunT > 0 || e.blocked;
    const fi = frames === 1 ? 0 : Math.floor((frozen ? 0 : e.anim * animRate) % frames);
    const size = enemySpriteSize(def.size);
    const key = `e:${e.type}:${fi}`;
    const img = this.sprites.get(key, size, (c) => drawEnemy(c, e.type, fi / frames));
    const bob = def.flying ? Math.sin(e.anim * 3 + e.uid) * 3 : 0;
    const x = e.x, y = e.y + bob;
    if (e.burrowed) {
      // only a moving dirt mound is visible
      ctx.fillStyle = 'rgba(70,52,34,0.85)';
      ctx.beginPath();
      ctx.ellipse(x, y, def.size * 0.9, def.size * 0.6, e.a, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(120,96,64,0.7)';
      ctx.beginPath();
      ctx.ellipse(x - 2, y - 2, def.size * 0.55, def.size * 0.35, e.a, 0, TAU);
      ctx.fill();
      if (Math.random() < 0.3) this.particles.spawn(PT.Debris, x, y, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60, 0.5, 2.5, '#5a4630', { vz: 60, vr: 8 });
      if (e.toxT > 0 && Math.random() < 0.2) this.particles.spawn(PT.Bubble, x, y, 0, -10, 0.5, 3, '#a8ff5c');
      return;
    }
    const cloaked = def.stealth && !e.revealed;
    ctx.globalAlpha = e.spawnFade * (cloaked ? 0.22 + Math.sin(this.time * 9 + e.uid) * 0.06 : 1);
    blit(ctx, img, x, y, size, e.a);
    if (def.stealth) {
      ctx.strokeStyle = cloaked ? 'rgba(199,139,255,0.35)' : 'rgba(255,210,74,0.8)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash(cloaked ? [2, 5] : [5, 3]);
      ctx.beginPath(); ctx.arc(x, y, def.size + 5, this.time * 2, this.time * 2 + TAU); ctx.stroke();
      ctx.setLineDash([]);
    }
    // drone rotors
    if (e.type === 'drohne') {
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#ddd';
      ctx.lineWidth = 1;
      for (const [dx, dy] of [[-9, -9], [9, -9], [-9, 9], [9, 9]]) {
        const ca = Math.cos(e.a), sa = Math.sin(e.a);
        const rx = x + dx * ca - dy * sa, ry = y + dx * sa + dy * ca;
        const a = e.anim * 40 + dx;
        ctx.beginPath();
        ctx.moveTo(rx - Math.cos(a) * 6, ry - Math.sin(a) * 6);
        ctx.lineTo(rx + Math.cos(a) * 6, ry + Math.sin(a) * 6);
        ctx.stroke();
      }
    }
    if (e.hitFlash > 0) {
      ctx.globalAlpha = Math.min(1, e.hitFlash * 12) * 0.8;
      blit(ctx, this.sprites.flash(key, img), x, y, size, e.a);
    }
    ctx.globalAlpha = 1;
    // status overlays
    if (e.slowT > 0) {
      ctx.globalAlpha = 0.45;
      ctx.drawImage(glowSprite('#7fe6ff'), x - def.size * 1.3, y - def.size * 1.3, def.size * 2.6, def.size * 2.6);
      ctx.globalAlpha = 1;
      if (Math.random() < 0.05) this.particles.spawn(PT.Shard, x + (Math.random() - 0.5) * def.size, y + (Math.random() - 0.5) * def.size, 0, -15, 0.5, 2, '#dff8ff');
    }
    if (e.toxT > 0 && Math.random() < 0.3 * this.fxBudget) {
      this.particles.spawn(PT.Bubble, x + (Math.random() - 0.5) * def.size, y + (Math.random() - 0.5) * def.size, 0, -12, 0.6, 2 + Math.random() * 2.5, e.contagion ? '#d4ff3a' : '#8aff4a');
    }
    if (e.corrode > 0) {
      ctx.strokeStyle = `rgba(160,230,60,${Math.min(0.8, 0.2 + e.corrode * 0.06)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = e.uid + i * 2.1;
        ctx.moveTo(x + Math.cos(a) * def.size * 0.6, y + Math.sin(a) * def.size * 0.6);
        ctx.lineTo(x + Math.cos(a + 0.5) * def.size * 0.25, y + Math.sin(a + 0.5) * def.size * 0.25);
      }
      ctx.stroke();
    }
    if (def.jammer) {
      const p = (this.time * 0.7 + e.uid * 0.13) % 1;
      ctx.strokeStyle = rgba('#ffd24a', (1 - p) * 0.35);
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(x, y, def.jammer.radius * (0.3 + p * 0.7), 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255,210,74,0.12)';
      ctx.beginPath(); ctx.arc(x, y, def.jammer.radius, 0, TAU); ctx.stroke();
    }
    if (e.chargeT > 0 && Math.random() < 0.6 * this.fxBudget) {
      this.particles.spawn(PT.Smoke, x - Math.cos(e.a) * def.size, y - Math.sin(e.a) * def.size, -Math.cos(e.a) * 60, -Math.sin(e.a) * 60, 0.6, def.size * 0.5, '#8a7a68', { grow: 20, alpha: 0.6 });
    }
    if (e.burnT > 0 && Math.random() < 0.45 * this.fxBudget) {
      this.particles.spawn(PT.Fire, x + (Math.random() - 0.5) * def.size, y + (Math.random() - 0.5) * def.size, 0, -30 - Math.random() * 30, 0.35, 4 + def.size * 0.25, '#ffcf6b');
    }
    if (e.stunT > 0) {
      const n = 3;
      for (let i = 0; i < n; i++) {
        const a = this.time * 6 + (i / n) * TAU;
        ctx.fillStyle = '#ffe98a';
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * def.size * 0.9, y - def.size - 4 + Math.sin(a) * 4, 2.2, 0, TAU);
        ctx.fill();
      }
    }
    if (e.shredT > 0) {
      ctx.strokeStyle = 'rgba(255,140,60,0.7)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.arc(x, y, def.size + 3, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (e.shield > 0) {
      const f = e.shield / Math.max(1, e.maxShield);
      const r = def.size + 6;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.25 + f * 0.35;
      ctx.drawImage(glowSprite('#3aa8ff'), x - r * 1.25, y - r * 1.25, r * 2.5, r * 2.5);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.5 + f * 0.4;
      ctx.strokeStyle = '#8fe0ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (def.healAura) {
      const p = (this.time * 0.8 + e.uid * 0.1) % 1;
      ctx.strokeStyle = rgba('#5cff9a', (1 - p) * 0.5);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, def.healAura.radius * p, 0, TAU);
      ctx.stroke();
    }
    if (def.boss) {
      // menacing glow
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.25 + Math.sin(this.time * 4) * 0.08;
      const r = def.size * 2.2;
      ctx.drawImage(glowSprite(ENEMY_GLOW[e.type] ?? '#ff3d8b'), x - r, y - r, r * 2, r * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      if (Math.random() < 0.3) this.particles.spawn(PT.Smoke, x - Math.cos(e.a) * def.size, y - Math.sin(e.a) * def.size, 0, -20, 1.2, 10, '#3a3230', { grow: 12, alpha: 0.5 });
    }
  }

  private drawTowers(ctx: Ctx, g: Game, dt: number) {
    for (const t of g.towers) {
      if (!t) continue;
      const sc = t.buildAnim < 1 ? 0.6 + 0.4 * easeOutBack(t.buildAnim) : 1;
      const baseKey = `tb:${t.type}:${t.level}:${t.spec}`;
      const base = this.sprites.get(baseKey, 90, (c) => drawTowerBase(c, t.type, t.level, t.spec));
      blit(ctx, base, t.x, t.y, 90, 0, sc);
      const turKey = `tt:${t.type}:${t.level}:${t.spec}`;
      const tur = this.sprites.get(turKey, 112, (c) => drawTurret(c, t.type, t.level, t.spec));
      const rotates = t.def.kind !== 'frost' && t.def.kind !== 'tesla' && t.def.kind !== 'drone' && t.def.kind !== 'support';
      const a = rotates ? t.angle : 0;
      const rec = t.recoil * (t.def.kind === 'mortar' ? 6 : t.def.kind === 'minigun' ? 1.5 : 4);
      const tx = t.x - Math.cos(a) * rec, ty = t.y - Math.sin(a) * rec;
      blit(ctx, tur, tx, ty, 112, a, sc);
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(a);
      ctx.scale(sc, sc);
      drawTurretDynamic(ctx, t.type, t.level, t.spec, this.time, t.spin, t.flash, t.firing);
      ctx.restore();
      // flame stream
      if (t.firing && t.def.kind === 'flame') this.flameStream(t, dt, g);
      // muzzle flash for rockets / mortar
      if (t.flash > 0 && (t.def.kind === 'rocket' || t.def.kind === 'mortar')) {
        const ml = t.def.kind === 'mortar' ? 32 : 20;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, t.flash * 8);
        const s = t.def.kind === 'mortar' ? 30 : 18;
        ctx.drawImage(glowSprite('#ffb35a'), t.x + Math.cos(a) * ml - s, t.y + Math.sin(a) * ml - s, s * 2, s * 2);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
      if (t.disabled > 0) {
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = '#0a0c14';
        ctx.beginPath(); ctx.arc(t.x, t.y, 34, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
        if (Math.random() < 0.25) {
          const a = Math.random() * TAU;
          this.particles.spawn(PT.Spark, t.x + Math.cos(a) * 20, t.y + Math.sin(a) * 20, Math.cos(a) * 80, Math.sin(a) * 80 - 40, 0.25, 1.4, '#bfe4ff', { drag: 3 });
        }
        if (Math.random() < 0.1) this.particles.spawn(PT.Smoke, t.x, t.y - 10, 0, -30, 1, 8, '#3a3a40', { grow: 14, alpha: 0.6 });
        // countdown ring
        ctx.strokeStyle = '#8fc8ff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(t.x, t.y, 38, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, t.disabled / 4));
        ctx.stroke();
      } else if (t.jam < 1) {
        // jammed: flickering static zig-zag above the tower
        ctx.strokeStyle = `rgba(255,210,74,${0.5 + Math.random() * 0.4})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= 6; i++) {
          const x = t.x - 15 + i * 5, y = t.y - 40 + (i % 2 ? -4 : 4) * (0.5 + Math.random() * 0.5);
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
      // veteran chevrons
      if (t.rank > 0) {
        for (let i = 0; i < t.rank; i++) {
          const cx = t.x + 30, cy = t.y + 22 - i * 6;
          ctx.beginPath();
          ctx.moveTo(cx - 6, cy);
          ctx.lineTo(cx, cy - 4);
          ctx.lineTo(cx + 6, cy);
          ctx.lineWidth = 4.5;
          ctx.strokeStyle = '#1b1712';
          ctx.stroke();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = '#ffd34a';
          ctx.stroke();
        }
      }
    }
  }

  private flameStream(t: Tower, dt: number, g: Game) {
    const P = this.particles;
    const s = t.stats;
    const blue = t.level === 3 && t.spec === 1;
    const range = g.towerRange(t);
    const ml = muzzleLen(t.type, t.level, t.spec);
    const mx = t.x + Math.cos(t.angle) * ml, my = t.y + Math.sin(t.angle) * ml;
    const n = this.settings.quality === 'low' ? 2 : 5;
    const cone = (s.cone ?? 0.4) * 0.9;
    for (let i = 0; i < n * dt * 60; i++) {
      const a = t.angle + (Math.random() - 0.5) * 2 * cone;
      const life = 0.32 + Math.random() * 0.1;
      const sp = ((range - ml) / life) * (0.85 + Math.random() * 0.3);
      P.spawn(PT.Fire, mx, my, Math.cos(a) * sp, Math.sin(a) * sp, life, 5 + Math.random() * 6, blue ? '#7fb8ff' : '#ffcf6b', { grow: 26, drag: 1.2 });
    }
    if (Math.random() < 0.4) {
      const a = t.angle + (Math.random() - 0.5) * cone;
      P.spawn(PT.Smoke, mx + Math.cos(a) * range * 0.7, my + Math.sin(a) * range * 0.7, Math.cos(a) * 30, Math.sin(a) * 30 - 20, 1, 10, '#3a3230', { grow: 20, alpha: 0.45 });
    }
  }

  /** support tower auras: faint rotating dashed ring + links to buffed towers */
  private drawAuras(ctx: Ctx, g: Game) {
    for (const s of g.towers) {
      if (!s || s.def.kind !== 'support' || s.disabled > 0) continue;
      const r = s.stats.range;
      ctx.strokeStyle = 'rgba(255,210,90,0.16)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 14]);
      ctx.beginPath(); ctx.arc(s.x, s.y, r, this.time * 0.25, this.time * 0.25 + TAU); ctx.stroke();
      ctx.setLineDash([]);
      for (const t of g.towers) {
        if (!t || t === s || t.def.kind === 'support' || (t.x - s.x) ** 2 + (t.y - s.y) ** 2 > r * r) continue;
        const f = (this.time * 0.8 + t.uid * 0.37) % 1;
        const px = s.x + (t.x - s.x) * f, py = s.y + (t.y - s.y) * f;
        ctx.fillStyle = 'rgba(255,215,100,0.55)';
        ctx.beginPath(); ctx.arc(px, py, 2.2, 0, TAU); ctx.fill();
      }
    }
  }

  private drawTelegraphs(ctx: Ctx, g: Game, top: boolean) {
    for (const tg of g.telegraphs) {
      const f = Math.min(1, tg.t / tg.T);
      const blink = Math.sin(this.time * (10 + f * 20)) > 0;
      if (!top) {
        // ground fill growing towards the strike
        if (tg.kind === 'disable' || tg.kind === 'quake') {
          ctx.fillStyle = tg.kind === 'disable' ? `rgba(120,190,255,${0.08 + f * 0.14})` : `rgba(200,120,60,${0.08 + f * 0.16})`;
          ctx.beginPath(); ctx.arc(tg.x, tg.y, tg.r * f, 0, TAU); ctx.fill();
        }
        continue;
      }
      const col = tg.kind === 'disable' ? '#8fd0ff' : tg.kind === 'quake' ? '#ff9a4a' : tg.kind === 'ward' ? '#5ad1ff' : '#ff5a3d';
      ctx.strokeStyle = col;
      ctx.globalAlpha = blink ? 0.95 : 0.55;
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 8]);
      ctx.beginPath(); ctx.arc(tg.x, tg.y, tg.r, -this.time, -this.time + TAU); ctx.stroke();
      ctx.setLineDash([]);
      // progress arc
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(tg.x, tg.y, tg.r + 6, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.stroke();
      if (tg.stun > 0) {
        // stun meter around the boss: fill it to interrupt the attack
        const b = tg.boss;
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#fff3a0';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.def.size + 12, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, tg.stun / INTERRUPT_STUN)); ctx.stroke();
      }
      if (tg.kind === 'charge') {
        const a = tg.boss.a;
        ctx.fillStyle = col;
        for (let i = 0; i < 3; i++) {
          const d = tg.boss.def.size + 20 + i * 22 + ((this.time * 60) % 22);
          const x = tg.x + Math.cos(a) * d, y = tg.y + Math.sin(a) * d;
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(a) * 10, y + Math.sin(a) * 10);
          ctx.lineTo(x + Math.cos(a + 2.4) * 10, y + Math.sin(a + 2.4) * 10);
          ctx.lineTo(x + Math.cos(a - 2.4) * 10, y + Math.sin(a - 2.4) * 10);
          ctx.closePath(); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      if (tg.kind === 'disable' || tg.kind === 'quake') {
        // warning glyph
        ctx.font = '700 26px Bungee, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 5; ctx.strokeStyle = '#1b1712';
        ctx.strokeText('!', tg.x, tg.y);
        ctx.fillStyle = blink ? '#ffffff' : col;
        ctx.fillText('!', tg.x, tg.y);
      }
    }
  }

  private drawLasers(ctx: Ctx, g: Game) {
    ctx.globalCompositeOperation = 'lighter';
    for (const t of g.towers) {
      if (!t || t.def.kind !== 'laser' || !t.firing || t.disabled > 0) continue;
      const prism = t.level === 3 && t.spec === 1;
      const focus = t.level === 3 && t.spec === 0;
      const ml = muzzleLen(t.type, t.level, t.spec);
      const mx = t.x + Math.cos(t.angle) * ml, my = t.y + Math.sin(t.angle) * ml;
      for (let i = 0; i < t.beamTargets.length; i++) {
        const e = t.beamTargets[i];
        if (!e || !e.alive) continue;
        const h = t.heat[i] ?? 0;
        const col = prism ? '#7fe8ff' : h > 0.7 ? '#fff0f0' : '#ff3a5a';
        const w = (focus ? 3 : 2) + h * (focus ? 7 : 4);
        const jitter = Math.sin(this.time * 60 + i) * 0.6;
        // outer glow
        ctx.globalAlpha = 0.25 + h * 0.25;
        ctx.strokeStyle = prism ? '#3aa8ff' : '#ff2a4a';
        ctx.lineWidth = w * 3;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(e.x, e.y + jitter); ctx.stroke();
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = col;
        ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(e.x, e.y + jitter); ctx.stroke();
        ctx.globalAlpha = 0.5 + h * 0.5;
        ctx.drawImage(glowSprite(prism ? '#7fe8ff' : '#ff6a7a'), e.x - 12 - h * 14, e.y - 12 - h * 14, 24 + h * 28, 24 + h * 28);
        if (Math.random() < 0.4 + h * 0.5) {
          const a = Math.random() * TAU;
          this.particles.spawn(PT.Spark, e.x, e.y, Math.cos(a) * 120, Math.sin(a) * 120, 0.18, 1.3, h > 0.7 ? '#ffffff' : '#ff9aa8', { drag: 4 });
        }
      }
      ctx.globalAlpha = 1;
      ctx.lineCap = 'butt';
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawDrones(ctx: Ctx, g: Game) {
    for (const d of g.drones) {
      const t = d.tower;
      const bomber = !!t.stats.bombs;
      const hunter = t.level === 3 && t.spec === 0;
      const key = `drone:${bomber ? 'b' : hunter ? 'h' : 'n'}`;
      const img = this.sprites.get(key, 40, (c) => {
        // tiny quadcopter / bomber seen from above, facing +x
        if (bomber) {
          c.fillStyle = '#4a5258'; c.strokeStyle = '#141210'; c.lineWidth = 1.5;
          c.beginPath(); c.moveTo(12, 0); c.lineTo(-8, -14); c.lineTo(-4, 0); c.lineTo(-8, 14); c.closePath(); c.fill(); c.stroke();
          c.fillStyle = '#6a737a'; c.fillRect(-10, -3, 20, 6); c.strokeRect(-10, -3, 20, 6);
          c.fillStyle = '#c23b25'; c.fillRect(-2, -2, 5, 4);
        } else {
          c.strokeStyle = '#141210'; c.lineWidth = 2.5;
          c.beginPath(); c.moveTo(-8, -8); c.lineTo(8, 8); c.moveTo(-8, 8); c.lineTo(8, -8); c.stroke();
          for (const [x, y] of [[-8, -8], [8, -8], [-8, 8], [8, 8]]) {
            c.fillStyle = 'rgba(210,220,230,0.35)'; c.beginPath(); c.arc(x, y, 5.5, 0, TAU); c.fill();
          }
          c.fillStyle = hunter ? '#7a3a3a' : '#5b6e86'; c.strokeStyle = '#141210'; c.lineWidth = 1.5;
          c.beginPath(); c.arc(0, 0, 6, 0, TAU); c.fill(); c.stroke();
          c.fillStyle = '#2a2d30'; c.fillRect(4, -1.5, 8, 3);
        }
      });
      // shadow
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(d.x + 10, d.y + 18, 9, 6, 0, 0, TAU); ctx.fill();
      blit(ctx, img, d.x, d.y + Math.sin(this.time * 6 + d.i) * 1.5, 40, d.a, bomber ? 1.25 : 1);
      if (Math.random() < 0.08) this.particles.spawn(PT.Smoke, d.x, d.y, 0, 0, 0.4, 3, '#aaa', { grow: 6, alpha: 0.3 });
    }
  }

  private drawProjectiles(ctx: Ctx, g: Game, dt: number) {
    const P = this.particles;
    for (const p of g.projectiles) {
      if (p.t < 0) continue;
      switch (p.kind) {
        case 'bullet': {
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = '#ffe2a0';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - Math.cos(p.a) * 16, p.y - Math.sin(p.a) * 16);
          ctx.stroke();
          ctx.globalCompositeOperation = 'source-over';
          break;
        }
        case 'rocket':
        case 'minirocket': {
          const big = p.tower?.spec === 1 && p.tower.level === 3 && p.kind === 'rocket';
          const L = big ? 16 : p.kind === 'minirocket' ? 8 : 11;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.a);
          ctx.fillStyle = '#d7d2c3';
          ctx.fillRect(-L, -2.2 * (big ? 1.6 : 1), L * 1.6, 4.4 * (big ? 1.6 : 1));
          ctx.fillStyle = '#c23b25';
          ctx.beginPath();
          ctx.moveTo(L * 0.6, -2.5 * (big ? 1.6 : 1));
          ctx.lineTo(L * 0.6 + 5, 0);
          ctx.lineTo(L * 0.6, 2.5 * (big ? 1.6 : 1));
          ctx.fill();
          ctx.restore();
          ctx.globalCompositeOperation = 'lighter';
          const ex = p.x - Math.cos(p.a) * L, ey = p.y - Math.sin(p.a) * L;
          const fs = big ? 16 : 10;
          ctx.drawImage(glowSprite('#ffb35a'), ex - fs, ey - fs, fs * 2, fs * 2);
          ctx.globalCompositeOperation = 'source-over';
          if (Math.random() < 0.9) P.spawn(PT.Smoke, ex, ey, (Math.random() - 0.5) * 10, (Math.random() - 0.5) * 10, 0.7, big ? 6 : 4, '#cfc8bc', { grow: 16, alpha: 0.55 });
          break;
        }
        case 'shell':
        case 'bomblet': {
          const f = Math.min(1, p.t / p.T);
          const hgt = Math.sin(f * Math.PI) * (p.kind === 'shell' ? 140 : 40);
          const r = (p.kind === 'shell' ? 5.5 : 3.2) * (1 + hgt / 160);
          ctx.fillStyle = 'rgba(0,0,0,0.3)';
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, r, r * 0.6, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = '#2a2622';
          ctx.beginPath();
          ctx.arc(p.x, p.y - hgt, r, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.beginPath();
          ctx.arc(p.x - r * 0.3, p.y - hgt - r * 0.3, r * 0.35, 0, TAU);
          ctx.fill();
          if (p.kind === 'shell' && Math.random() < 0.5) P.spawn(PT.Smoke, p.x, p.y - hgt, 0, 0, 0.5, 3, '#bdb5a8', { grow: 8, alpha: 0.4 });
          if (f > 0.75) {
            // landing marker
            ctx.strokeStyle = `rgba(255,120,60,${(f - 0.75) * 2})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(p.tx, p.ty, p.splash * 0.5, 0, TAU);
            ctx.stroke();
          }
          break;
        }
        case 'glob': {
          const f = Math.min(1, p.t / p.T);
          const hgt = Math.sin(f * Math.PI) * 50;
          const r = 5 * (1 + hgt / 120);
          ctx.fillStyle = 'rgba(0,0,0,0.25)';
          ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.6, 0, 0, TAU); ctx.fill();
          ctx.globalCompositeOperation = 'lighter';
          ctx.drawImage(glowSprite('#7fe04a'), p.x - r * 3, p.y - hgt - r * 3, r * 6, r * 6);
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = '#9bff3a';
          ctx.beginPath(); ctx.arc(p.x, p.y - hgt, r, 0, TAU); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.6)';
          ctx.beginPath(); ctx.arc(p.x - r * 0.3, p.y - hgt - r * 0.35, r * 0.3, 0, TAU); ctx.fill();
          if (Math.random() < 0.5) P.spawn(PT.Bubble, p.x, p.y - hgt, 0, 20, 0.35, 2, '#a8ff5c');
          break;
        }
        case 'bomb': {
          const f = Math.min(1, p.t / p.T);
          const r = 4.5 * (1.4 - f * 0.4);
          ctx.fillStyle = 'rgba(0,0,0,0.3)';
          ctx.beginPath(); ctx.ellipse(p.tx, p.ty, 4, 2.5, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#2f3336';
          ctx.beginPath(); ctx.ellipse(p.x, p.y - (1 - f) * 20, r, r * 0.7, 0, 0, TAU); ctx.fill();
          break;
        }
      }
    }
    void dt;
  }

  private drawStrikes(ctx: Ctx, g: Game) {
    for (const s of g.strikes) {
      const f = 1 - Math.min(1, s.t / 0.9);
      ctx.strokeStyle = `rgba(255,80,40,${0.3 + f * 0.5})`;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(s.x, s.y, 85, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      if (s.t < 0.4) {
        // falling bomb
        const h = s.t * 900;
        ctx.fillStyle = '#222';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y - h, 4, 8, 0, 0, TAU);
        ctx.fill();
      }
    }
  }

  private drawBeams(ctx: Ctx, dt: number) {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      if (b.life <= 0) { this.beams.splice(i, 1); continue; }
      const f = b.life / b.max;
      for (const pass of [0, 1]) {
        ctx.globalAlpha = f * (pass ? 1 : 0.35);
        ctx.strokeStyle = pass ? '#ffffff' : b.color;
        ctx.lineWidth = pass ? b.width * 0.5 : b.width * 2.5;
        ctx.beginPath();
        ctx.moveTo(b.pts[0], b.pts[1]);
        for (let k = 2; k < b.pts.length; k += 2) {
          if (b.jag) {
            const x0 = b.pts[k - 2], y0 = b.pts[k - 1], x1 = b.pts[k], y1 = b.pts[k + 1];
            const segs = 4;
            for (let s = 1; s < segs; s++) {
              const tt = s / segs;
              ctx.lineTo(x0 + (x1 - x0) * tt + (Math.random() - 0.5) * b.jag * 2, y0 + (y1 - y0) * tt + (Math.random() - 0.5) * b.jag * 2);
            }
          }
          ctx.lineTo(b.pts[k], b.pts[k + 1]);
        }
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawLighting(ctx: Ctx, g: Game) {
    const L = this.lctx;
    const sc = this.light.width / BG_W;
    L.setTransform(1, 0, 0, 1, 0, 0);
    L.globalCompositeOperation = 'source-over';
    L.clearRect(0, 0, this.light.width, this.light.height);
    L.fillStyle = `rgba(8,6,22,${this.theme.darkness})`;
    L.fillRect(0, 0, this.light.width, this.light.height);
    L.setTransform(sc, 0, 0, sc, -BG_X * sc, -BG_Y * sc);
    L.globalCompositeOperation = 'destination-out';
    const white = glowSprite('#ffffff');
    const hole = (x: number, y: number, r: number, a: number) => {
      L.globalAlpha = a;
      L.drawImage(white, x - r, y - r, r * 2, r * 2);
    };
    if (this.art) {
      for (const l of this.art.lights) hole(l.x, l.y, l.r * 1.6 * (1 + Math.sin(this.time * 9 + l.x) * l.flicker * 0.3), 0.9);
      if (this.art.lavaGlow) {
        L.globalAlpha = 0.9;
        L.drawImage(this.art.lavaGlow, BG_X, BG_Y, BG_W, BG_H);
      }
    }
    for (const t of g.towers) if (t) hole(t.x, t.y, 75 + t.flash * 200, 0.65);
    for (const e of g.enemies) if (e.def.boss || ENEMY_GLOW[e.type]) hole(e.x, e.y, e.def.size * 2.5, 0.5);
    for (const p of this.particles.list) {
      if (p.type === PT.Flash || (p.type === PT.Fire && Math.random() < 0.3)) hole(p.x, p.y, p.size * 2.2, Math.min(1, p.life / p.max * 1.5));
    }
    for (const p of g.projectiles) if (p.kind !== 'bullet') hole(p.x, p.y, 40, 0.6);
    for (const s of this.art?.spawns ?? []) hole(s.x, s.y, 110, 0.7);
    L.globalAlpha = 1;
    ctx.drawImage(this.light, BG_X, BG_Y, BG_W, BG_H);
  }

  private drawLampGlows(ctx: Ctx) {
    if (!this.art || !this.art.lights.length) return;
    ctx.globalCompositeOperation = 'lighter';
    for (const l of this.art.lights) {
      const f = 1 + Math.sin(this.time * 7 + l.y) * l.flicker * 0.5;
      ctx.globalAlpha = 0.28 * f;
      ctx.drawImage(glowSprite(l.color), l.x - l.r * 0.7, l.y - l.r * 0.7, l.r * 1.4, l.r * 1.4);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  private drawBars(ctx: Ctx, g: Game) {
    for (const e of g.enemies) {
      if (e.def.boss && !e.def.miniboss) continue;
      const hpF = e.hp / e.maxHp;
      if (hpF >= 0.999 && e.shield >= e.maxShield) continue;
      const w = Math.max(20, e.def.size * 1.8);
      const x = e.x - w / 2, y = e.y - e.def.size - 12 + (e.def.flying ? -6 : 0);
      ctx.fillStyle = 'rgba(10,8,6,0.75)';
      ctx.fillRect(x - 1, y - 1, w + 2, 5);
      ctx.fillStyle = hpF > 0.5 ? '#8fd14f' : hpF > 0.25 ? '#e8b62c' : '#e8452c';
      ctx.fillRect(x, y, w * hpF, 3);
      if (e.maxShield > 0 && e.shield > 0) {
        ctx.fillStyle = '#5ad1ff';
        ctx.fillRect(x, y - 3, w * (e.shield / e.maxShield), 2);
      }
    }
  }

  private drawRanges(ctx: Ctx, g: Game, ui: UiOverlay) {
    const drawRange = (x: number, y: number, r: number, color: string, minR = 0) => {
      ctx.fillStyle = rgba(color, 0.08);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      if (minR) ctx.arc(x, y, minR, 0, TAU, true);
      ctx.fill();
      ctx.strokeStyle = rgba(color, 0.7);
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -this.time * 20;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.stroke();
      if (minR) {
        ctx.beginPath();
        ctx.arc(x, y, minR, 0, TAU);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    };
    if (ui.preview) {
      const p = g.cfg.map.pads[ui.preview.pad];
      const def = TOWERS[ui.preview.type];
      drawRange(p.x, p.y, def.levels[0].range, '#ffffff', def.levels[0].minRange ?? 0);
      // ghost
      ctx.globalAlpha = 0.55;
      const base = this.sprites.get(`tb:${def.id}:0:-1`, 90, (c) => drawTowerBase(c, def.id, 0, -1));
      blit(ctx, base, p.x, p.y, 90);
      const tur = this.sprites.get(`tt:${def.id}:0:-1`, 112, (c) => drawTurret(c, def.id, 0, -1));
      blit(ctx, tur, p.x, p.y, 112, -Math.PI / 2);
      ctx.globalAlpha = 1;
    }
    const sel = ui.selectedPad >= 0 ? g.towers[ui.selectedPad] : null;
    if (sel) drawRange(sel.x, sel.y, g.towerRange(sel), TOWER_COLORS[sel.type] === '#8a8f3c' ? '#e8e0a0' : TOWER_COLORS[sel.type], sel.stats.minRange ?? 0);
    if (ui.showRange) for (const t of g.towers) if (t && t !== sel) {
      ctx.strokeStyle = 'rgba(255,255,255,0.15)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(t.x, t.y, g.towerRange(t), 0, TAU);
      ctx.stroke();
    }
    if (ui.ability) {
      const a = ui.ability;
      drawRange(a.x, a.y, a.r, a.valid ? '#ff9a5a' : '#ff3030');
    }
  }

  private drawTexts(ctx: Ctx, dt: number) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      if (t.life <= 0) { this.texts.splice(i, 1); continue; }
      const f = t.life / t.max;
      const age = t.max - t.life;
      const pop = age < 0.12 ? 0.6 + (age / 0.12) * 0.5 : 1.1 - Math.min(0.1, (age - 0.12));
      ctx.globalAlpha = Math.min(1, f * 3);
      ctx.font = `${Math.round(t.size * pop)}px Bungee, sans-serif`;
      const y = t.y - age * 40;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(20,14,8,0.9)';
      ctx.strokeText(t.text, t.x, y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, y);
    }
    ctx.globalAlpha = 1;
  }
}

/** Renders a tower icon for the UI (data URL). */
export function towerIcon(type: TowerId, level = 0, spec = -1, px = 96): string {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const ctx = c.getContext('2d')!;
  const s = px / 92;
  ctx.scale(s, s);
  ctx.translate(46, 46);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  drawTowerBase(ctx, type, level, spec);
  ctx.rotate(-Math.PI / 4);
  drawTurret(ctx, type, level, spec);
  drawTurretDynamic(ctx, type, level, spec, 0.3, 0, 0, false);
  return c.toDataURL();
}

export function enemyIcon(type: EnemyId, px = 64): string {
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const ctx = c.getContext('2d')!;
  ctx.translate(px / 2, px / 2);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const size = ENEMIES[type].size;
  const s = (px * 0.42) / (size * 1.25 + 6);
  ctx.scale(s, s);
  ctx.rotate(-Math.PI / 2);
  drawEnemy(ctx, type, 0.25);
  return c.toDataURL();
}
