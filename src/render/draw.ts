/** Low level drawing helpers shared by all sprite painters. */
export type Ctx = CanvasRenderingContext2D;

export const INK = '#17130f';

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** lighten (amt>0) or darken (amt<0) a hex color, amt in -1..1 */
export function shade(hex: string, amt: number): string {
  const [r, g, b] = hexToRgb(hex);
  const f = (c: number) => Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

export function rgba(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

export function poly(ctx: Ctx, n: number, r: number, rot = 0, cx = 0, cy = 0) {
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.closePath();
}

export function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function circle(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

export function ellipse(ctx: Ctx, x: number, y: number, rx: number, ry: number, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
}

/** Fill current path with a top-left lit linear gradient + ink outline. */
export function litFill(ctx: Ctx, base: string, x0: number, y0: number, x1: number, y1: number, outline = 2.2, light = 0.28, dark = -0.35) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, shade(base, light));
  g.addColorStop(0.55, base);
  g.addColorStop(1, shade(base, dark));
  ctx.fillStyle = g;
  ctx.fill();
  if (outline > 0) {
    ctx.lineWidth = outline;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
}

export function radialFill(ctx: Ctx, base: string, cx: number, cy: number, r: number, outline = 2.2) {
  const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.1, cx, cy, r);
  g.addColorStop(0, shade(base, 0.35));
  g.addColorStop(0.6, base);
  g.addColorStop(1, shade(base, -0.4));
  ctx.fillStyle = g;
  ctx.fill();
  if (outline > 0) {
    ctx.lineWidth = outline;
    ctx.strokeStyle = INK;
    ctx.stroke();
  }
}

export function bolt(ctx: Ctx, x: number, y: number, r = 1.8) {
  circle(ctx, x, y, r);
  ctx.fillStyle = '#c9b78a';
  ctx.fill();
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

export function glowDot(ctx: Ctx, x: number, y: number, r: number, color: string) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.25, color);
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function softShadow(ctx: Ctx, x: number, y: number, rx: number, ry: number, a = 0.35) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(0,0,0,${a})`);
  g.addColorStop(0.65, `rgba(0,0,0,${a * 0.65})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function hazard(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = '#e8b62c';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#1d1a15';
  for (let i = -h; i < w + h; i += 8) {
    ctx.beginPath();
    ctx.moveTo(x + i, y + h);
    ctx.lineTo(x + i + 4, y + h);
    ctx.lineTo(x + i + 4 + h, y);
    ctx.lineTo(x + i + h, y);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x, y, w, h);
}

/** Sprite cache: renders a drawing function once into an offscreen canvas at a given pixel scale. */
export class SpriteCache {
  private map = new Map<string, HTMLCanvasElement>();
  scale = 1;
  setScale(s: number) {
    const q = Math.max(0.5, Math.min(3, Math.round(s * 4) / 4));
    if (q !== this.scale) {
      this.scale = q;
      this.map.clear();
    }
  }
  get(key: string, size: number, draw: (ctx: Ctx) => void): HTMLCanvasElement {
    let c = this.map.get(key);
    if (!c) {
      c = document.createElement('canvas');
      const px = Math.ceil(size * this.scale);
      c.width = px;
      c.height = px;
      const ctx = c.getContext('2d')!;
      ctx.scale(this.scale, this.scale);
      ctx.translate(size / 2, size / 2);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      draw(ctx);
      this.map.set(key, c);
    }
    return c;
  }
  /** white silhouette of an existing sprite (hit flash) */
  flash(key: string, src: HTMLCanvasElement): HTMLCanvasElement {
    const k = key + '#flash';
    let c = this.map.get(k);
    if (!c) {
      c = document.createElement('canvas');
      c.width = src.width;
      c.height = src.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(src, 0, 0);
      ctx.globalCompositeOperation = 'source-atop';
      ctx.fillStyle = 'rgba(255,245,230,0.85)';
      ctx.fillRect(0, 0, c.width, c.height);
      this.map.set(k, c);
    }
    return c;
  }
  clear() {
    this.map.clear();
  }
}

/** draw a cached sprite centred at x,y with rotation (size in world units) */
export function blit(ctx: Ctx, img: HTMLCanvasElement, x: number, y: number, size: number, rot = 0, scale = 1) {
  if (rot === 0 && scale === 1) {
    ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  if (scale !== 1) ctx.scale(scale, scale);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
}
