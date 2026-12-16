import { Rng } from './rng';
import type { SaveData } from './save';
import type { Game } from '../game/game';
import { ENEMIES } from '../data/enemies';
import { TOWERS, TOWER_ORDER } from '../data/towers';
import { MAPS } from '../data/maps';
import type { EnemyId, TowerId } from '../data/types';

/*
 * Career = the long-term layer on top of the workshop:
 *  - commander rank (XP from every run, never lost) with a reward on every level
 *  - contracts: three concrete goals that always refresh instantly when done
 *  - paint jobs: purely cosmetic, earned through rank, achievements and weeklies
 * Everything is earned by playing. No timers, no randomised loot.
 */

// ───────────────────────────── commander rank ─────────────────────────────

export const MAX_LEVEL = 50;
/** XP needed to go from level lv to lv+1 */
export const levelXp = (lv: number) => 260 + lv * 140;

const TITLES: [number, string][] = [
  [1, 'Anwärter'], [3, 'Gefreiter'], [6, 'Unteroffizier'], [10, 'Feldwebel'], [15, 'Leutnant'],
  [20, 'Hauptmann'], [27, 'Major'], [35, 'Oberst'], [45, 'General'], [50, 'Rostbezwinger'],
];
export function rankTitle(lv: number): string {
  let t = TITLES[0][1];
  for (const [l, name] of TITLES) if (lv >= l) t = name;
  return t;
}

/** XP earned for a run: rewards effort (waves, kills) and success (wins, bosses). */
export function runXp(g: Game, won: boolean, tier: number): number {
  const s = g.stats;
  let xp = g.cleared * (8 + tier * 3) + Math.min(400, s.kills * 0.6) + s.bossKills * 40 + s.synergies * 0.5 + s.bossInterrupts * 15;
  if (won) xp += 80 + tier * 30;
  if (g.cfg.mode === 'recruit') xp *= 0.6;
  if (g.cfg.mode === 'nightmare') xp *= 1.5;
  return Math.round(xp);
}

export interface LevelUp { level: number; cogs: number; unlocks: string[] }

export function addXp(save: SaveData, xp: number): LevelUp[] {
  const c = save.career;
  c.xp += xp;
  const ups: LevelUp[] = [];
  while (c.level < MAX_LEVEL && c.xp >= levelXp(c.level)) {
    c.xp -= levelXp(c.level);
    c.level++;
    const unlocks = PAINTS.filter((p) => p.level === c.level).map((p) => `Lackierung „${p.name}“`);
    if (TITLES.some(([l]) => l === c.level)) unlocks.push(`Rang „${rankTitle(c.level)}“`);
    ups.push({ level: c.level, cogs: 8 + c.level * 2, unlocks });
  }
  if (c.level >= MAX_LEVEL) c.xp = 0;
  return ups;
}

// ───────────────────────────── paint jobs ─────────────────────────────

export interface Paint {
  id: string;
  name: string;
  /** hull colours: main plate and recessed plate */
  steel: string;
  dark: string;
  /** trim colour on the plates */
  trim: string;
  level?: number;
  achievement?: string;
  weekly?: number;
  hint: string;
}

export const PAINTS: Paint[] = [
  { id: 'werk', name: 'Werksgrau', steel: '#5d6266', dark: '#3a3d40', trim: '#8a8f94', hint: 'Standard' },
  { id: 'tarn', name: 'Flecktarn', steel: '#56603e', dark: '#363d27', trim: '#8a9460', level: 3, hint: 'Kommandantenrang 3' },
  { id: 'sand', name: 'Wüstensand', steel: '#8a7550', dark: '#5a4a32', trim: '#c4a874', level: 7, hint: 'Kommandantenrang 7' },
  { id: 'polar', name: 'Polarweiß', steel: '#a9b4ba', dark: '#6d7a82', trim: '#e6f0f4', level: 12, hint: 'Kommandantenrang 12' },
  { id: 'nacht', name: 'Nachtschwarz', steel: '#2e2f33', dark: '#1a1b1e', trim: '#c23b3b', level: 18, hint: 'Kommandantenrang 18' },
  { id: 'rost', name: 'Edelrost', steel: '#7a4a2e', dark: '#4e2e1c', trim: '#c97a40', level: 25, hint: 'Kommandantenrang 25' },
  { id: 'kupfer', name: 'Kupferkrone', steel: '#8a5a3a', dark: '#5a3422', trim: '#e0a060', achievement: 'king', hint: 'Auszeichnung „Königsmörder“' },
  { id: 'sturm', name: 'Sturmblau', steel: '#3e5266', dark: '#26323e', trim: '#7fc8ff', weekly: 3, hint: '3 Wochenoperationen abschließen' },
  { id: 'messing', name: 'Prunkmessing', steel: '#9a7a3a', dark: '#5e4a22', trim: '#ffd36b', level: 40, hint: 'Kommandantenrang 40' },
];

export function paintUnlocked(save: SaveData, p: Paint): boolean {
  if (p.level !== undefined) return save.career.level >= p.level;
  if (p.achievement) return save.achievements.includes(p.achievement);
  if (p.weekly !== undefined) return save.weekly.completed >= p.weekly;
  return true;
}

// ───────────────────────────── contracts ─────────────────────────────

export type ContractKind = 'kill' | 'dmg' | 'synergy' | 'interrupt' | 'waves' | 'boss' | 'win' | 'specs' | 'perfect';

export interface Contract {
  kind: ContractKind;
  /** enemy id / tower id / map id depending on kind */
  key?: string;
  goal: number;
  prog: number;
  reward: number;
}

export function contractText(c: Contract): string {
  switch (c.kind) {
    case 'kill': return `Zerstöre ${c.goal} × ${ENEMIES[c.key as EnemyId].name}`;
    case 'dmg': return `Verursache ${fmtK(c.goal)} Schaden mit ${TOWERS[c.key as TowerId].name}`;
    case 'synergy': return `Löse ${c.goal} Synergien aus (z. B. Frost auf Brennende)`;
    case 'interrupt': return `Unterbrich ${c.goal} Bossangriffe durch Betäubung`;
    case 'waves': return `Wehre ${c.goal} Wellen ab`;
    case 'boss': return `Besiege ${c.goal} Bosse oder Zwischenbosse`;
    case 'win': return `Gewinne einen Einsatz auf „${MAPS.find((m) => m.id === c.key)?.name ?? '?'}“`;
    case 'specs': return `Bringe ${c.goal} Türme in einem Einsatz zur Spezialisierung`;
    case 'perfect': return `Gewinne einen Einsatz ohne Integritätsverlust`;
  }
}

const fmtK = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));

/** create a contract the player can actually work on right now */
function makeContract(save: SaveData, rng: Rng, taken: Set<string>): Contract {
  const unlocked = TOWER_ORDER.filter((t) => TOWERS[t].unlockCost === 0 || (save.workshop[`unlock_${t}`] ?? 0) > 0);
  const seen = save.seen.filter((e) => !ENEMIES[e].boss);
  const openMaps = MAPS.filter((m, i) => i === 0 || (save.maps[MAPS[i - 1].id]?.stars ?? 0) > 0 || (save.maps[m.id]?.plays ?? 0) > 0);
  const lvl = save.career.level;
  const scale = 1 + Math.min(2, lvl / 15);
  for (let guard = 0; guard < 30; guard++) {
    const kind = rng.pick<ContractKind>(['kill', 'kill', 'dmg', 'dmg', 'synergy', 'interrupt', 'waves', 'boss', 'win', 'specs', 'perfect']);
    let c: Contract | null = null;
    if (kind === 'kill' && seen.length) {
      const e = rng.pick(seen);
      const goal = Math.round((ENEMIES[e].hp < 60 ? 120 : ENEMIES[e].hp < 200 ? 50 : 20) * scale / 5) * 5;
      c = { kind, key: e, goal, prog: 0, reward: 14 + Math.round(scale * 6) };
    } else if (kind === 'dmg') {
      const t = rng.pick(unlocked.filter((x) => TOWERS[x].kind !== 'support'));
      c = { kind, key: t, goal: Math.round(25000 * scale / 5000) * 5000, prog: 0, reward: 16 + Math.round(scale * 6) };
    } else if (kind === 'synergy' && save.stats.runs >= 2) {
      c = { kind, goal: Math.round(40 * scale / 10) * 10, prog: 0, reward: 18 + Math.round(scale * 6) };
    } else if (kind === 'interrupt' && (save.workshop['ab_emp'] ?? 0) > 0) {
      c = { kind, goal: 3, prog: 0, reward: 30 };
    } else if (kind === 'waves') {
      c = { kind, goal: Math.round(25 * scale / 5) * 5, prog: 0, reward: 12 + Math.round(scale * 6) };
    } else if (kind === 'boss' && save.stats.bossKills > 0) {
      c = { kind, goal: Math.round(3 * scale), prog: 0, reward: 20 + Math.round(scale * 6) };
    } else if (kind === 'win' && openMaps.length > 1) {
      const m = rng.pick(openMaps);
      c = { kind, key: m.id, goal: 1, prog: 0, reward: 10 + m.tier * 5 };
    } else if (kind === 'specs' && save.stats.wins > 0) {
      c = { kind, goal: lvl > 10 ? 5 : 3, prog: 0, reward: 22 };
    } else if (kind === 'perfect' && save.stats.wins > 1) {
      c = { kind, goal: 1, prog: 0, reward: 30 };
    }
    if (!c) continue;
    const id = c.kind + ':' + (c.key ?? '');
    if (taken.has(id)) continue;
    taken.add(id);
    return c;
  }
  return { kind: 'waves', goal: 20, prog: 0, reward: 15 };
}

export function ensureContracts(save: SaveData) {
  const cs = save.contracts;
  const taken = new Set(cs.list.map((c) => c.kind + ':' + (c.key ?? '')));
  while (cs.list.length < 3) {
    const rng = new Rng(9001 + cs.n * 7919);
    cs.n++;
    cs.list.push(makeContract(save, rng, taken));
  }
}

/** swap one contract for a fresh one (free, once after every finished run) */
export function rerollContract(save: SaveData, idx: number) {
  const cs = save.contracts;
  if (!cs.reroll) return;
  cs.list.splice(idx, 1);
  cs.reroll = false;
  ensureContracts(save);
}

/** advance contracts with a finished run; returns the ones completed */
export function progressContracts(save: SaveData, g: Game, won: boolean, perfect: boolean): Contract[] {
  const done: Contract[] = [];
  const s = g.stats;
  for (const c of save.contracts.list) {
    switch (c.kind) {
      case 'kill': c.prog += s.killsByType[c.key as EnemyId] ?? 0; break;
      case 'dmg': c.prog += Math.round(s.dmgByTower[c.key as TowerId] ?? 0); break;
      case 'synergy': c.prog += s.synergies; break;
      case 'interrupt': c.prog += s.bossInterrupts; break;
      case 'waves': c.prog += g.cleared; break;
      case 'boss': c.prog += s.bossKills; break;
      case 'win': if (won && g.cfg.map.id === c.key) c.prog = 1; break;
      case 'specs': c.prog = Math.max(c.prog, g.towers.filter((t) => t && t.level === 3).length); break;
      case 'perfect': if (won && perfect) c.prog = 1; break;
    }
    if (c.prog >= c.goal) done.push(c);
  }
  save.contracts.list = save.contracts.list.filter((c) => c.prog < c.goal);
  save.contracts.reroll = true;
  ensureContracts(save);
  return done;
}
