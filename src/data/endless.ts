import { Rng } from '../core/rng';
import type { EnemyId, MapDef, SpawnGroup, WaveDef } from './types';
import { ENEMIES } from './enemies';

/** Approximate threat value of one enemy (used for budget-based wave generation). */
const COST: Partial<Record<EnemyId, number>> = {
  krabbler: 1, flitzer: 1, schwarm: 0.35, panzer: 3.2, drohne: 1.4, schild: 3.4, brueter: 3.6,
  heiler: 3.2, glutkaefer: 2.6, zeppelin: 6, schleicher: 3, stoerer: 5, graeber: 4.6,
};

const UNLOCK_AT: [EnemyId, number][] = [
  ['krabbler', 0], ['flitzer', 1], ['panzer', 2], ['schwarm', 3], ['drohne', 3], ['schild', 5],
  ['brueter', 6], ['schleicher', 7], ['heiler', 8], ['glutkaefer', 9], ['graeber', 10], ['zeppelin', 11], ['stoerer', 13],
];

const BOSS_CYCLE: EnemyId[] = ['brecher', 'koloss', 'walze', 'mutter', 'kaefermutter', 'kesselwurm', 'brecher', 'hochofen', 'walze', 'sturmfestung', 'kaefermutter', 'rostkoenig'];

/** each endless run meets the bosses in its own order (the first two stay gentle) */
const cycles = new Map<number, EnemyId[]>();
function bossCycle(seed: number): EnemyId[] {
  let c = cycles.get(seed);
  if (!c) {
    const rng = new Rng(seed ^ 0x5bd1e995);
    c = [...BOSS_CYCLE.slice(0, 2), ...rng.shuffle(BOSS_CYCLE.slice(2))];
    if (cycles.size > 8) cycles.clear();
    cycles.set(seed, c);
  }
  return c;
}

/**
 * The shuffled order must not turn the difficulty curve upside down: a boss that
 * lands in an early slot is scaled towards the toughness the original slot had
 * (damped, so a Sturmfestung still feels heavier than a Brecher).
 */
export function endlessBossHpFactor(seed: number, n: number, type: EnemyId): number {
  if (n <= 0 || (n + 1) % 5 !== 0) return 1;
  const slot = Math.floor((n + 1) / 5 - 1) % BOSS_CYCLE.length;
  if (bossCycle(seed)[slot] !== type) return 1;
  return Math.pow(ENEMIES[BOSS_CYCLE[slot]].hp / ENEMIES[type].hp, 0.75);
}

/** Procedural wave n (0-based) for endless mode. Deterministic for a given seed. */
export function endlessWave(n: number, seed: number, map: MapDef): WaveDef {
  const rng = new Rng(seed * 7919 + n * 104729);
  const budget = 9 + n * 3.4 + Math.pow(n, 1.35) * 0.6;
  const pool = UNLOCK_AT.filter(([, w]) => w <= n).map(([e]) => e);
  const groups: SpawnGroup[] = [];
  const paths = map.paths.length;
  let at = 0;
  let spent = 0;
  if (n > 0 && (n + 1) % 5 === 0) {
    const boss = bossCycle(seed)[Math.floor((n + 1) / 5 - 1) % BOSS_CYCLE.length];
    groups.push({ e: boss, n: 1, gap: 1, at: 3, path: rng.int(0, paths - 1) });
    spent += budget * 0.35;
  }
  const kinds = Math.min(1 + Math.floor(n / 4), 4);
  for (let k = 0; k < kinds && spent < budget; k++) {
    const e = rng.pick(pool);
    const c = COST[e] ?? 1;
    const share = (budget - spent) / (kinds - k);
    const count = Math.max(2, Math.round(share / c));
    const base = ENEMIES[e].speed;
    const gap = Math.max(0.12, Math.min(1.6, (60 / base) * (e === 'schwarm' ? 0.22 : 0.9)));
    groups.push({ e, n: count, gap, at, path: paths > 1 ? rng.int(-1, paths - 1) : 0 });
    spent += count * c;
    at += Math.min(count * gap * 0.6, 10);
  }
  return { groups };
}

/** hp multiplier of endless wave n relative to the authored campaign scaling */
export const endlessHpScale = (n: number) => (1 + n * 0.09) * Math.pow(1.025, n);
