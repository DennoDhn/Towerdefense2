import { Rng } from '../core/rng';
import { angleDiff, dist2, rotateTowards, TAU } from '../core/math';
import { ENEMIES } from '../data/enemies';
import { TOWERS, investedCost } from '../data/towers';
import { endlessBossHpFactor, endlessHpScale, endlessWave } from '../data/endless';
import type { DmgType, EnemyId, TargetMode, TowerId, WaveDef } from '../data/types';
import { Path } from './path';
import { ABILITIES, BASE_LIVES, type GameConfig } from './config';
import type {
  AbilityId, Barricade, Drone, Enemy, FxEvent, PendingStrike, Projectile, ProjKind, Telegraph, Tower, Zone,
} from './types';
import type { BossAbility, TowerDef } from '../data/types';

export const DT = 1 / 60;
export const PAD_RADIUS = 40;
export const ROAD_HALF = 30;

type Phase = 'build' | 'wave' | 'victory' | 'defeat';

interface ActiveSpawner {
  wave: number;
  groups: { e: EnemyId; left: number; gap: number; next: number; path: number; alt: number }[];
}

export interface RunStats {
  kills: number;
  bossKills: number;
  goldEarned: number;
  towersBuilt: number;
  specs: number;
  abilitiesUsed: number;
  leaks: number;
  maxRank: number;
  earlyCalls: number;
  killsByType: Partial<Record<EnemyId, number>>;
  dmgByTower: Partial<Record<TowerId, number>>;
  sold: number;
  synergies: number;
  bossInterrupts: number;
}

export interface SavedTower { type: TowerId; pad: number; level: number; spec: number; mode: TargetMode; xp: number; kills: number; dmg: number }
export interface RunSnapshot {
  mapId: string;
  mode: string;
  seed: number;
  wave: number;
  gold: number;
  lives: number;
  maxLives: number;
  towers: SavedTower[];
  cds: Record<AbilityId, number>;
  stats: RunStats;
  time: number;
}

const RANK_XP = [6, 18, 45];
/** towers spot cloaked enemies only within this distance (squared) unless a Leitstand reveals them */
export const STEALTH_SIGHT2 = 150 * 150;
/** accumulated stun (s) during a boss warning that cancels the attack */
export const INTERRUPT_STUN = 0.35;
/** damage-over-time sources (kept out of the plain Enemy object so snapshots stay small) */
const burnSrc = new WeakMap<Enemy, Tower>();
const toxSrc = new WeakMap<Enemy, Tower>();

export class Game {
  readonly cfg: GameConfig;
  readonly paths: Path[];
  readonly rng: Rng;
  phase: Phase = 'build';
  gold = 0;
  lives = 0;
  maxLives = 0;
  /** number of waves started so far */
  wave = 0;
  readonly totalWaves: number;
  time = 0;
  enemies: Enemy[] = [];
  towers: (Tower | null)[];
  projectiles: Projectile[] = [];
  zones: Zone[] = [];
  barricades: Barricade[] = [];
  strikes: PendingStrike[] = [];
  drones: Drone[] = [];
  telegraphs: Telegraph[] = [];
  fx: FxEvent[] = [];
  spawners: ActiveSpawner[] = [];
  cds: Record<AbilityId, number> = { airstrike: 0, emp: 0, barricade: 0 };
  stats: RunStats = {
    kills: 0, bossKills: 0, goldEarned: 0, towersBuilt: 0, specs: 0, abilitiesUsed: 0, leaks: 0,
    maxRank: 0, earlyCalls: 0, killsByType: {}, dmgByTower: {}, sold: 0, synergies: 0, bossInterrupts: 0,
  };
  /** waves fully completed (field cleared after them) */
  cleared = 0;
  boss: Enemy | null = null;
  private uid = 1;
  private seen = new Set<EnemyId>();
  private tmp = { x: 0, y: 0, a: 0 };

  constructor(cfg: GameConfig, seen?: Iterable<EnemyId>) {
    this.cfg = cfg;
    this.rng = new Rng(cfg.seed);
    this.paths = cfg.map.paths.map((p) => new Path(p));
    this.towers = cfg.map.pads.map(() => null);
    this.totalWaves = cfg.mode === 'endless' ? Infinity : cfg.map.waves.length;
    this.gold = Math.round((cfg.map.startGold + cfg.meta.startGold) * cfg.mods.startGoldMult);
    this.maxLives = Math.max(1, Math.round((BASE_LIVES + cfg.meta.lives) * cfg.mods.livesMult));
    this.lives = this.maxLives;
    if (seen) for (const s of seen) this.seen.add(s);
  }

  // ───────────────────────────── wave control ─────────────────────────────

  waveDef(i: number): WaveDef {
    if (this.cfg.mode === 'endless' && i >= this.cfg.map.waves.length) {
      return endlessWave(i, this.cfg.seed, this.cfg.map);
    }
    return this.cfg.map.waves[i];
  }

  /** true while more waves remain to be started */
  get hasNextWave(): boolean {
    return this.wave < this.totalWaves;
  }

  get spawning(): boolean {
    return this.spawners.length > 0;
  }

  /** gold bonus for calling the next wave while enemies are still on the field */
  get earlyBonus(): number {
    if (this.phase !== 'wave') return 0;
    return 10 + this.wave * 3;
  }

  canCallWave(): boolean {
    if (this.phase === 'victory' || this.phase === 'defeat') return false;
    if (!this.hasNextWave) return false;
    if (this.phase === 'build') return true;
    return !this.spawning;
  }

  callWave(): boolean {
    if (!this.canCallWave()) return false;
    if (this.phase === 'wave') {
      const b = this.earlyBonus;
      this.addGold(b);
      this.stats.earlyCalls++;
      this.fx.push({ t: 'gold', x: 1500, y: 80, n: b });
    }
    const i = this.wave;
    const def = this.waveDef(i);
    const sp: ActiveSpawner = { wave: i, groups: [] };
    for (const g of def.groups) {
      sp.groups.push({ e: g.e, left: g.n, gap: g.gap, next: g.at ?? 0, path: g.path ?? -1, alt: 0 });
      if (!this.seen.has(g.e)) {
        this.seen.add(g.e);
        this.fx.push({ t: 'newenemy', id: g.e });
      }
    }
    this.spawners.push(sp);
    this.wave++;
    this.phase = 'wave';
    this.fx.push({ t: 'wave', n: this.wave });
    return true;
  }

  /** enemy types appearing in wave i, with counts – used for the wave preview */
  wavePreview(i: number): { e: EnemyId; n: number }[] {
    if (i >= this.totalWaves) return [];
    const map = new Map<EnemyId, number>();
    for (const g of this.waveDef(i).groups) map.set(g.e, (map.get(g.e) ?? 0) + g.n);
    return [...map].map(([e, n]) => ({ e, n }));
  }

  hpScale(waveIdx: number, boss: boolean): number {
    const mods = this.cfg.mods;
    const ramp = mods.hpRamp && mods.hpMult > 1 ? Math.min(1, waveIdx / mods.hpRamp) : 1;
    const m = this.cfg.map.hpMult * (1 + (mods.hpMult - 1) * ramp);
    if (boss) return m * (this.cfg.mode === 'endless' ? endlessHpScale(Math.max(0, waveIdx - 9)) : 1);
    if (this.cfg.mode === 'endless' && waveIdx >= this.cfg.map.waves.length) {
      return m * (1 + 0.07 * 9) * endlessHpScale(waveIdx - this.cfg.map.waves.length);
    }
    return m * (1 + 0.07 * waveIdx);
  }

  private updateSpawners(dt: number) {
    for (let s = this.spawners.length - 1; s >= 0; s--) {
      const sp = this.spawners[s];
      let done = true;
      for (const g of sp.groups) {
        if (g.left <= 0) continue;
        done = false;
        g.next -= dt;
        while (g.next <= 0 && g.left > 0) {
          let path = g.path;
          if (path < 0 || path >= this.paths.length) path = g.alt++ % this.paths.length;
          this.spawnEnemy(g.e, path, 0, sp.wave);
          g.left--;
          g.next += g.gap;
        }
      }
      if (done) this.spawners.splice(s, 1);
    }
  }

  spawnEnemy(type: EnemyId, path: number, d: number, waveIdx: number, parent?: Enemy): Enemy {
    const def = ENEMIES[type];
    const isBoss = !!def.boss;
    let hpm = this.hpScale(waveIdx, isBoss);
    if (isBoss && !parent && this.cfg.mode === 'endless' && waveIdx >= this.cfg.map.waves.length) hpm *= endlessBossHpFactor(this.cfg.seed, waveIdx, type);
    const p = this.paths[path];
    const e: Enemy = {
      uid: this.uid++, def, type, alive: true,
      hp: def.hp * hpm, maxHp: def.hp * hpm,
      shield: (def.shield ?? 0) * hpm * this.cfg.mods.shieldMult,
      maxShield: (def.shield ?? 0) * hpm * this.cfg.mods.shieldMult,
      shieldDelay: 0,
      armor: def.armor + this.cfg.mods.armorAdd,
      speed: def.speed * this.cfg.mods.speedMult * this.rng.range(0.95, 1.05),
      speedMult: 1, path, d, x: 0, y: 0, a: 0,
      offset: def.flying ? this.rng.range(-18, 18) : this.rng.range(-11, 11),
      slow: 0, slowT: 0, brittle: 0, burnDps: 0, burnT: 0, stunT: 0, shredT: 0, hitFlash: 0,
      bossT: def.boss?.spawn?.every ?? 0, phase: 0, anim: this.rng.next() * 10, healT: 0, blocked: false,
      remain: p.length - d, spawnFade: parent ? 1 : 0,
      toxDps: 0, toxT: 0, contagion: false, corrode: 0, corrodeT: 0, mark: 0, revealed: false,
      burrowT: def.burrow ? def.burrow.every * this.rng.range(0.6, 1) : 0, burrowed: false,
      abilT: def.boss?.abilities?.map((a) => a.first) ?? [], chargeT: 0, reactT: 0, revealT: 0,
    };
    p.sample(d, this.tmp);
    e.x = this.tmp.x;
    e.y = this.tmp.y;
    e.a = this.tmp.a;
    this.enemies.push(e);
    if (isBoss && !def.miniboss) {
      this.boss = e;
      this.fx.push({ t: 'boss', e });
    } else if (def.miniboss) {
      this.fx.push({ t: 'boss', e });
      if (!this.boss) this.boss = e;
    }
    return e;
  }

  // ───────────────────────────── economy / building ─────────────────────────────

  addGold(n: number) {
    this.gold += n;
    this.stats.goldEarned += n;
  }

  towerCost(type: TowerId): number {
    return Math.round(TOWERS[type].levels[0].cost * this.cfg.mods.costMult);
  }

  upgradeCost(t: Tower, spec = 0): number {
    if (t.level < 2) return Math.round(t.def.levels[t.level + 1].cost * this.cfg.mods.costMult);
    if (t.level === 2) return Math.round(t.def.specs[spec].cost * this.cfg.mods.costMult);
    return Infinity;
  }

  sellValue(t: Tower): number {
    return Math.floor(investedCost(t.def, t.level, t.spec, this.cfg.mods.costMult) * this.cfg.meta.sellRefund);
  }

  isTowerAvailable(type: TowerId): boolean {
    return this.cfg.meta.unlocked.includes(type) && !this.cfg.mods.bannedTowers.includes(type);
  }

  build(pad: number, type: TowerId): Tower | null {
    if (this.towers[pad] || this.phase === 'victory' || this.phase === 'defeat') return null;
    if (!this.isTowerAvailable(type)) return null;
    const cost = this.towerCost(type);
    if (this.gold < cost) return null;
    this.gold -= cost;
    const t = this.makeTower(TOWERS[type], pad, 0, -1);
    t.cooldown = 0.3;
    t.buildAnim = 0;
    this.towers[pad] = t;
    this.stats.towersBuilt++;
    this.fx.push({ t: 'build', x: t.x, y: t.y, tower: t });
    return t;
  }

  private makeTower(def: TowerDef, pad: number, level: number, spec: number): Tower {
    const p = this.cfg.map.pads[pad];
    return {
      uid: this.uid++, def, type: def.id, pad, x: p.x, y: p.y, level, spec,
      stats: level >= 3 ? def.specs[spec] : def.levels[level],
      angle: -Math.PI / 2, cooldown: 0, target: null, retarget: 0, mode: def.defaultTarget,
      spin: 0, recoil: 0, flash: 0, firing: false, xp: 0, rank: 0, kills: 0, dmgDealt: 0, pulses: 0,
      barrel: 0, buildAnim: 1, napalmT: 0, disabled: 0, bDmg: 1, bRate: 1, bRange: 1, jam: 1, heat: [], beamTargets: [],
    };
  }

  upgrade(t: Tower, spec = 0): boolean {
    if (t.level >= 3) return false;
    const cost = this.upgradeCost(t, spec);
    if (this.gold < cost) return false;
    this.gold -= cost;
    if (t.level < 2) {
      t.level++;
      t.stats = t.def.levels[t.level];
    } else {
      t.level = 3;
      t.spec = spec;
      t.stats = t.def.specs[spec];
      this.stats.specs++;
      if (t.spec === 0 && t.type === 'bolzer') t.mode = 'strong';
      t.heat.length = 0;
      t.beamTargets.length = 0;
    }
    t.buildAnim = 0;
    this.fx.push({ t: 'upgrade', x: t.x, y: t.y, tower: t });
    return true;
  }

  sell(t: Tower): boolean {
    if (this.cfg.mods.noSell) return false;
    const v = this.sellValue(t);
    this.gold += v;
    this.towers[t.pad] = null;
    this.stats.sold++;
    this.fx.push({ t: 'sell', x: t.x, y: t.y });
    this.fx.push({ t: 'gold', x: t.x, y: t.y - 20, n: v });
    return true;
  }

  /** damage multiplier from meta mastery + veteran rank */
  towerDmgMult(t: Tower): number {
    return (this.cfg.meta.dmg[t.type] ?? 1) * (1 + t.rank * 0.07) * t.bDmg;
  }

  towerRange(t: Tower): number {
    return t.stats.range * (1 + t.rank * 0.03) * t.bRange;
  }

  // ───────────────────────────── abilities ─────────────────────────────

  abilityLevel(id: AbilityId): number {
    return this.cfg.meta.abilities[id] ?? 0;
  }

  abilityCooldown(id: AbilityId): number {
    const lv = this.abilityLevel(id);
    return lv ? ABILITIES[id].cd[lv - 1] : Infinity;
  }

  canUseAbility(id: AbilityId): boolean {
    return this.abilityLevel(id) > 0 && this.cds[id] <= 0 && (this.phase === 'wave');
  }

  useAbility(id: AbilityId, x: number, y: number): boolean {
    if (!this.canUseAbility(id)) return false;
    const lv = this.abilityLevel(id);
    if (id === 'barricade') {
      // snap onto the nearest path point
      let best = Infinity, bp = 0, bd = 0;
      this.paths.forEach((p, pi) => {
        for (let i = 0; i < p.xs.length; i += 3) {
          const d = dist2(x, y, p.xs[i], p.ys[i]);
          if (d < best) { best = d; bp = pi; bd = i * 4; }
        }
      });
      if (best > 90 * 90) return false;
      const p = this.paths[bp];
      p.sample(bd, this.tmp);
      const hp = (320 + 160 * (lv - 1)) * this.cfg.map.hpMult * (1 + this.wave * 0.06);
      this.barricades.push({ path: bp, d: bd, x: this.tmp.x, y: this.tmp.y, a: this.tmp.a, hp, maxHp: hp, t: 25 });
      // other paths sharing that location also get blocked: handled by distance check
      this.fx.push({ t: 'ability', id, x: this.tmp.x, y: this.tmp.y });
    } else if (id === 'airstrike') {
      for (let i = 0; i < 3; i++) this.strikes.push({ x, y, t: 0.9 + i * 0.22, i });
      this.fx.push({ t: 'ability', id, x, y });
    } else if (id === 'emp') {
      const r = 150 + (lv - 1) * 20;
      for (const e of this.enemies) {
        if (!e.alive || dist2(e.x, e.y, x, y) > r * r) continue;
        if (e.shield > 0) { e.shield = 0; e.shieldDelay = 4; this.fx.push({ t: 'shieldbreak', e }); }
        const res = e.def.boss ? e.def.boss.stunResist : 1;
        e.stunT = Math.max(e.stunT, (2.2 + lv * 0.4) * res);
      }
      this.fx.push({ t: 'ability', id, x, y });
    }
    this.cds[id] = this.abilityCooldown(id);
    this.stats.abilitiesUsed++;
    return true;
  }

  private updateStrikes(dt: number) {
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i];
      s.t -= dt;
      if (s.t <= 0) {
        const lv = this.abilityLevel('airstrike');
        const ang = s.i * 2.1;
        const x = s.x + Math.cos(ang) * (s.i ? 45 : 0), y = s.y + Math.sin(ang) * (s.i ? 45 : 0);
        const dmg = (130 + 50 * (lv - 1)) * this.cfg.map.hpMult * (1 + this.wave * 0.07);
        this.explode(x, y, 85, dmg, 'explosive', null, true, true);
        this.strikes.splice(i, 1);
      }
    }
  }

  // ───────────────────────────── main update ─────────────────────────────

  update(dt = DT) {
    if (this.phase === 'victory' || this.phase === 'defeat') {
      this.updateParticlesOnly(dt);
      return;
    }
    this.time += dt;
    for (const k in this.cds) {
      const id = k as AbilityId;
      if (this.cds[id] > 0 && this.phase === 'wave') this.cds[id] = Math.max(0, this.cds[id] - dt);
    }
    this.updateSpawners(dt);
    this.updateEnemies(dt);
    this.updateTowers(dt);
    this.updateProjectiles(dt);
    this.updateZones(dt);
    this.updateDrones(dt);
    this.updateStrikes(dt);
    this.updateBarricades(dt);
    this.updateTelegraphs(dt);
    // cleanup
    if (this.enemies.some((e) => !e.alive)) this.enemies = this.enemies.filter((e) => e.alive);
    if (this.boss && !this.boss.alive) {
      this.boss = this.enemies.find((e) => e.def.boss && !e.def.miniboss) ?? this.enemies.find((e) => e.def.boss) ?? null;
    }
    if (this.lives <= 0 && this.phase === 'wave') {
      this.lives = 0;
      this.phase = 'defeat';
      this.fx.push({ t: 'defeat' });
      return;
    }
    if (this.phase === 'wave' && !this.spawning && this.enemies.length === 0) {
      // all running waves done
      let bonus = 0;
      while (this.cleared < this.wave) {
        bonus += this.cfg.mode === 'bossrush' ? 150 + this.cleared * 45 : 30 + this.cleared * 9;
        this.cleared++;
      }
      // interest on banked gold (workshop perk)
      if (this.cfg.meta.interest > 0) bonus += Math.floor(Math.min(this.gold, 600) * this.cfg.meta.interest);
      this.addGold(bonus);
      this.fx.push({ t: 'waveclear', n: this.cleared, bonus });
      this.projectiles.length = 0;
      this.telegraphs.length = 0;
      if (!this.hasNextWave) {
        this.phase = 'victory';
        this.fx.push({ t: 'victory' });
      } else this.phase = 'build';
    }
  }

  private updateParticlesOnly(dt: number) {
    for (const t of this.towers) if (t) { t.recoil *= 0.9; t.flash = Math.max(0, t.flash - dt); t.firing = false; }
  }

  private updateEnemies(dt: number) {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.anim += dt;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.spawnFade < 1) e.spawnFade = Math.min(1, e.spawnFade + dt * 3);
      // status effects
      if (e.burnT > 0) {
        e.burnT -= dt;
        this.applyDot(e, e.burnDps * dt, 'fire', burnSrc.get(e) ?? null);
        if (!e.alive) continue;
      }
      if (e.toxT > 0) {
        e.toxT -= dt;
        this.applyDot(e, e.toxDps * dt, 'toxic', toxSrc.get(e) ?? null);
        if (!e.alive) continue;
      }
      if (e.corrodeT > 0) { e.corrodeT -= dt; if (e.corrodeT <= 0) e.corrode = 0; }
      if (e.reactT > 0) e.reactT -= dt;
      if (e.revealT > 0) e.revealT -= dt;
      if (e.def.burrow) {
        e.burrowT -= dt;
        if (e.burrowT <= 0) {
          e.burrowed = !e.burrowed;
          e.burrowT = e.burrowed ? e.def.burrow.dur : e.def.burrow.every;
          this.fx.push({ t: 'burrow', e, down: e.burrowed });
        }
      }
      if (e.slowT > 0) e.slowT -= dt;
      if (e.shredT > 0) e.shredT -= dt;
      if (e.maxShield > 0) {
        if (e.shieldDelay > 0) e.shieldDelay -= dt;
        else if (e.shield < e.maxShield) e.shield = Math.min(e.maxShield, e.shield + (e.def.shieldRegen ?? 0) * dt * (e.maxShield / ((e.def.shield ?? 1) || 1)));
      }
      if (e.def.healAura) {
        e.healT -= dt;
        if (e.healT <= 0) {
          e.healT = 0.5;
          const r2 = e.def.healAura.radius ** 2;
          const amt = e.def.healAura.hps * 0.5 * this.hpScale(this.wave - 1, false);
          for (const o of this.enemies) {
            if (o !== e && o.alive && o.hp < o.maxHp && dist2(o.x, o.y, e.x, e.y) < r2) {
              o.hp = Math.min(o.maxHp, o.hp + amt * (o.def.boss ? 0.3 : 1));
            }
          }
        }
      }
      if (e.def.boss) this.updateBoss(e, dt);
      // movement
      let sp = e.speed * e.speedMult;
      if (e.slowT > 0) sp *= 1 - e.slow;
      if (e.burrowed) sp *= e.def.boss ? 0.6 : 1.35; // the giant worm digs slowly
      if (e.chargeT > 0) { e.chargeT -= dt; sp *= 2; }
      if (e.stunT > 0) { e.stunT -= dt; sp = 0; }
      e.blocked = false;
      if (!e.def.flying && this.barricades.length) {
        for (const b of this.barricades) {
          if (b.hp > 0 && dist2(e.x, e.y, b.x, b.y) < (e.def.size + 22) ** 2) {
            // only block if barricade is ahead
            const ahead = Math.cos(e.a) * (b.x - e.x) + Math.sin(e.a) * (b.y - e.y) > -4;
            if (ahead) {
              e.blocked = true;
              b.hp -= dt * (8 + e.def.lifeDmg * 12) * (e.def.boss ? 4 : 1);
              break;
            }
          }
        }
      }
      if (e.blocked) sp = 0;
      e.d += sp * dt;
      const p = this.paths[e.path];
      if (e.d >= p.length) {
        e.alive = false;
        this.lives -= e.def.lifeDmg;
        this.stats.leaks += e.def.lifeDmg;
        this.fx.push({ t: 'leak', e });
        continue;
      }
      p.sample(e.d, this.tmp);
      const nx = -Math.sin(this.tmp.a), ny = Math.cos(this.tmp.a);
      // ease offset to 0 towards the exit so groups merge nicely
      const off = e.offset;
      e.x = this.tmp.x + nx * off;
      e.y = this.tmp.y + ny * off;
      e.a = this.tmp.a;
      e.remain = p.length - e.d;
    }
  }

  private updateBoss(e: Enemy, dt: number) {
    const b = e.def.boss!;
    if (b.spawn) {
      e.bossT -= dt;
      if (e.bossT <= 0) {
        e.bossT = b.spawn.every;
        for (let i = 0; i < b.spawn.count; i++) {
          const m = this.spawnEnemy(b.spawn.id, e.path, Math.max(0, e.d - 10 - i * 14), this.wave - 1, e);
          m.offset = this.rng.range(-16, 16);
        }
      }
    }
    if (b.abilities && !e.burrowed) {
      for (let i = 0; i < b.abilities.length; i++) {
        e.abilT[i] -= dt;
        if (e.abilT[i] <= 0) {
          e.abilT[i] = b.abilities[i].every;
          this.startBossAbility(e, b.abilities[i]);
        }
      }
    }
    if (b.phases && e.phase < b.phases.length) {
      const ph = b.phases[e.phase];
      if (e.hp / e.maxHp <= ph.at) {
        e.phase++;
        const hpm = this.hpScale(this.wave - 1, true) * this.cfg.mods.shieldMult;
        if (ph.shield) { e.maxShield = ph.shield * hpm; e.shield = e.maxShield; e.shieldDelay = 0; }
        if (ph.speedMult) e.speedMult *= ph.speedMult;
        if (ph.spawn) for (let i = 0; i < ph.spawn.count; i++) {
          const m = this.spawnEnemy(ph.spawn.id, e.path, Math.max(0, e.d - 20 - i * 12), this.wave - 1, e);
          m.offset = this.rng.range(-20, 20);
        }
        this.fx.push({ t: 'phase', e, text: ph.text ?? '' });
      }
    }
  }

  private startBossAbility(e: Enemy, ab: BossAbility) {
    let x = e.x, y = e.y, r = ab.radius ?? e.def.size * 1.6;
    if (ab.kind === 'disable') {
      // aim at the most valuable cluster of towers the boss can "see"
      let best = -1;
      for (const t of this.towers) {
        if (!t || dist2(t.x, t.y, e.x, e.y) > 520 * 520) continue;
        let v = 0;
        for (const o of this.towers) if (o && dist2(o.x, o.y, t.x, t.y) < r * r) v += investedCost(o.def, o.level, o.spec) + o.dmgDealt * 0.002;
        if (v > best) { best = v; x = t.x; y = t.y; }
      }
      if (best < 0) return;
    }
    const tg: Telegraph = { kind: ab.kind, x, y, r, t: 0, T: ab.warn, boss: e, dur: ab.dur ?? 0, name: ab.name, stun: 0 };
    this.telegraphs.push(tg);
    this.fx.push({ t: 'telegraph', tg });
  }

  private updateTelegraphs(dt: number) {
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.telegraphs[i];
      const b = tg.boss;
      tg.t += dt;
      if (b.stunT > 0) tg.stun += dt;
      if (tg.kind === 'charge' || tg.kind === 'ward') { tg.x = b.x; tg.y = b.y; }
      if (!b.alive) { this.telegraphs.splice(i, 1); continue; }
      if (tg.t < tg.T) continue;
      this.telegraphs.splice(i, 1);
      if (tg.stun >= INTERRUPT_STUN) {
        // bosses stunned long enough during the warning lose their attack: rewards EMP / stun timing
        this.stats.bossInterrupts++;
        this.fx.push({ t: 'synergy', x: b.x, y: b.y - b.def.size - 20, name: 'Unterbrochen!', color: '#8fe0ff' });
        continue;
      }
      if (tg.kind === 'disable' || tg.kind === 'quake') {
        for (const t of this.towers) {
          if (!t || dist2(t.x, t.y, tg.x, tg.y) > tg.r * tg.r) continue;
          t.disabled = Math.max(t.disabled, tg.dur);
          this.fx.push({ t: 'disabled', tower: t });
        }
      } else if (tg.kind === 'charge') {
        b.chargeT = tg.dur;
      } else if (tg.kind === 'ward') {
        for (const o of this.enemies) {
          if (!o.alive || dist2(o.x, o.y, tg.x, tg.y) > tg.r * tg.r) continue;
          const v = o.maxHp * (o === b ? 0.04 : o.def.boss ? 0.12 : 0.28);
          o.shield += v;
          o.maxShield = Math.max(o.maxShield, o.shield);
          o.shieldDelay = 1;
        }
      }
      this.fx.push({ t: 'bossability', kind: tg.kind, x: tg.x, y: tg.y, r: tg.r, name: tg.name });
    }
  }

  private credit(tower: Tower, dmg: number) {
    tower.dmgDealt += dmg;
    this.stats.dmgByTower[tower.type] = (this.stats.dmgByTower[tower.type] ?? 0) + dmg;
    tower.xp += dmg;
    const need = investedCost(tower.def, tower.level, tower.spec) * RANK_XP[tower.rank];
    if (tower.rank < 3 && tower.xp >= need * this.cfg.map.hpMult) {
      tower.rank++;
      this.stats.maxRank = Math.max(this.stats.maxRank, tower.rank);
      this.fx.push({ t: 'rank', tower });
    }
  }

  private applyDot(e: Enemy, amount: number, type: 'fire' | 'toxic', src: Tower | null) {
    // DoTs ignore armor; shields soak them (poison barely scratches a shield)
    let dmg = amount * (1 + e.mark);
    if (e.shield > 0) {
      const mult = type === 'fire' ? 0.5 : 0.3;
      const a = Math.min(e.shield, dmg * mult);
      e.shield -= a;
      dmg -= a / mult;
      if (dmg <= 0) return;
    }
    e.hp -= dmg;
    if (src && this.towers[src.pad] === src) this.credit(src, dmg);
    if (e.hp <= 0) this.kill(e, src);
  }

  private react(e: Enemy, name: string, color: string) {
    this.stats.synergies++;
    if (e.reactT > 0) return;
    e.reactT = 0.9;
    this.fx.push({ t: 'synergy', x: e.x, y: e.y - e.def.size - 12, name, color });
  }

  /** apply acid: poison + armor corrosion */
  poison(e: Enemy, t: Tower) {
    const s = t.stats;
    if (!e.alive) return;
    const res = e.def.resist?.toxic ?? 1;
    const dps = (s.poisonDps ?? 0) * res * this.towerDmgMult(t);
    if (dps >= e.toxDps || e.toxT < 0.5) { e.toxDps = dps; toxSrc.set(e, t); }
    e.toxT = Math.max(e.toxT, s.poisonTime ?? 3);
    if (s.contagion) e.contagion = true;
    if (s.corrode) {
      e.corrode = Math.min(Math.max(e.corrode, s.corrodeMax ?? 4), e.corrode + s.corrode);
      e.corrodeT = 4;
    }
  }

  /** Central damage function. Returns damage dealt to hp. */
  damage(e: Enemy, amount: number, type: DmgType, tower: Tower | null, pierce = 0, bossMult = 1, ignoreResist = false): number {
    if (!e.alive || e.burrowed) return 0;
    let dmg = amount;
    if (tower) dmg *= this.towerDmgMult(tower);
    if (e.mark > 0) dmg *= 1 + e.mark;
    // ── synergies ──
    if (type === 'cold' && e.burnT > 0 && e.burnDps > 0) {
      dmg += e.burnDps * 2.5;
      e.burnT = 0;
      this.react(e, 'Thermoschock', '#ffd0a0');
    } else if (type === 'fire' && e.toxT > 0.2 && e.reactT <= 0) {
      const boom = e.toxDps * 2.2;
      e.toxT = 0;
      this.react(e, 'Verpuffung', '#b6ff5c');
      this.explode(e.x, e.y, 58, boom, 'fire', tower, false, false);
      if (!e.alive) return 0;
    } else if (type === 'energy' && e.slowT > 0) {
      dmg *= 1.35;
      if (e.reactT <= 0) this.react(e, 'Supraleitung', '#9fe8ff');
    } else if (type === 'kinetic' && e.corrode >= 4 && e.armor > 0 && e.reactT <= 0 && e.def.armor >= 6) {
      this.react(e, 'Durchschlag', '#c8ff7a');
    }
    if (e.def.boss && bossMult !== 1) dmg *= bossMult;
    let res = e.def.resist?.[type] ?? 1;
    if (ignoreResist && res < 1) res = 1;
    dmg *= res;
    if (e.slowT > 0 && e.brittle > 0) dmg *= 1 + e.brittle;
    if (e.shredT > 0) dmg *= 1.15;
    if (e.shield > 0) {
      const mult = type === 'energy' ? 2 : type === 'fire' ? 0.5 : type === 'toxic' ? 0.3 : 1;
      const absorb = Math.min(e.shield, dmg * mult);
      e.shield -= absorb;
      dmg -= absorb / mult;
      e.shieldDelay = 2.5;
      if (e.shield <= 0) this.fx.push({ t: 'shieldbreak', e });
      if (dmg <= 0.001) { e.hitFlash = 0.06; return 0; }
    }
    if (type === 'kinetic' || type === 'explosive') {
      let armor = Math.max(0, e.armor - e.corrode) * (e.shredT > 0 ? 0.5 : 1) * (type === 'explosive' ? 0.5 : 1) * (1 - pierce);
      if (armor > 0) dmg = Math.max(dmg * 0.15, dmg - armor);
    }
    e.hp -= dmg;
    e.hitFlash = 0.08;
    if (e.def.stealth) e.revealT = 1.2;
    if (tower) this.credit(tower, dmg);
    if (e.hp <= 0) this.kill(e, tower);
    return dmg;
  }

  private kill(e: Enemy, tower: Tower | null) {
    if (!e.alive) return;
    e.alive = false;
    e.hp = 0;
    const bounty = Math.max(1, Math.round(e.def.bounty * this.cfg.mods.bountyMult * this.cfg.meta.bounty));
    this.addGold(bounty);
    this.stats.kills++;
    this.stats.killsByType[e.type] = (this.stats.killsByType[e.type] ?? 0) + 1;
    if (e.def.boss) this.stats.bossKills++;
    if (tower) tower.kills++;
    this.fx.push({ t: 'death', e });
    if (bounty >= 5) this.fx.push({ t: 'gold', x: e.x, y: e.y - 10, n: bounty });
    if (e.contagion && e.toxT > 0) {
      const src = toxSrc.get(e);
      for (const o of this.enemies) {
        if (o === e || !o.alive || o.def.flying || dist2(o.x, o.y, e.x, e.y) > 85 * 85) continue;
        if (o.toxDps < e.toxDps) { o.toxDps = e.toxDps; if (src) toxSrc.set(o, src); }
        o.toxT = Math.max(o.toxT, 2.5);
        o.contagion = true;
      }
      this.fx.push({ t: 'splat', x: e.x, y: e.y, r: 85 });
    }
    if (e.def.split) {
      for (let i = 0; i < e.def.split.count; i++) {
        const m = this.spawnEnemy(e.def.split.id, e.path, Math.max(0, e.d - 8 + i * 6), this.wave - 1, e);
        m.offset = this.rng.range(-14, 14);
        m.x = e.x; m.y = e.y;
      }
    }
  }

  // ───────────────────────────── towers ─────────────────────────────

  private canTarget(t: Tower, e: Enemy): boolean {
    return e.def.flying ? t.def.air : t.def.ground;
  }

  private findTarget(t: Tower, range: number, minRange = 0): Enemy | null {
    const r2 = range * range, m2 = minRange * minRange;
    let best: Enemy | null = null;
    let bestV = Infinity;
    for (const e of this.enemies) {
      if (!e.alive || e.spawnFade < 0.3 || e.burrowed || !this.canTarget(t, e)) continue;
      const d2 = dist2(t.x, t.y, e.x, e.y);
      if (d2 > r2 || d2 < m2) continue;
      if (e.def.stealth && !e.revealed && d2 > STEALTH_SIGHT2) continue;
      let v: number;
      switch (t.mode) {
        case 'first': v = e.remain; break;
        case 'last': v = -e.remain; break;
        case 'strong': v = -(e.hp + e.shield) - (e.def.boss ? 1e6 : 0); break;
        case 'close': v = d2; break;
      }
      if (v < bestV) { bestV = v; best = e; }
    }
    return best;
  }

  private validTarget(t: Tower, e: Enemy | null, range: number, minRange = 0): boolean {
    if (!e || !e.alive || e.burrowed) return false;
    const d2 = dist2(t.x, t.y, e.x, e.y);
    if (e.def.stealth && !e.revealed && d2 > STEALTH_SIGHT2) return false;
    return d2 <= range * range && d2 >= minRange * minRange;
  }

  /** auras, jamming and stealth detection – recomputed every tick */
  private updateAuras() {
    for (const e of this.enemies) { e.revealed = e.revealT > 0; e.mark = 0; }
    for (const t of this.towers) if (t) { t.bDmg = 1; t.bRate = 1; t.bRange = 1; t.jam = 1; }
    for (const s of this.towers) {
      if (!s || s.def.kind !== 'support' || s.disabled > 0) continue;
      const st = s.stats;
      const r2 = st.range * st.range;
      for (const t of this.towers) {
        if (!t || t === s || t.def.kind === 'support' || dist2(t.x, t.y, s.x, s.y) > r2) continue;
        t.bDmg = Math.max(t.bDmg, 1 + (st.auraDmg ?? 0));
        t.bRate = Math.max(t.bRate, 1 + (st.auraRate ?? 0));
        t.bRange = Math.max(t.bRange, 1 + (st.auraRange ?? 0));
      }
      for (const e of this.enemies) {
        if (!e.alive || dist2(e.x, e.y, s.x, s.y) > r2) continue;
        e.revealed = true;
        if (st.mark) e.mark = Math.max(e.mark, st.mark);
      }
    }
    for (const e of this.enemies) {
      const j = e.def.jammer;
      if (!j || !e.alive || e.burrowed) continue;
      const r2 = j.radius * j.radius;
      for (const t of this.towers) if (t && dist2(t.x, t.y, e.x, e.y) < r2) t.jam = Math.min(t.jam, j.mult);
    }
  }

  private updateTowers(dt: number) {
    this.updateAuras();
    for (const t of this.towers) {
      if (!t) continue;
      t.buildAnim = Math.min(1, t.buildAnim + dt * 2.5);
      t.recoil = Math.max(0, t.recoil - dt * 6);
      t.flash = Math.max(0, t.flash - dt);
      if (t.disabled > 0) {
        t.disabled -= dt;
        t.firing = false;
        t.spin = Math.max(0, t.spin - dt);
        for (let i = 0; i < t.heat.length; i++) t.heat[i] = 0;
        continue;
      }
      t.cooldown = Math.max(-DT, t.cooldown - dt * t.bRate * t.jam);
      const s = t.stats;
      const range = this.towerRange(t);
      t.retarget -= dt;
      if (t.retarget <= 0 || !this.validTarget(t, t.target, range, s.minRange)) {
        t.target = this.findTarget(t, range, s.minRange);
        t.retarget = 0.15;
      }
      const tg = t.target;
      t.firing = false;
      switch (t.def.kind) {
        case 'gun': this.towerGun(t, tg, dt); break;
        case 'minigun': this.towerMinigun(t, tg, dt); break;
        case 'flame': this.towerFlame(t, tg, dt); break;
        case 'rocket': this.towerRocket(t, tg, dt); break;
        case 'tesla': this.towerTesla(t, tg, dt); break;
        case 'frost': this.towerFrost(t, dt); break;
        case 'mortar': this.towerMortar(t, tg, dt); break;
        case 'laser': this.towerLaser(t, dt); break;
        case 'acid': this.towerAcid(t, tg, dt); break;
        case 'drone': case 'support': break;
      }
    }
  }

  private aim(t: Tower, tg: Enemy, dt: number, turn: number): boolean {
    const a = Math.atan2(tg.y - t.y, tg.x - t.x);
    t.angle = rotateTowards(t.angle, a, turn * dt);
    return Math.abs(angleDiff(t.angle, a)) < 0.25;
  }

  private muzzle(t: Tower, len: number) {
    return { x: t.x + Math.cos(t.angle) * len, y: t.y + Math.sin(t.angle) * len };
  }

  private towerGun(t: Tower, tg: Enemy | null, dt: number) {
    if (!tg) return;
    const aimed = this.aim(t, tg, dt, 9);
    if (!aimed || t.cooldown > 0) return;
    t.cooldown += 1 / t.stats.rate;
    t.recoil = 1;
    t.flash = 0.06;
    t.barrel = (t.barrel + 1) % (t.stats.barrels ?? 1);
    const m = this.muzzle(t, t.spec === 0 ? 34 : 26);
    this.fx.push({ t: 'shot', tower: t, x: m.x, y: m.y, a: t.angle });
    if (t.spec === 0) {
      // sniper: instant hit
      const crit = this.rng.chance(t.stats.crit ?? 0);
      const dmg = t.stats.dmg * (crit ? t.stats.critMult ?? 1 : 1);
      this.fx.push({ t: 'tracer', x1: m.x, y1: m.y, x2: tg.x, y2: tg.y, heavy: true });
      const done = this.damage(tg, dmg, 'kinetic', t, t.stats.pierce ?? 0);
      this.fx.push({ t: 'hit', x: tg.x, y: tg.y, kind: 'sniper' });
      if (crit || done > 150) this.fx.push({ t: 'dmg', x: tg.x, y: tg.y - 16, n: Math.round(done), crit });
    } else {
      this.fireProjectile('bullet', t, m.x, m.y, tg, t.stats.dmg, 0, 1000);
    }
  }

  private towerMinigun(t: Tower, tg: Enemy | null, dt: number) {
    const s = t.stats;
    if (!tg) {
      t.spin = Math.max(0, t.spin - dt / 1.2);
      return;
    }
    const aimed = this.aim(t, tg, dt, 7);
    t.spin = Math.min(1, t.spin + dt / (s.spinUp ?? 1.5));
    if (!aimed) return;
    const rate = s.rate * (0.22 + 0.78 * t.spin);
    let shots = 0;
    while (t.cooldown <= 0 && shots < 4) {
      t.cooldown += 1 / rate;
      shots++;
      t.recoil = 0.5;
      t.flash = 0.05;
      t.firing = true;
      const m = this.muzzle(t, 30);
      // spread
      const spread = 0.06;
      const hitChance = 0.96;
      if (this.rng.chance(hitChance)) {
        this.damage(tg, s.dmg, 'kinetic', t, s.pierce ?? 0);
        if (s.shred) tg.shredT = 2;
        if (this.rng.chance(0.35)) {
          const ox = this.rng.range(-6, 6), oy = this.rng.range(-6, 6);
          this.fx.push({ t: 'tracer', x1: m.x, y1: m.y, x2: tg.x + ox, y2: tg.y + oy, heavy: false });
          this.fx.push({ t: 'hit', x: tg.x + ox, y: tg.y + oy, kind: 'spark' });
        }
      } else {
        const a = t.angle + this.rng.range(-spread, spread) * 3;
        this.fx.push({ t: 'tracer', x1: m.x, y1: m.y, x2: m.x + Math.cos(a) * 200, y2: m.y + Math.sin(a) * 200, heavy: false });
      }
      if (shots === 1) this.fx.push({ t: 'shot', tower: t, x: m.x, y: m.y, a: t.angle });
      if (!tg.alive) break;
    }
  }

  private towerFlame(t: Tower, tg: Enemy | null, dt: number) {
    const s = t.stats;
    if (!tg) return;
    this.aim(t, tg, dt, 6);
    t.firing = true;
    const range = this.towerRange(t);
    if (t.cooldown > 0) return;
    t.cooldown += 1 / s.rate;
    const cone = s.cone ?? 0.4;
    const r2 = range * range;
    for (const e of this.enemies) {
      if (!e.alive || e.def.flying || e.burrowed) continue;
      const d2 = dist2(t.x, t.y, e.x, e.y);
      if (d2 > (range + e.def.size) ** 2) continue;
      const a = Math.atan2(e.y - t.y, e.x - t.x);
      const tol = cone + Math.atan2(e.def.size, Math.sqrt(d2) + 1);
      if (Math.abs(angleDiff(t.angle, a)) > tol && d2 > 400) continue;
      if (d2 > r2 + 900) continue;
      this.damage(e, s.dmg, 'fire', t, 0, 1, s.ignoreResist);
      if (!e.alive) continue;
      let res = e.def.resist?.fire ?? 1;
      if (s.ignoreResist && res < 1) res = 1;
      const dps = (s.burnDps ?? 0) * res * this.towerDmgMult(t);
      if (dps >= e.burnDps || e.burnT < 0.5) { e.burnDps = dps; burnSrc.set(e, t); }
      e.burnT = Math.max(e.burnT, s.burnTime ?? 2);
    }
    if (s.napalm) {
      t.napalmT -= 1 / s.rate;
      if (t.napalmT <= 0) {
        t.napalmT = 0.55;
        const d = Math.min(range * 0.8, Math.sqrt(dist2(t.x, t.y, tg.x, tg.y)));
        this.zones.push({ x: t.x + Math.cos(t.angle) * d, y: t.y + Math.sin(t.angle) * d, r: 34, dps: s.napalm, t: 2.6, T: 2.6, tower: t });
        if (this.zones.length > 40) this.zones.shift();
      }
    }
  }

  private towerRocket(t: Tower, tg: Enemy | null, dt: number) {
    const s = t.stats;
    if (!tg) return;
    const aimed = this.aim(t, tg, dt, 5);
    if (!aimed || t.cooldown > 0) return;
    t.cooldown = 1 / s.rate;
    t.recoil = 1;
    t.flash = 0.1;
    if (s.salvo) {
      const range = this.towerRange(t);
      const targets: Enemy[] = [];
      for (const e of this.enemies) if (e.alive && this.canTarget(t, e) && dist2(t.x, t.y, e.x, e.y) < range * range) targets.push(e);
      targets.sort((a, b) => a.remain - b.remain);
      for (let i = 0; i < s.salvo; i++) {
        const e = targets.length ? targets[i % targets.length] : tg;
        const side = i % 2 ? 1 : -1;
        const m = { x: t.x + Math.cos(t.angle + side * 0.6) * 18, y: t.y + Math.sin(t.angle + side * 0.6) * 18 };
        const p = this.fireProjectile('minirocket', t, m.x, m.y, e, s.dmg, s.splash ?? 40, 300);
        p.a = t.angle + side * (0.5 + i * 0.15);
        p.t = -i * 0.07;
      }
      this.fx.push({ t: 'launch', x: t.x, y: t.y, kind: 'salvo' });
    } else {
      t.barrel = (t.barrel + 1) % 2;
      const side = t.barrel ? 1 : -1;
      const m = { x: t.x + Math.cos(t.angle) * 20 - Math.sin(t.angle) * side * 8, y: t.y + Math.sin(t.angle) * 20 + Math.cos(t.angle) * side * 8 };
      const p = this.fireProjectile('rocket', t, m.x, m.y, tg, s.dmg, s.splash ?? 50, t.spec === 1 ? 230 : 260);
      p.a = t.angle;
      this.fx.push({ t: 'launch', x: m.x, y: m.y, kind: t.spec === 1 ? 'heavy' : 'rocket' });
    }
  }

  private towerTesla(t: Tower, tg: Enemy | null, dt: number) {
    const s = t.stats;
    if (!tg || t.cooldown > 0) return;
    t.cooldown = 1 / s.rate;
    t.flash = 0.15;
    const hit = new Set<Enemy>();
    const pts: number[] = [t.x, t.y - 22];
    let cur: Enemy | null = tg;
    let dmg = s.dmg;
    const jumps = s.chains ?? 1;
    const cr2 = (s.chainRange ?? 80) ** 2;
    for (let i = 0; i <= jumps && cur; i++) {
      hit.add(cur);
      pts.push(cur.x, cur.y);
      this.damage(cur, dmg, 'energy', t);
      if (s.stun && cur.alive) {
        const res = cur.def.boss ? cur.def.boss.stunResist : 1;
        cur.stunT = Math.max(cur.stunT, s.stun * res);
      }
      dmg *= 0.86;
      // next
      let next: Enemy | null = null, bd = cr2;
      const cx = cur.x, cy = cur.y;
      for (const e of this.enemies) {
        if (!e.alive || hit.has(e) || !this.canTarget(t, e)) continue;
        const d = dist2(cx, cy, e.x, e.y);
        if (d < bd) { bd = d; next = e; }
      }
      cur = next;
    }
    this.fx.push({ t: 'chain', pts, heavy: t.spec === 1 });
    this.fx.push({ t: 'shot', tower: t, x: t.x, y: t.y - 22, a: 0 });
  }

  private towerFrost(t: Tower, _dt: number) {
    const s = t.stats;
    if (t.cooldown > 0) return;
    const range = this.towerRange(t);
    const r2 = range * range;
    let any = false;
    for (const e of this.enemies) if (e.alive && dist2(t.x, t.y, e.x, e.y) <= r2) { any = true; break; }
    if (!any) return;
    t.cooldown = 1 / s.rate;
    t.pulses++;
    const freeze = !!s.freezeEvery && t.pulses % s.freezeEvery === 0;
    for (const e of this.enemies) {
      if (!e.alive || dist2(t.x, t.y, e.x, e.y) > r2) continue;
      this.damage(e, s.dmg, 'cold', t);
      if (!e.alive) continue;
      const slow = (s.slow ?? 0) * (e.def.boss ? 0.6 : 1);
      if (slow >= e.slow || e.slowT <= 0) e.slow = slow;
      e.slowT = Math.max(e.slowT, s.slowTime ?? 2);
      if (s.brittle) e.brittle = Math.max(e.brittle, s.brittle);
      if (freeze) {
        const res = e.def.boss ? e.def.boss.stunResist : 1;
        e.stunT = Math.max(e.stunT, (s.stun ?? 1) * res);
      }
    }
    t.flash = 0.3;
    this.fx.push({ t: 'pulse', x: t.x, y: t.y, r: range, freeze });
  }

  private towerMortar(t: Tower, tg: Enemy | null, dt: number) {
    const s = t.stats;
    if (!tg) return;
    // predict
    const T = 1.15;
    const p = this.paths[tg.path];
    let sp = tg.speed * tg.speedMult * (tg.slowT > 0 ? 1 - tg.slow : 1);
    if (tg.stunT > 0 || tg.blocked) sp = 0;
    p.sample(Math.min(p.length, tg.d + sp * T), this.tmp);
    const px = this.tmp.x, py = this.tmp.y;
    const a = Math.atan2(py - t.y, px - t.x);
    t.angle = rotateTowards(t.angle, a, 4 * dt);
    if (Math.abs(angleDiff(t.angle, a)) > 0.3 || t.cooldown > 0) return;
    t.cooldown = 1 / s.rate;
    t.recoil = 1;
    t.flash = 0.12;
    const pr = this.fireProjectile('shell', t, t.x, t.y, null, s.dmg, s.splash ?? 70, 0);
    pr.tx = px; pr.ty = py; pr.T = T;
    this.fx.push({ t: 'launch', x: t.x, y: t.y, kind: 'mortar' });
  }

  private towerLaser(t: Tower, dt: number) {
    const s = t.stats;
    const n = s.beams ?? 1;
    const range = this.towerRange(t);
    while (t.beamTargets.length < n) { t.beamTargets.push(null); t.heat.push(0); }
    let any = false;
    for (let i = 0; i < n; i++) {
      let e = t.beamTargets[i];
      if (!this.validTarget(t, e, range)) {
        e = null;
        if (i === 0) e = t.target;
        else {
          // nearest other enemy not already lased
          let bd = range * range;
          for (const o of this.enemies) {
            if (!o.alive || o.burrowed || !this.canTarget(t, o) || t.beamTargets.includes(o)) continue;
            if (o.def.stealth && !o.revealed) continue;
            const d = dist2(t.x, t.y, o.x, o.y);
            if (d < bd) { bd = d; e = o; }
          }
        }
        if (e !== t.beamTargets[i]) t.heat[i] = 0;
        t.beamTargets[i] = e;
      }
      if (e) any = true;
    }
    const main = t.beamTargets.find((e) => e) ?? null;
    if (!main) { for (let i = 0; i < n; i++) t.heat[i] = Math.max(0, t.heat[i] - dt); return; }
    this.aim(t, main, dt, 10);
    t.firing = any;
    const rampT = s.rampTime ?? 2.5;
    for (let i = 0; i < n; i++) if (t.beamTargets[i]) t.heat[i] = Math.min(1, t.heat[i] + dt / rampT);
    if (t.cooldown > 0) return;
    t.cooldown += 0.1;
    for (let i = 0; i < n; i++) {
      const e = t.beamTargets[i];
      if (!e) continue;
      const mult = 1 + ((s.ramp ?? 1) - 1) * t.heat[i] * t.heat[i];
      this.damage(e, s.dmg * 0.1 * mult, 'energy', t);
      if (!e.alive) { t.beamTargets[i] = null; t.heat[i] *= 0.5; }
    }
  }

  private towerAcid(t: Tower, tg: Enemy | null, dt: number) {
    const s = t.stats;
    if (!tg) return;
    const aimed = this.aim(t, tg, dt, 6);
    if (!aimed || t.cooldown > 0) return;
    t.cooldown += 1 / s.rate;
    t.recoil = 1;
    t.flash = 0.1;
    const T = 0.55;
    const p = this.paths[tg.path];
    let sp = tg.speed * tg.speedMult * (tg.slowT > 0 ? 1 - tg.slow : 1);
    if (tg.stunT > 0 || tg.blocked) sp = 0;
    p.sample(Math.min(p.length, tg.d + sp * T), this.tmp);
    const m = this.muzzle(t, 24);
    const pr = this.fireProjectile('glob', t, m.x, m.y, null, s.dmg, s.splash ?? 40, 0);
    pr.tx = this.tmp.x + (tg.x - this.tmp.x) * 0.2; pr.ty = this.tmp.y + (tg.y - this.tmp.y) * 0.2; pr.T = T;
    this.fx.push({ t: 'launch', x: m.x, y: m.y, kind: 'acid' });
  }

  private updateDrones(dt: number) {
    // sync drone count with towers
    const counts = new Map<Tower, number>();
    for (let i = this.drones.length - 1; i >= 0; i--) {
      const d = this.drones[i];
      const t = d.tower;
      if (this.towers[t.pad] !== t || (t.stats.drones ?? 0) <= (counts.get(t) ?? 0)) { this.drones.splice(i, 1); continue; }
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    for (const t of this.towers) {
      if (!t || t.def.kind !== 'drone') continue;
      const want = t.stats.drones ?? 0;
      for (let c = counts.get(t) ?? 0; c < want; c++) {
        this.drones.push({ tower: t, i: c, x: t.x, y: t.y, a: t.angle, vx: 0, vy: 0, target: null, cd: 0.4 + c * 0.2, retarget: 0 });
      }
    }
    const tm = this.time;
    for (const d of this.drones) {
      const t = d.tower;
      const s = t.stats;
      const range = this.towerRange(t);
      d.retarget -= dt;
      const ok = d.target && d.target.alive && !d.target.burrowed && dist2(d.target.x, d.target.y, t.x, t.y) < range * range
        && (!s.bombs || !d.target.def.flying);
      if (!ok || d.retarget <= 0) {
        d.retarget = 0.4;
        let best: Enemy | null = null, bv = Infinity;
        if (t.disabled <= 0) for (const e of this.enemies) {
          if (!e.alive || e.burrowed || e.spawnFade < 0.3 || (s.bombs && e.def.flying)) continue;
          if (dist2(e.x, e.y, t.x, t.y) > range * range) continue;
          if (e.def.stealth && !e.revealed && dist2(e.x, e.y, d.x, d.y) > 70 * 70) continue;
          // spread drones over targets: prefer close-to-exit, penalise targets other drones already took
          let v = e.remain + dist2(e.x, e.y, d.x, d.y) * 0.002;
          for (const o of this.drones) if (o !== d && o.target === e) v += 120;
          if (t.mode === 'strong') v = -(e.hp + e.shield) + (v - e.remain);
          if (v < bv) { bv = v; best = e; }
        }
        d.target = best;
      }
      const n = Math.max(1, s.drones ?? 1);
      let gx: number, gy: number;
      const tg = d.target;
      if (tg && t.disabled <= 0) {
        const oa = tm * 1.6 + (d.i / n) * TAU;
        const orbit = s.bombs ? 8 : 62;
        gx = tg.x + Math.cos(oa) * orbit; gy = tg.y + Math.sin(oa) * orbit;
      } else {
        const oa = tm * 0.9 + (d.i / n) * TAU;
        gx = t.x + Math.cos(oa) * 34; gy = t.y + Math.sin(oa) * 34;
      }
      const dx = gx - d.x, dy = gy - d.y;
      const dd = Math.hypot(dx, dy) || 1;
      const spd = (s.droneSpeed ?? 200) * Math.min(1, dd / 40 + 0.35);
      const k = Math.min(1, dt * 5);
      d.vx += ((dx / dd) * spd - d.vx) * k;
      d.vy += ((dy / dd) * spd - d.vy) * k;
      d.x += d.vx * dt; d.y += d.vy * dt;
      const face = tg && !s.bombs ? Math.atan2(tg.y - d.y, tg.x - d.x) : Math.atan2(d.vy, d.vx);
      d.a = rotateTowards(d.a, face, 8 * dt);
      d.cd -= dt * t.bRate * t.jam;
      if (!tg || t.disabled > 0 || d.cd > 0) continue;
      const dist = Math.sqrt(dist2(tg.x, tg.y, d.x, d.y));
      if (s.bombs) {
        if (dist > 30) continue;
        d.cd = 1 / s.rate;
        const b = this.fireProjectile('bomb', t, d.x, d.y, null, s.dmg, s.splash ?? 55, 0);
        b.tx = tg.x; b.ty = tg.y; b.T = 0.35;
      } else {
        if (dist > 115) continue;
        d.cd = 1 / s.rate;
        this.damage(tg, s.dmg, 'kinetic', t, s.pierce ?? 0);
        this.fx.push({ t: 'tracer', x1: d.x, y1: d.y, x2: tg.x, y2: tg.y, heavy: false });
        this.fx.push({ t: 'shot', tower: t, x: d.x, y: d.y, a: d.a });
      }
    }
  }

  private fireProjectile(kind: ProjKind, t: Tower | null, x: number, y: number, tg: Enemy | null, dmg: number, splash: number, speed: number): Projectile {
    const p: Projectile = {
      kind, alive: true, x, y, sx: x, sy: y, tx: tg ? tg.x : x, ty: tg ? tg.y : y, vx: 0, vy: 0,
      a: t ? t.angle : 0, speed, target: tg, dmg, splash, tower: t, t: 0, T: 1, crit: false,
      air: tg ? !!tg.def.flying : false,
    };
    this.projectiles.push(p);
    return p;
  }

  private updateProjectiles(dt: number) {
    for (const p of this.projectiles) {
      if (!p.alive) continue;
      p.t += dt;
      if (p.t < 0) continue;
      if (p.kind === 'glob') {
        const f = Math.min(1, p.t / p.T);
        p.x = p.sx + (p.tx - p.sx) * f;
        p.y = p.sy + (p.ty - p.sy) * f;
        if (f >= 1) {
          p.alive = false;
          const tw = p.tower;
          const rr = p.splash;
          for (const e of this.enemies) {
            if (!e.alive || e.def.flying || e.burrowed) continue;
            if (dist2(p.x, p.y, e.x, e.y) > (rr + e.def.size * 0.5) ** 2) continue;
            this.damage(e, p.dmg, 'toxic', tw);
            if (tw) this.poison(e, tw);
          }
          this.fx.push({ t: 'splat', x: p.x, y: p.y, r: rr });
        }
        continue;
      }
      if (p.kind === 'shell' || p.kind === 'bomblet' || p.kind === 'bomb') {
        const f = Math.min(1, p.t / p.T);
        p.x = p.sx + (p.tx - p.sx) * f;
        p.y = p.sy + (p.ty - p.sy) * f;
        if (f >= 1) {
          p.alive = false;
          const tw = p.tower;
          const st = tw?.stats;
          if (p.kind === 'shell' && st?.bomblets) {
            this.explode(p.x, p.y, p.splash * 0.7, p.dmg * 0.6, 'explosive', tw, false, false);
            for (let i = 0; i < st.bomblets; i++) {
              const ang = (i / st.bomblets) * TAU + this.rng.range(-0.3, 0.3);
              const r = this.rng.range(30, 62);
              const b = this.fireProjectile('bomblet', tw, p.x, p.y, null, p.dmg * 0.6, 52, 0);
              b.tx = p.x + Math.cos(ang) * r; b.ty = p.y + Math.sin(ang) * r; b.T = this.rng.range(0.25, 0.45);
            }
          } else {
            this.explode(p.x, p.y, p.splash, p.dmg, 'explosive', tw, p.kind === 'shell', false, p.kind === 'bomb' ? undefined : st?.stun);
          }
        }
        continue;
      }
      // homing projectiles
      const tg = p.target;
      if (tg && tg.alive) { p.tx = tg.x; p.ty = tg.y; }
      const dx = p.tx - p.x, dy = p.ty - p.y;
      const d = Math.hypot(dx, dy);
      if (p.kind === 'bullet') {
        const step = p.speed * dt;
        if (d <= step + 6) {
          p.alive = false;
          if (tg && tg.alive) {
            this.damage(tg, p.dmg, 'kinetic', p.tower, p.tower?.stats.pierce ?? 0);
            this.fx.push({ t: 'hit', x: tg.x, y: tg.y, kind: 'bullet' });
          }
          continue;
        }
        p.a = Math.atan2(dy, dx);
        p.x += (dx / d) * step;
        p.y += (dy / d) * step;
      } else {
        // rockets: accelerate and steer
        const want = Math.atan2(dy, dx);
        const turn = p.kind === 'minirocket' ? 6 : 4;
        p.a = rotateTowards(p.a, want, turn * dt * (1 + p.t * 2));
        p.speed = Math.min(p.kind === 'minirocket' ? 620 : 560, p.speed + dt * 600);
        const step = p.speed * dt;
        p.x += Math.cos(p.a) * step;
        p.y += Math.sin(p.a) * step;
        if (d <= step + 8 || p.t > 4) {
          p.alive = false;
          const st = p.tower?.stats;
          this.explode(p.x, p.y, p.splash, p.dmg, 'explosive', p.tower, p.kind === 'rocket' && (p.tower?.spec === 1), true, undefined, st?.bossMult);
        }
      }
    }
    if (this.projectiles.length > 0 && this.projectiles.some((p) => !p.alive)) {
      this.projectiles = this.projectiles.filter((p) => p.alive);
    }
  }

  explode(x: number, y: number, r: number, dmg: number, type: DmgType, tower: Tower | null, big: boolean, hitsAir: boolean, stun?: number, bossMult = 1) {
    const r2 = r * r;
    for (const e of this.enemies) {
      if (!e.alive || e.burrowed) continue;
      if (e.def.flying && !hitsAir) continue;
      const d2 = dist2(x, y, e.x, e.y);
      const rr = r + e.def.size * 0.5;
      if (d2 > rr * rr) continue;
      // falloff: 100% in inner half, 50% at edge
      const f = d2 < r2 * 0.25 ? 1 : 1 - 0.5 * Math.min(1, (Math.sqrt(d2) - r * 0.5) / (r * 0.5));
      const done = this.damage(e, dmg * f, type, tower, 0, bossMult);
      if (big && done > 200) this.fx.push({ t: 'dmg', x: e.x, y: e.y - 18, n: Math.round(done), crit: false });
      if (stun && e.alive) {
        const res = e.def.boss ? e.def.boss.stunResist : 1;
        e.stunT = Math.max(e.stunT, stun * res);
      }
    }
    this.fx.push({ t: 'explode', x, y, r, big });
  }

  private updateZones(dt: number) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.t -= dt;
      if (z.t <= 0) { this.zones.splice(i, 1); continue; }
      const r2 = z.r * z.r;
      for (const e of this.enemies) {
        if (!e.alive || e.def.flying || e.burrowed) continue;
        if (dist2(z.x, z.y, e.x, e.y) < r2) this.damage(e, z.dps * dt, 'fire', z.tower, 0, 1, true);
      }
    }
  }

  private updateBarricades(dt: number) {
    for (let i = this.barricades.length - 1; i >= 0; i--) {
      const b = this.barricades[i];
      b.t -= dt;
      if (b.hp <= 0 || b.t <= 0) {
        this.barricades.splice(i, 1);
        this.fx.push({ t: 'explode', x: b.x, y: b.y, r: 30, big: false });
      }
    }
  }

  // ───────────────────────────── results / persistence ─────────────────────────────

  stars(): number {
    if (this.phase !== 'victory') return 0;
    const r = this.lives / this.maxLives;
    return r >= 0.999 ? 3 : r >= 0.5 ? 2 : 1;
  }

  snapshot(): RunSnapshot {
    const towers: SavedTower[] = [];
    for (const t of this.towers) if (t) towers.push({ type: t.type, pad: t.pad, level: t.level, spec: t.spec, mode: t.mode, xp: t.xp, kills: t.kills, dmg: t.dmgDealt });
    return {
      mapId: this.cfg.map.id, mode: this.cfg.mode, seed: this.cfg.seed, wave: this.wave, gold: this.gold,
      lives: this.lives, maxLives: this.maxLives, towers, cds: { ...this.cds }, stats: JSON.parse(JSON.stringify(this.stats)), time: this.time,
    };
  }

  restore(s: RunSnapshot) {
    this.wave = s.wave;
    this.cleared = s.wave;
    this.gold = s.gold;
    this.lives = s.lives;
    this.maxLives = s.maxLives;
    this.cds = { ...s.cds };
    this.stats = { ...this.stats, ...s.stats };
    this.time = s.time;
    for (const st of s.towers) {
      const def = TOWERS[st.type];
      const p = this.cfg.map.pads[st.pad];
      if (!p) continue;
      if (!def) continue;
      const t = this.makeTower(def, st.pad, st.level, st.spec);
      t.mode = st.mode; t.xp = st.xp; t.kills = st.kills; t.dmgDealt = st.dmg;
      // recompute rank
      while (t.rank < 3 && t.xp >= investedCost(def, t.level, t.spec) * RANK_XP[t.rank] * this.cfg.map.hpMult) t.rank++;
      this.towers[st.pad] = t;
    }
    for (let i = 0; i < s.wave; i++) for (const g of this.waveDef(i).groups) this.seen.add(g.e);
    this.phase = this.wave >= this.totalWaves ? 'victory' : 'build';
  }
}
