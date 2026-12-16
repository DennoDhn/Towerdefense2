import type { EnemyId, MapDef, SpawnGroup, WaveDef } from './types';

/** Boss rush: every boss of the campaign in a row, each with a fitting escort. */
const SEQ: [EnemyId, [EnemyId, number][]][] = [
  ['brecher', [['krabbler', 14], ['flitzer', 8]]],
  ['walze', [['panzer', 6], ['krabbler', 10]]],
  ['kaefermutter', [['schild', 6], ['schleicher', 6]]],
  ['koloss', [['krabbler', 16], ['drohne', 8]]],
  ['mutter', [['drohne', 10], ['schwarm', 30]]],
  ['hochofen', [['glutkaefer', 12], ['stoerer', 3]]],
  ['kesselwurm', [['graeber', 4], ['schleicher', 5]]],
  ['sturmfestung', [['zeppelin', 4], ['drohne', 14]]],
  ['rostkoenig', [['heiler', 4], ['schild', 10], ['stoerer', 3]]],
];

export function bossRushWaves(map: MapDef): WaveDef[] {
  const paths = map.paths.length;
  return SEQ.map(([boss, escort], i) => {
    const groups: SpawnGroup[] = [{ e: boss, n: 1, gap: 1, at: 2, path: i % paths }];
    escort.forEach(([e, n], k) => groups.push({ e, n, gap: e === 'schwarm' ? 0.2 : 0.9, at: 4 + k * 6, path: -1 }));
    return { groups };
  });
}
