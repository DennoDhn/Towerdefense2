import { it } from 'vitest';
import { Game, DT } from '../src/game/game';
import { MAPS } from '../src/data/maps';
import { NO_MODS } from '../src/data/types';
import { ALL_MIX, CLASSIC_MIX, AutoPlayer } from '../src/game/autoplay';
import { expectedMeta } from './helpers';

it('debug', () => {
  if (!process.env.MAP) return;
  const i = +process.env.MAP;
  const mix = process.env.MIX === 'c' ? CLASSIC_MIX : ALL_MIX;
  const g = new Game({ map: MAPS[i], mode: 'campaign', mods: NO_MODS, meta: expectedMeta(i), seed: 3 });
  const bot = new AutoPlayer(g, { upgrades: true, mix });
  let leaks: Record<string, number> = {};
  let w = 0;
  while (g.phase !== 'victory' && g.phase !== 'defeat' && g.time < 3600) {
    bot.step(DT); g.update(DT);
    for (const ev of g.fx) if (ev.t === 'leak') leaks[ev.e.type] = (leaks[ev.e.type] ?? 0) + ev.e.def.lifeDmg;
    g.fx.length = 0;
    if (g.cleared !== w || (g.phase as string) === 'defeat') {
      w = g.cleared;
      const towers = g.towers.filter(Boolean).map((t) => t!.type.slice(0, 3) + t!.level).join(' ');
      process.stderr.write(`w${w} lives ${g.lives} gold ${g.gold} leaks ${JSON.stringify(leaks)} | ${towers}\n`);
      leaks = {};
    }
  }
  process.stderr.write(`END ${g.phase} wave ${g.wave} lives ${g.lives} boss ${g.boss ? Math.round(g.boss.hp) + "/" + Math.round(g.boss.maxHp) : "-"} dmg ${JSON.stringify(Object.fromEntries(Object.entries(g.stats.dmgByTower).map(([k, v]) => [k, Math.round(v!)])))}\n`);
});
