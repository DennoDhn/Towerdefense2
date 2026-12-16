import { it } from 'vitest';
import { Game, DT } from '../src/game/game';
import { MAPS } from '../src/data/maps';
import { NO_MODS } from '../src/data/types';
import { ALL_MIX, runBot } from '../src/game/autoplay';
import { expectedMeta } from './helpers';

it('debug', () => {
  const mi = Number(process.env.MAP ?? 0);
  const g = new Game({ map: MAPS[mi], mode: 'campaign', mods: NO_MODS, meta: expectedMeta(mi), seed: 3 });
  const orig = g.update.bind(g);
  let lw = 0;
  g.update = (dt = DT) => {
    orig(dt);
    if (g.wave !== lw) {
      lw = g.wave;
      const towers = g.towers.filter(Boolean).map((t) => `${t!.type}${t!.level}${t!.spec >= 0 ? 'ab'[t!.spec] : ''}`).join(' ');
      process.stderr.write(`\nwave ${g.wave} lives ${g.lives} gold ${g.gold} | ${towers}`);
    }
    if (g.boss && g.boss.alive && Math.random() < 0.002) process.stderr.write(`\n   boss ${g.boss.type} hp ${Math.round(g.boss.hp)}/${Math.round(g.boss.maxHp)} sh ${Math.round(g.boss.shield)} d ${Math.round(g.boss.d)}/${Math.round(g.paths[g.boss.path].length)}`);
  };
  const r = runBot(g, { upgrades: true, mix: ALL_MIX });
  process.stderr.write('\n' + JSON.stringify(r) + ' ' + Object.entries(g.stats.dmgByTower).map(([k, v]) => `${k}:${Math.round(v!)}`).join(' ') + '\n');
});
