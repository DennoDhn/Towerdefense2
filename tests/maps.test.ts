import { describe, expect, it } from 'vitest';
import { MAPS } from '../src/data/maps';
import { Path } from '../src/game/path';
import { PAD_RADIUS, ROAD_HALF } from '../src/game/game';
import { ENEMIES } from '../src/data/enemies';

describe('maps', () => {
  for (const m of MAPS) {
    it(`${m.name}: pads keep clear of the road and each other`, () => {
      const paths = m.paths.map((p) => new Path(p));
      for (const [i, p] of m.pads.entries()) {
        for (const path of paths) {
          const d = path.distanceTo(p.x, p.y);
          expect(d, `pad ${i} (${p.x},${p.y}) too close to path: ${d.toFixed(0)}`).toBeGreaterThan(ROAD_HALF + PAD_RADIUS + 4);
        }
        for (const [j, q] of m.pads.entries()) {
          if (j <= i) continue;
          const d = Math.hypot(p.x - q.x, p.y - q.y);
          expect(d, `pads ${i} and ${j} overlap`).toBeGreaterThan(PAD_RADIUS * 2 + 10);
        }
        expect(p.x).toBeGreaterThan(50); expect(p.x).toBeLessThan(1550);
        expect(p.y).toBeGreaterThan(95); expect(p.y).toBeLessThan(860);
      }
    });
    it(`${m.name}: waves reference valid enemies and paths`, () => {
      for (const w of m.waves) for (const g of w.groups) {
        expect(ENEMIES[g.e]).toBeTruthy();
        expect(g.path ?? -1).toBeLessThan(m.paths.length);
      }
    });
  }
});
