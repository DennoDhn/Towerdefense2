import type { Vec } from '../data/types';

const STEP = 4;
const CORNER_R = 70;

/** A path resampled to uniform spacing so that position lookup is O(1). */
export class Path {
  readonly xs: Float32Array;
  readonly ys: Float32Array;
  readonly length: number;
  readonly points: Vec[];
  constructor(waypoints: Vec[]) {
    const pts = roundCorners(waypoints, CORNER_R);
    this.points = pts;
    // cumulative length
    const cum: number[] = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    this.length = cum[cum.length - 1];
    const n = Math.ceil(this.length / STEP) + 1;
    this.xs = new Float32Array(n);
    this.ys = new Float32Array(n);
    let seg = 0;
    for (let i = 0; i < n; i++) {
      const d = Math.min(i * STEP, this.length);
      while (seg < cum.length - 2 && cum[seg + 1] < d) seg++;
      const l = cum[seg + 1] - cum[seg] || 1;
      const t = (d - cum[seg]) / l;
      this.xs[i] = pts[seg].x + (pts[seg + 1].x - pts[seg].x) * t;
      this.ys[i] = pts[seg].y + (pts[seg + 1].y - pts[seg].y) * t;
    }
  }
  /** writes position + heading for distance d into out */
  sample(d: number, out: { x: number; y: number; a: number }): void {
    const f = Math.max(0, Math.min(d, this.length)) / STEP;
    const i = Math.min(Math.floor(f), this.xs.length - 2);
    const t = f - i;
    const x0 = this.xs[i], y0 = this.ys[i], x1 = this.xs[i + 1], y1 = this.ys[i + 1];
    out.x = x0 + (x1 - x0) * t;
    out.y = y0 + (y1 - y0) * t;
    out.a = Math.atan2(y1 - y0, x1 - x0);
  }
  /** minimal distance from a point to the path polyline (coarse, step 2 samples) */
  distanceTo(x: number, y: number): number {
    let best = Infinity;
    for (let i = 0; i < this.xs.length; i += 2) {
      const dx = this.xs[i] - x, dy = this.ys[i] - y;
      const d = dx * dx + dy * dy;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }
}

/** Replace sharp corners by quadratic bezier arcs. */
export function roundCorners(wp: Vec[], r: number): Vec[] {
  const out: Vec[] = [wp[0]];
  for (let i = 1; i < wp.length - 1; i++) {
    const p0 = wp[i - 1], p1 = wp[i], p2 = wp[i + 1];
    const l1 = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    const l2 = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const rr = Math.min(r, l1 / 2, l2 / 2);
    const a = { x: p1.x + ((p0.x - p1.x) / l1) * rr, y: p1.y + ((p0.y - p1.y) / l1) * rr };
    const b = { x: p1.x + ((p2.x - p1.x) / l2) * rr, y: p1.y + ((p2.y - p1.y) / l2) * rr };
    out.push(a);
    const N = 10;
    for (let k = 1; k < N; k++) {
      const t = k / N, u = 1 - t;
      out.push({ x: u * u * a.x + 2 * u * t * p1.x + t * t * b.x, y: u * u * a.y + 2 * u * t * p1.y + t * t * b.y });
    }
    out.push(b);
  }
  out.push(wp[wp.length - 1]);
  return out;
}
