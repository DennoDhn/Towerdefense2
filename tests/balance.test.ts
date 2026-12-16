import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/game';
import { MAPS } from '../src/data/maps';
import { NO_MODS, type Modifiers } from '../src/data/types';
import { defaultMeta } from '../src/game/config';
import { ALL_MIX, runBot } from '../src/game/autoplay';
import { NIGHTMARE } from '../src/data/modifiers';
import { expectedMeta } from './helpers';

const BASIC: ('bolzer' | 'rattler' | 'frost')[] = ['bolzer', 'rattler', 'bolzer', 'frost'];

function play(mapIdx: number, mods: Modifiers, upgrades: boolean, mix = ALL_MIX, seed = 3) {
  const g = new Game({ map: MAPS[mapIdx], mode: 'campaign', mods, meta: expectedMeta(mapIdx), seed });
  return runBot(g, { upgrades, mix });
}

describe('balance', () => {
  const rows: string[] = [];
  for (let i = 0; i < MAPS.length; i++) {
    it(`${MAPS[i].name}`, () => {
      const good = play(i, NO_MODS, true);
      const basic = play(i, NO_MODS, true, BASIC as any);
      const lazy = play(i, NO_MODS, false);
      const night = play(i, NIGHTMARE, true);
      rows.push(`${MAPS[i].name.padEnd(13)} good: ${fmt(good)} | basic3: ${fmt(basic)} | noUpg: ${fmt(lazy)} | nightmare: ${fmt(night)}`);
      process.stderr.write("\n" + String(rows[rows.length - 1]));
      expect(good.won, 'a competent player must be able to win').toBe(true);
      expect(lazy.won && lazy.lives >= 18, 'never upgrading must not be a perfect strategy').toBe(false);
    });
  }
});
const fmt = (r: { won: boolean; lives: number; wave: number }) => (r.won ? `WIN ${String(r.lives).padStart(2)}♥` : `lost@${r.wave}`).padEnd(9);
