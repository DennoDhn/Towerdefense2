import { Game, DT } from './game';
import type { TowerId } from '../data/types';
import { TOWERS } from '../data/towers';

export interface BotOptions {
  upgrades: boolean;
  /** which towers the bot uses, in priority order cycling */
  mix: TowerId[];
  specPick?: (t: TowerId) => number;
  maxSeconds?: number;
}

/** pad score = amount of path within a given range */
function padScores(g: Game, range: number): number[] {
  return g.cfg.map.pads.map((p) => {
    let n = 0;
    for (const path of g.paths) for (let i = 0; i < path.xs.length; i += 2) {
      const dx = path.xs[i] - p.x, dy = path.ys[i] - p.y;
      if (dx * dx + dy * dy < range * range) n++;
    }
    return n;
  });
}

/**
 * A simple but reasonable automatic player. Used for balance tests and for the
 * live battle running behind the main menu.
 */
export class AutoPlayer {
  private mixIdx = 0;
  private think = 0;
  private cache = new Map<number, number[]>();
  private generic: number[];
  constructor(private g: Game, private o: BotOptions) {
    this.generic = padScores(g, 175);
  }
  private scoreFor(t: TowerId) {
    const r = Math.min(TOWERS[t].levels[0].range, 260);
    if (!this.cache.has(r)) this.cache.set(r, padScores(this.g, r));
    return this.cache.get(r)!;
  }
  act() {
    const g = this.g, o = this.o;
    for (let guard = 0; guard < 20; guard++) {
      const want = o.mix[this.mixIdx % o.mix.length];
      if (!g.isTowerAvailable(want)) { this.mixIdx++; continue; }
      let sc = this.scoreFor(want);
      if (TOWERS[want].kind === 'support') {
        // support towers go where they buff the most towers
        const r = TOWERS[want].levels[0].range;
        sc = g.cfg.map.pads.map((p) => g.towers.filter((t) => t && (t.x - p.x) ** 2 + (t.y - p.y) ** 2 < r * r).length);
        if (Math.max(...sc) < 3) { this.mixIdx++; continue; }
      }
      const free = g.towers.map((t, i) => (t ? -1 : i)).filter((i) => i >= 0).sort((a, b) => sc[b] - sc[a])[0];
      const built = g.towers.filter(Boolean).length;
      const ups = g.towers.filter((t) => t && t.level < 3).sort((a, b) => this.generic[b!.pad] - this.generic[a!.pad]);
      const wantUpgrade = o.upgrades && ups.length > 0 && (free === undefined || built >= 4 + Math.floor(g.wave / 2));
      if (wantUpgrade) {
        const t = ups[0]!;
        const spec = o.specPick ? o.specPick(t.type) : t.pad % 2;
        if (g.gold >= g.upgradeCost(t, spec)) { g.upgrade(t, spec); continue; }
        if (free !== undefined && built < 4 + g.wave && g.gold >= g.towerCost(want) + g.upgradeCost(t, spec)) {
          g.build(free, want); this.mixIdx++; continue;
        }
        break;
      }
      if (free !== undefined && g.gold >= g.towerCost(want)) { g.build(free, want); this.mixIdx++; continue; }
      break;
    }
  }
  /** call once per simulation tick before game.update */
  step(dt = DT) {
    const g = this.g;
    if (g.phase === 'build') { this.act(); g.callWave(); }
    this.think -= dt;
    if (this.think <= 0) { this.act(); this.think = 1; }
  }
}

export function runBot(g: Game, o: BotOptions): { won: boolean; lives: number; wave: number; time: number } {
  const bot = new AutoPlayer(g, o);
  const maxT = o.maxSeconds ?? 3600;
  while (g.phase !== 'victory' && g.phase !== 'defeat' && g.time < maxT) {
    bot.step(DT);
    g.update(DT);
    g.fx.length = 0;
  }
  return { won: g.phase === 'victory', lives: g.lives, wave: g.wave, time: g.time };
}

export const ALL_MIX: TowerId[] = ['bolzer', 'frost', 'rattler', 'aetzer', 'donner', 'glut', 'lanze', 'funken', 'leitstand', 'hangar', 'moerser', 'bolzer'];
/** the original seven towers only – checks the game stays winnable without the new unlocks */
export const CLASSIC_MIX: TowerId[] = ['bolzer', 'frost', 'rattler', 'donner', 'glut', 'funken', 'moerser', 'bolzer'];
