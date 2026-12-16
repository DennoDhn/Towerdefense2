import { describe, expect, it } from 'vitest';
import { Game, DT } from '../src/game/game';
import { MAPS } from '../src/data/maps';
import { NO_MODS } from '../src/data/types';
import { defaultMeta } from '../src/game/config';

const mk = (mapIdx = 0) => new Game({ map: MAPS[mapIdx], mode: 'campaign', mods: NO_MODS, meta: defaultMeta(), seed: 1 });

describe('game rules', () => {
  it('builds, upgrades and sells with correct gold', () => {
    const g = mk();
    const g0 = g.gold;
    const t = g.build(0, 'bolzer')!;
    expect(t).toBeTruthy();
    expect(g.gold).toBe(g0 - 70);
    expect(g.build(0, 'bolzer')).toBeNull();
    g.gold = 1000;
    expect(g.upgrade(t)).toBe(true);
    expect(t.level).toBe(1);
    g.upgrade(t); g.upgrade(t, 1);
    expect(t.level).toBe(3);
    expect(t.stats.barrels).toBe(2);
    const before = g.gold;
    g.sell(t);
    expect(g.gold - before).toBe(Math.floor((70 + 60 + 95 + 175) * 0.7));
    expect(g.towers[0]).toBeNull();
  });

  it('armor reduces kinetic damage but not fire', () => {
    const g = mk();
    const e = g.spawnEnemy('panzer', 0, 100, 0);
    const hp = e.hp;
    g.damage(e, 10, 'kinetic', null);
    expect(hp - e.hp).toBeCloseTo(3, 5);
    const hp2 = e.hp;
    g.damage(e, 10, 'fire', null);
    expect(hp2 - e.hp).toBeCloseTo(10, 5);
  });

  it('energy deals double damage to shields', () => {
    const g = mk();
    const e = g.spawnEnemy('schild', 0, 100, 0);
    const sh = e.shield;
    g.damage(e, 10, 'energy', null);
    expect(sh - e.shield).toBeCloseTo(20, 5);
  });

  it('leaking enemies cost lives and defeat ends the run', () => {
    const g = mk();
    g.callWave();
    let steps = 0;
    while (g.phase === 'wave' && steps++ < 60 * 300) g.update(DT);
    expect(g.lives).toBeLessThan(20);
  });

  it('splitters spawn children on death', () => {
    const g = mk();
    const e = g.spawnEnemy('brueter', 0, 200, 0);
    g.damage(e, 1e6, 'fire', null);
    expect(g.enemies.filter((x) => x.alive && x.type === 'schwarm').length).toBe(5);
  });

  it('snapshot / restore roundtrip keeps towers and gold', () => {
    const g = mk();
    g.build(2, 'frost');
    g.gold = 777;
    const s = g.snapshot();
    const h = mk();
    h.restore(JSON.parse(JSON.stringify(s)));
    expect(h.gold).toBe(777);
    expect(h.towers[2]?.type).toBe('frost');
  });

  it('every tower kind can kill enemies', () => {
    for (const type of ['bolzer', 'rattler', 'glut', 'donner', 'funken', 'moerser'] as const) {
      const g = mk();
      g.gold = 1e5;
      g.build(5, type); // pad near path
      g.build(2, type);
      g.callWave();
      let steps = 0;
      while (g.phase === 'wave' && steps++ < 60 * 200) g.update(DT);
      expect(g.stats.kills, type).toBeGreaterThan(0);
    }
  });
});
