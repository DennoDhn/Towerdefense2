import { hexToRgb } from './draw';

export const enum PT {
  Spark, Smoke, Fire, Debris, Ring, Flash, Casing, Ember, Shard, Snow, Rain, Leaf, Bubble,
}

export interface Particle {
  type: PT;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  life: number; max: number;
  size: number; grow: number;
  rot: number; vr: number;
  color: string;
  drag: number;
  alpha: number;
}

const glowCache = new Map<string, HTMLCanvasElement>();
/** pre-rendered soft radial glow, white core fading to color */
export function glowSprite(color: string): HTMLCanvasElement {
  let c = glowCache.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const [r, gg, b] = hexToRgb(color);
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, `rgba(255,255,255,1)`);
    grad.addColorStop(0.18, `rgba(${r},${gg},${b},0.95)`);
    grad.addColorStop(0.5, `rgba(${r},${gg},${b},0.35)`);
    grad.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    glowCache.set(color, c);
  }
  return c;
}

const smokeCache = new Map<string, HTMLCanvasElement>();
function smokeSprite(color: string): HTMLCanvasElement {
  let c = smokeCache.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const [r, gg, b] = hexToRgb(color);
    // lumpy puff from a few overlapping blobs
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const x = 32 + Math.cos(a) * 9, y = 32 + Math.sin(a) * 9;
      const grad = g.createRadialGradient(x, y, 0, x, y, 20);
      grad.addColorStop(0, `rgba(${r},${gg},${b},0.32)`);
      grad.addColorStop(1, `rgba(${r},${gg},${b},0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
    }
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 30);
    grad.addColorStop(0, `rgba(${r},${gg},${b},0.5)`);
    grad.addColorStop(1, `rgba(${r},${gg},${b},0)`);
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    smokeCache.set(color, c);
  }
  return c;
}

export class Particles {
  list: Particle[] = [];
  private pool: Particle[] = [];
  max = 2400;

  spawn(type: PT, x: number, y: number, vx: number, vy: number, life: number, size: number, color: string, o?: Partial<Particle>): Particle | null {
    if (this.list.length >= this.max) {
      // drop the oldest ambient-ish particle to make room for gameplay feedback
      if (type === PT.Snow || type === PT.Rain || type === PT.Leaf || type === PT.Ember) return null;
      const old = this.list.shift()!;
      this.pool.push(old);
    }
    const p = this.pool.pop() ?? ({} as Particle);
    p.type = type; p.x = x; p.y = y; p.z = 0; p.vx = vx; p.vy = vy; p.vz = 0;
    p.life = life; p.max = life; p.size = size; p.grow = 0; p.rot = 0; p.vr = 0;
    p.color = color; p.drag = 0; p.alpha = 1;
    if (o) Object.assign(p, o);
    this.list.push(p);
    return p;
  }

  update(dt: number) {
    const l = this.list;
    let w = 0;
    for (let i = 0; i < l.length; i++) {
      const p = l[i];
      p.life -= dt;
      if (p.life <= 0) { this.pool.push(p); continue; }
      if (p.drag) { const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.size += p.grow * dt;
      if (p.type === PT.Debris || p.type === PT.Casing) {
        p.vz -= 520 * dt;
        p.z += p.vz * dt;
        if (p.z < 0) {
          p.z = 0;
          p.vz *= -0.35;
          p.vx *= 0.6; p.vy *= 0.6; p.vr *= 0.5;
        }
      }
      l[w++] = p;
    }
    l.length = w;
  }

  /** draw normal-blended particles (under additive ones) */
  drawNormal(ctx: CanvasRenderingContext2D) {
    for (const p of this.list) {
      const t = p.life / p.max;
      switch (p.type) {
        case PT.Smoke: {
          ctx.globalAlpha = p.alpha * Math.min(1, t * 1.6) * Math.min(1, (1 - t) * 6 + 0.3);
          const s = p.size;
          ctx.drawImage(smokeSprite(p.color), p.x - s, p.y - s, s * 2, s * 2);
          break;
        }
        case PT.Debris: {
          ctx.globalAlpha = Math.min(1, t * 3);
          ctx.save();
          ctx.translate(p.x, p.y - p.z);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
          ctx.restore();
          break;
        }
        case PT.Casing: {
          ctx.globalAlpha = Math.min(1, t * 2);
          ctx.save();
          ctx.translate(p.x, p.y - p.z);
          ctx.rotate(p.rot);
          ctx.fillStyle = '#e6c25a';
          ctx.fillRect(-2, -1, 4, 2);
          ctx.restore();
          break;
        }
        case PT.Ring: {
          const k = 1 - t;
          ctx.globalAlpha = t * p.alpha;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(0.5, p.vr * t);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.2 + 0.8 * Math.sqrt(k)), 0, Math.PI * 2);
          ctx.stroke();
          break;
        }
        case PT.Snow: {
          ctx.globalAlpha = Math.min(1, t * 2) * 0.85;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(p.x + Math.sin(p.rot) * 6, p.y, p.size, p.size);
          break;
        }
        case PT.Rain: {
          ctx.globalAlpha = 0.35;
          ctx.strokeStyle = '#a9c4ff';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
          ctx.stroke();
          if (p.life < 0.06) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, 4 * (1 - p.life / 0.06), 0, Math.PI * 2);
            ctx.stroke();
          }
          break;
        }
        case PT.Leaf: {
          ctx.globalAlpha = Math.min(1, t * 2, (1 - t) * 4);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.45, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          break;
        }
        case PT.Bubble: {
          ctx.globalAlpha = t * 0.6;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1.5 - t), 0, Math.PI * 2);
          ctx.stroke();
          break;
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  drawAdditive(ctx: CanvasRenderingContext2D) {
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.list) {
      const t = p.life / p.max;
      switch (p.type) {
        case PT.Spark: {
          ctx.globalAlpha = t;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
          ctx.stroke();
          break;
        }
        case PT.Fire: {
          ctx.globalAlpha = Math.min(1, t * 1.5) * p.alpha;
          const s = p.size * (0.6 + (1 - t) * 0.8);
          ctx.drawImage(glowSprite(t > 0.55 ? p.color : '#ff4a1a'), p.x - s, p.y - s, s * 2, s * 2);
          break;
        }
        case PT.Flash: {
          ctx.globalAlpha = t * p.alpha;
          const s = p.size;
          ctx.drawImage(glowSprite(p.color), p.x - s, p.y - s, s * 2, s * 2);
          break;
        }
        case PT.Ember:
        case PT.Shard: {
          ctx.globalAlpha = Math.min(1, t * 2);
          const s = p.size;
          ctx.drawImage(glowSprite(p.color), p.x - s, p.y - s, s * 2, s * 2);
          break;
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}
