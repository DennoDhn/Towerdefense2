import { describe, expect, it } from 'vitest';
import { Game, DT } from '../src/game/game';
import { MAPS } from '../src/data/maps';
import { NO_MODS, type EnemyId, type TowerId } from '../src/data/types';
import { defaultMeta } from '../src/game/config';
import { TOWERS, TOWER_ORDER, investedCost } from '../src/data/towers';

/**
 * Tower economy benchmark: every tower (each level / spec) defends one pad on the
 * first map against a fixed mixed stream; we measure damage per gold invested.
 * Support towers are measured by the extra damage they enable for two Bolzer.
 */
function bench(type: TowerId, level: number, spec: number, mix: EnemyId[]): number {
  const g = new Game({ map: MAPS[0], mode: 'campaign', mods: NO_MODS, meta: defaultMeta(), seed: 7 });
  g.gold = 1e6;
  const pad = 2; // (480,500) – inside the first bend, covers two road segments
  const t = g.build(pad, type)!;
  for (let l = 0; l < level; l++) g.upgrade(t, spec);
  const helpers = TOWERS[type].kind === 'support' ? [g.build(1, 'bolzer')!, g.build(5, 'bolzer')!] : [];
  // endless trickle of enemies with a lot of hp so nothing dies too fast
  let spawnT = 0, i = 0;
  for (let k = 0; k < 60 * 45; k++) {
    spawnT -= DT;
    if (spawnT <= 0) { spawnT = 0.7; const e = g.spawnEnemy(mix[i++ % mix.length], 0, 0, 4); e.hp = e.maxHp = e.hp * 6; }
    g.phase = 'wave';
    g.update(DT);
    g.fx.length = 0;
    g.lives = 999;
  }
  const dealt = helpers.length ? helpers.reduce((a, h) => a + h.dmgDealt, 0) : t.dmgDealt;
  return dealt / investedCost(t.def, level, spec);
}

describe('tower economy', () => {
  it('no tower is useless or dominant per gold', () => {
    const rows: string[] = [];
    const ground: EnemyId[] = ['krabbler', 'panzer', 'krabbler', 'schild', 'flitzer', 'drohne'];
    const eff: Record<string, number> = {};
    for (const id of TOWER_ORDER) {
      const def = TOWERS[id];
      const vals: string[] = [];
      for (const [lv, sp] of [[0, 0], [2, 0], [3, 0], [3, 1]]) {
        const v = bench(id, lv, sp, ground);
        eff[`${id}${lv}${sp}`] = v;
        vals.push(`${lv === 3 ? def.specs[sp].id : 'L' + (lv + 1)} ${v.toFixed(1)}`.padEnd(16));
      }
      rows.push(`${def.name.padEnd(13)} ${vals.join(' ')}`);
    }
    process.stderr.write('\n' + rows.join('\n') + '\n');
    const base = Object.entries(eff).filter(([k]) => !k.startsWith('leitstand')).map(([, v]) => v).sort((a, b) => a - b);
    const median = base[Math.floor(base.length / 2)];
    for (const [k, v] of Object.entries(eff)) {
      if (k.startsWith('leitstand') || k.startsWith('frost')) continue;
      expect(v, `${k} too weak`).toBeGreaterThan(median * 0.35);
      expect(v, `${k} too strong`).toBeLessThan(median * 3);
    }
  });
});
