import { describe, expect, it } from 'vitest';
import { Game } from '../src/game/game';
import { MAPS } from '../src/data/maps';
import { NO_MODS, type Modifiers, type TowerId } from '../src/data/types';
import { ALL_MIX, CLASSIC_MIX, runBot } from '../src/game/autoplay';
import { NIGHTMARE } from '../src/data/modifiers';
import { expectedMeta } from './helpers';

const MODERN_MIX: TowerId[] = ['bolzer', 'aetzer', 'frost', 'lanze', 'donner', 'funken', 'hangar', 'leitstand', 'glut', 'moerser'];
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
      const modern = play(i, NO_MODS, true, MODERN_MIX);
      const basic = play(i, NO_MODS, true, BASIC as any);
      const lazy = play(i, NO_MODS, false);
      const night = play(i, NIGHTMARE, true);
      const classic = play(i, NO_MODS, true, CLASSIC_MIX);
      rows.push(`${MAPS[i].name.padEnd(13)} all: ${fmt(good)} | modern: ${fmt(modern)} | classic: ${fmt(classic)} | basic3: ${fmt(basic)} | noUpg: ${fmt(lazy)} | nightmare: ${fmt(night)}`);
      process.stderr.write("\n" + String(rows[rows.length - 1]));
      // a competent player adapts the composition: at least one sensible strategy must win,
      // and no sensible strategy may collapse early
      const strats = [good, modern, classic];
      expect(strats.some((r) => r.won), 'a competent player must be able to win').toBe(true);
      for (const r of strats) expect(r.wave, 'sensible strategies must reach the late game').toBeGreaterThanOrEqual(Math.ceil(MAPS[i].waves.length * 0.75));
      expect(lazy.won && lazy.lives >= 18, 'never upgrading must not be a perfect strategy').toBe(false);
    });
  }
});
const fmt = (r: { won: boolean; lives: number; wave: number }) => (r.won ? `WIN ${String(r.lives).padStart(2)}♥` : `lost@${r.wave}`).padEnd(9);
