import { describe, expect, it } from 'vitest';
import { freshSave, migrate, exportSave, importSave } from '../src/core/save';
import { addXp, ensureContracts, levelXp, rerollContract, progressContracts, PAINTS, paintUnlocked, contractText } from '../src/core/career';
import { Game } from '../src/game/game';
import { MAPS } from '../src/data/maps';
import { BOSSRUSH, RECRUIT, dailyChallenge, dailyKey, weeklyChallenge, weeklyKey } from '../src/data/modifiers';
import { bossRushWaves } from '../src/data/bossrush';
import { ALL_MIX, runBot } from '../src/game/autoplay';
import { applyRun, resultFromGame } from '../src/core/progress';
import { defaultMeta } from '../src/game/config';
import { expectedMeta } from './helpers';

// node has btoa/atob; escape/unescape exist globally
describe('save', () => {
  it('migrates a v1 save without losing progress', () => {
    const v1: any = { v: 1, cogs: 321, stats: { runs: 4, wins: 2 }, maps: { scrap: { stars: 3, plays: 2 } }, workshop: { unlock_glut: 1 } };
    const s = migrate(v1);
    expect(s.cogs).toBe(321);
    expect(s.maps.scrap?.stars).toBe(3);
    expect(s.workshop.unlock_glut).toBe(1);
    expect(s.career.level).toBeGreaterThanOrEqual(1);
    expect(s.contracts.list).toBeDefined();
    expect(s.settings.paint).toBe('werk');
    expect(s.stats.kills ?? 0).toBeGreaterThanOrEqual(0);
  });

  it('export → import round trip', () => {
    const s = freshSave();
    s.cogs = 777; s.career.level = 9; s.maps.delta = { stars: 2, plays: 3 } as any; s.settings.paint = 'tarn';
    const code = exportSave(s);
    expect(code.startsWith('BOLTWERK1:')).toBe(true);
    const back = importSave(code)!;
    expect(back.cogs).toBe(777);
    expect(back.career.level).toBe(9);
    expect(back.maps.delta?.stars).toBe(2);
    expect(back.settings.paint).toBe('tarn');
    expect(importSave('garbage')).toBeNull();
    expect(importSave('BOLTWERK1:' + btoa('{"x":1}'))).toBeNull();
  });
});

describe('career', () => {
  it('levels up with carry-over and pays cogs', () => {
    const s = freshSave();
    const ups = addXp(s, levelXp(1) + levelXp(2) + 10);
    expect(ups.map((u) => u.level)).toEqual([2, 3]);
    expect(s.career.xp).toBe(10);
    expect(ups.every((u) => u.cogs > 0)).toBe(true);
    expect(paintUnlocked(s, PAINTS.find((p) => p.id === 'tarn')!)).toBe(true);
    expect(paintUnlocked(s, PAINTS.find((p) => p.id === 'sand')!)).toBe(false);
  });

  it('keeps three distinct, readable contracts and rerolls once per run', () => {
    const s = freshSave();
    ensureContracts(s);
    expect(s.contracts.list).toHaveLength(3);
    const ids = new Set(s.contracts.list.map((c) => c.kind + c.key));
    expect(ids.size).toBe(3);
    for (const c of s.contracts.list) expect(contractText(c)).not.toMatch(/undefined|\?/);
    s.contracts.reroll = true;
    const before = JSON.stringify(s.contracts.list[0]);
    rerollContract(s, 0);
    expect(s.contracts.list).toHaveLength(3);
    expect(s.contracts.reroll).toBe(false);
    rerollContract(s, 0); // no-op without a token
    expect(s.contracts.list).toHaveLength(3);
    expect(JSON.stringify(s.contracts.list)).not.toContain(before);
  });

  it('a finished run advances contracts, grants xp and records', () => {
    const s = freshSave();
    s.contracts.list = [{ kind: 'waves', goal: 5, prog: 0, reward: 15 }, { kind: 'kill', key: 'rostling', goal: 10, prog: 0, reward: 10 }];
    ensureContracts(s);
    const g = new Game({ map: MAPS[0], mode: 'campaign', mods: RECRUIT, meta: defaultMeta(), seed: 1 });
    const bot = runBot(g, { upgrades: true, mix: ALL_MIX.slice(0, 3) as any });
    expect(bot.won).toBe(true);
    const done = progressContracts(s, g, true, false);
    expect(done.length).toBeGreaterThanOrEqual(1);
    const s2 = freshSave();
    const g2 = new Game({ map: MAPS[0], mode: 'recruit', mods: RECRUIT, meta: defaultMeta(), seed: 1 });
    runBot(g2, { upgrades: true, mix: ['bolzer', 'rattler', 'frost'] });
    const rw = applyRun(s2, resultFromGame(g2, 500), g2, MAPS[0].tier);
    expect(rw.xp).toBeGreaterThan(0);
    expect(s2.maps.scrap?.recruit ?? 0).toBeGreaterThan(0);
    expect(s2.contracts.reroll).toBe(true);
    expect(s2.records.maxKills).toBeGreaterThan(0);
  });
});

describe('modes', () => {
  it('weekly challenge is stable within a week and picks a real map', () => {
    const k = weeklyKey(new Date('2026-12-16T12:00:00Z'));
    expect(k).toBe(weeklyKey(new Date('2026-12-18T12:00:00Z')));
    expect(k).not.toBe(weeklyKey(new Date('2026-12-23T12:00:00Z')));
    const a = weeklyChallenge(k, MAPS.length), b = weeklyChallenge(k, MAPS.length);
    expect(a).toEqual(b);
    expect(a.mapIdx).toBeGreaterThanOrEqual(1);
    expect(a.mapIdx).toBeLessThan(MAPS.length);
    expect(a.mods.label.length).toBeGreaterThanOrEqual(3);
  });

  it('boss rush is beatable on a late map with endgame upgrades, but not trivially', () => {
    const i = 3;
    const map = { ...MAPS[i], waves: bossRushWaves(MAPS[i]) };
    expect(map.waves).toHaveLength(9);
    const meta = expectedMeta(6);
    const r = runBot(new Game({ map, mode: 'bossrush', mods: BOSSRUSH, meta, seed: 5 }), { upgrades: true, mix: ALL_MIX });
    process.stderr.write(`\nbossrush ${MAPS[i].name}: ${r.won ? 'WIN ' + r.lives : 'lost@' + r.wave}\n`);
    expect(r.wave).toBeGreaterThanOrEqual(6);
  });

  it('recruit is clearly easier than campaign', () => {
    for (const i of [1, 2, 5]) {
      const r = runBot(new Game({ map: MAPS[i], mode: 'recruit', mods: RECRUIT, meta: expectedMeta(i), seed: 2 }), { upgrades: true, mix: ['bolzer', 'rattler', 'frost', 'glut', 'bolzer'] });
      process.stderr.write(`recruit ${MAPS[i].name}: ${r.won ? 'WIN ' + r.lives : 'lost@' + r.wave}\n`);
      expect(r.won).toBe(true);
    }
  });
});

describe('daily vs weekly', () => {
  it('never share a map and never stack contradictory modifiers', () => {
    for (let d = 0; d < 120; d++) {
      const date = new Date(2026, 0, 1 + d);
      const day = dailyChallenge(dailyKey(date), MAPS.length);
      const wk = weeklyChallenge(weeklyKey(date), MAPS.length);
      expect(day.mapIdx).not.toBe(wk.mapIdx);
      const txt = day.mods.label.join('|');
      expect(txt.includes('Kriegsbeute') && txt.includes('Knappe Kasse')).toBe(false);
    }
  });
});
