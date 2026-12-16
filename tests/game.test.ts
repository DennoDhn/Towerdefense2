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
    for (const type of ['bolzer', 'rattler', 'glut', 'donner', 'funken', 'moerser', 'lanze', 'aetzer', 'hangar'] as const) {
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

  it('poison ignores armor', () => {
    const g = mk();
    const e = g.spawnEnemy('panzer', 0, 100, 0);
    const hp = e.hp;
    g.damage(e, 10, 'toxic', null);
    expect(hp - e.hp).toBeCloseTo(10, 5);
  });

  it('synergy: cold on a burning enemy triggers a thermal shock', () => {
    const g = mk();
    const e = g.spawnEnemy('krabbler', 0, 100, 0);
    e.hp = e.maxHp = 1000;
    e.burnDps = 10; e.burnT = 2;
    g.damage(e, 5, 'cold', null);
    expect(1000 - e.hp).toBeCloseTo(5 + 25, 5);
    expect(e.burnT).toBe(0);
    expect(g.stats.synergies).toBe(1);
  });

  it('synergy: fire on a poisoned enemy explodes and hits neighbours', () => {
    const g = mk();
    const a = g.spawnEnemy('krabbler', 0, 300, 0);
    const b = g.spawnEnemy('krabbler', 0, 305, 0);
    g.update(DT);
    for (const e of [a, b]) { e.hp = e.maxHp = 1000; }
    a.toxDps = 40; a.toxT = 3;
    g.damage(a, 1, 'fire', null);
    expect(1000 - b.hp).toBeGreaterThan(40);
    expect(a.toxT).toBe(0);
  });

  it('burrowed enemies are immune to direct hits', () => {
    const g = mk();
    const e = g.spawnEnemy('graeber', 0, 100, 0);
    e.burrowed = true;
    expect(g.damage(e, 500, 'kinetic', null)).toBe(0);
  });

  it('stealthed enemies are only seen up close', () => {
    const g = mk();
    g.gold = 1e5;
    const t = g.build(5, 'lanze')!;
    const e = g.spawnEnemy('schleicher', 0, 0, 0);
    e.spawnFade = 1;
    // place the enemy inside range but beyond stealth sight
    const ang = 0.7;
    e.x = t.x + Math.cos(ang) * 160; e.y = t.y + Math.sin(ang) * 160;
    const find = (g as any).findTarget.bind(g);
    expect(find(t, 400)).toBeNull();
    e.x = t.x + 90; e.y = t.y;
    expect(find(t, 400)).toBe(e);
    e.x = t.x + Math.cos(ang) * 160; e.y = t.y + Math.sin(ang) * 160;
    e.revealed = true;
    expect(find(t, 400)).toBe(e);
  });

  it('support towers buff neighbours without stacking', () => {
    // a map with a pad that has two neighbours inside the max aura range
    const R = 148;
    const mi = MAPS.findIndex((m) => m.pads.some((p, i) => m.pads.filter((q, j) => j !== i && (p.x - q.x) ** 2 + (p.y - q.y) ** 2 < R * R).length >= 2));
    expect(mi).toBeGreaterThanOrEqual(0);
    const g = mk(mi);
    g.gold = 1e5;
    const pads = g.cfg.map.pads;
    const d2 = (a: number, b: number) => (pads[a].x - pads[b].x) ** 2 + (pads[a].y - pads[b].y) ** 2;
    // a gun pad with two support pads within aura range
    let gi = -1, s1 = -1, s2 = -1;
    for (let i = 0; i < pads.length && gi < 0; i++) {
      const close = pads.map((_, j) => j).filter((j) => j !== i && d2(i, j) < R * R);
      if (close.length >= 2) [gi, s1, s2] = [i, close[0], close[1]];
    }
    expect(gi, 'map has a cluster of pads').toBeGreaterThanOrEqual(0);
    const gun = g.build(gi, 'bolzer')!;
    const sup = g.build(s1, 'leitstand')!;
    g.upgrade(sup); g.upgrade(sup);
    g.update(DT);
    const one = gun.bDmg;
    expect(one).toBeGreaterThan(1);
    const sup2 = g.build(s2, 'leitstand')!;
    g.upgrade(sup2); g.upgrade(sup2);
    g.update(DT);
    expect(gun.bDmg).toBeCloseTo(one, 5);
  });

  it('stunning a boss during its warning interrupts the attack', () => {
    const g = mk(4);
    const boss = g.spawnEnemy('walze', 0, 200, 3);
    g.update(DT);
    const ab = boss.def.boss!.abilities![0];
    (g as any).startBossAbility(boss, ab);
    expect(g.telegraphs.length).toBe(1);
    boss.stunT = 1;
    for (let i = 0; i < 60 * (ab.warn + 0.2); i++) g.update(DT);
    expect(g.telegraphs.length).toBe(0);
    expect(g.stats.bossInterrupts).toBe(1);
  });

  it('an ignored boss warning hits the towers', () => {
    const g = mk(4);
    g.gold = 1e5;
    const t = g.build(0, 'bolzer')!;
    const boss = g.spawnEnemy('walze', 0, 200, 3);
    g.update(DT);
    boss.x = t.x; boss.y = t.y;
    const ab = boss.def.boss!.abilities![0];
    (g as any).startBossAbility(boss, ab);
    g.telegraphs[0].x = t.x; g.telegraphs[0].y = t.y;
    for (let i = 0; i < 60 * (ab.warn + 0.05); i++) { g.update(DT); g.telegraphs[0] && ((g.telegraphs[0].x = t.x), (g.telegraphs[0].y = t.y)); }
    expect(g.stats.bossInterrupts).toBe(0);
    expect(t.disabled).toBeGreaterThan(0);
  });
});
