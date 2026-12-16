import type { SaveData } from './save';
import type { Game } from '../game/game';
import { ACHIEVEMENTS, type Achievement } from '../data/achievements';
import { TOWERS } from '../data/towers';
import { addXp, progressContracts, contractText, runXp, type LevelUp } from './career';

export interface RunResult {
  mapId: string;
  mode: string;
  won: boolean;
  stars: number;
  wave: number;
  cleared: number;
  lives: number;
  maxLives: number;
  towers: number;
  earlyCalls: number;
  maxRank: number;
  maxGold: number;
  kills: number;
  synergies: number;
  interrupts: number;
  time: number;
  dailyKey?: string;
  weeklyKey?: string;
}

export interface Reward {
  cogs: number;
  lines: { label: string; n: number }[];
  newStars: number;
  achievements: Achievement[];
  xp: number;
  levelUps: LevelUp[];
  contracts: string[];
}

export function resultFromGame(g: Game, maxGold: number, dailyKey?: string, weeklyKey?: string): RunResult {
  return {
    mapId: g.cfg.map.id, mode: g.cfg.mode, won: g.phase === 'victory', stars: g.stars(), wave: g.wave,
    cleared: g.cleared, lives: g.lives, maxLives: g.maxLives, towers: g.towers.filter(Boolean).length,
    earlyCalls: g.stats.earlyCalls, maxRank: g.stats.maxRank, maxGold, kills: g.stats.kills, dailyKey, weeklyKey,
    synergies: g.stats.synergies, interrupts: g.stats.bossInterrupts, time: g.time,
  };
}

/** Apply a finished run to the save and compute the cog reward. */
export function applyRun(save: SaveData, r: RunResult, g: Game, tier: number): Reward {
  const lines: Reward['lines'] = [];
  const mp = (save.maps[r.mapId] ??= { stars: 0, nightmare: 0, endless: 0, plays: 0 });
  mp.plays++;
  let newStars = 0;
  const waveCogs = Math.round(r.cleared * tier * (r.mode === 'endless' || r.mode === 'recruit' ? 0.5 : r.mode === 'bossrush' ? 3 : 1));
  if (waveCogs > 0) lines.push({ label: `${r.cleared} Wellen abgewehrt`, n: waveCogs });
  if (r.mode === 'campaign') {
    if (r.won) {
      lines.push({ label: 'Sieg', n: 6 * tier });
      if (r.stars > mp.stars) {
        newStars = r.stars - mp.stars;
        lines.push({ label: `${newStars} neue${newStars > 1 ? '' : 'r'} Stern${newStars > 1 ? 'e' : ''}`, n: newStars * 6 * tier });
        mp.stars = r.stars;
      }
    }
    if (r.won && (!mp.fastest || r.time < mp.fastest)) mp.fastest = Math.round(r.time);
  } else if (r.mode === 'recruit') {
    if (r.won) {
      lines.push({ label: 'Rekrut-Sieg', n: 3 * tier });
      mp.recruit = 1;
    }
  } else if (r.mode === 'bossrush') {
    const prev = mp.bossrush ?? 0;
    if (r.won && prev < 9) lines.push({ label: 'Bossjagd gemeistert', n: 30 * tier });
    mp.bossrush = Math.max(prev, r.won ? 9 : r.cleared);
  } else if (r.mode === 'weekly' && r.weeklyKey) {
    if (r.won && !save.weekly.done[r.weeklyKey]) {
      save.weekly.done[r.weeklyKey] = true;
      save.weekly.completed++;
      lines.push({ label: 'Wochenoperation erfüllt', n: 120 });
    }
  } else if (r.mode === 'nightmare') {
    if (r.won) {
      lines.push({ label: 'Albtraum-Sieg', n: 14 * tier });
      if (mp.nightmare === 0) lines.push({ label: 'Erster Albtraum-Sieg', n: 20 * tier });
      mp.nightmare = Math.max(mp.nightmare, r.stars);
    }
    for (const l of lines) l.n *= 1;
  } else if (r.mode === 'endless') {
    if (r.wave > mp.endless) {
      if (mp.endless > 0) lines.push({ label: `Neuer Rekord (Welle ${r.wave})`, n: 10 + tier * 2 });
      mp.endless = r.wave;
    }
  } else if (r.mode === 'daily' && r.dailyKey) {
    const d = save.daily;
    const prevBest = d.best[r.dailyKey] ?? 0;
    if (r.won && prevBest < 99) {
      lines.push({ label: 'Tagesauftrag erfüllt', n: 40 });
      // streak: consecutive days
      const y = new Date(r.dailyKey);
      y.setDate(y.getDate() - 1);
      const yk = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
      d.streak = d.last === yk ? d.streak + 1 : 1;
      d.last = r.dailyKey;
      d.completed++;
      if (d.streak > 1) lines.push({ label: `Serie: ${d.streak} Tage`, n: Math.min(30, d.streak * 5) });
      d.best[r.dailyKey] = 99;
    } else if (!r.won) {
      d.best[r.dailyKey] = Math.max(prevBest, r.wave);
    }
  }
  // stats
  save.stats.runs++;
  if (r.won) save.stats.wins++;
  save.stats.kills += g.stats.kills;
  save.stats.bossKills += g.stats.bossKills;
  save.stats.gold += g.stats.goldEarned;
  save.stats.towers += g.stats.towersBuilt;
  for (const t of g.towers) if (t && t.level === 3) {
    const k = `${t.type}:${TOWERS[t.type].specs[t.spec].id}`;
    if (!save.specsUsed.includes(k)) save.specsUsed.push(k);
  }
  // records
  save.records.synergies = Math.max(save.records.synergies, r.synergies);
  save.records.maxKills = Math.max(save.records.maxKills, r.kills);
  // contracts
  const perfect = r.won && r.lives === r.maxLives;
  const doneContracts = r.mode === 'recruit' ? [] : progressContracts(save, g, r.won, perfect);
  for (const c of doneContracts) {
    lines.push({ label: `Auftrag: ${contractText(c)}`, n: c.reward });
    save.contracts.completed++;
  }
  // commander rank
  const xp = runXp(g, r.won, tier);
  const levelUps = addXp(save, xp);
  for (const u of levelUps) lines.push({ label: `Kommandantenrang ${u.level}`, n: u.cogs });
  const achievements = checkAchievements(save, r);
  for (const a of achievements) lines.push({ label: `Auszeichnung: ${a.name}`, n: a.reward });
  const cogs = lines.reduce((s, l) => s + l.n, 0);
  save.cogs += cogs;
  save.cogsEarned += cogs;
  return { cogs, lines, newStars, achievements, xp, levelUps, contracts: doneContracts.map(contractText) };
}

export function checkAchievements(save: SaveData, r: RunResult | null): Achievement[] {
  const out: Achievement[] = [];
  // the easy difficulty never counts towards run-based awards
  if (r && r.mode === 'recruit') r = null;
  for (const a of ACHIEVEMENTS) {
    if (save.achievements.includes(a.id)) continue;
    if (a.check(save, r)) {
      save.achievements.push(a.id);
      out.push(a);
    }
  }
  return out;
}
