import { Rng, hashString } from '../core/rng';
import { NO_MODS, type Modifiers, type TowerId } from './types';
import { TOWERS } from './towers';

const TOWER_NAMES = Object.fromEntries(Object.entries(TOWERS).map(([k, v]) => [k, v.name])) as Record<TowerId, string>;

export const NIGHTMARE: Modifiers = {
  ...NO_MODS, hpMult: 1.35, speedMult: 1.08, armorAdd: 2, bountyMult: 0.9, livesMult: 0.5, shieldMult: 1.3, startGoldMult: 1.25, hpRamp: 5,
  label: ['Albtraum: bis +35% Lebenspunkte (steigt bis Welle 6), schneller, +2 Panzerung, halbe Integrität, +25% Startgold'],
};

export const ENDLESS: Modifiers = { ...NO_MODS, label: ['Endlos: Die Wellen hören nie auf.'] };

export const RECRUIT: Modifiers = {
  ...NO_MODS, hpMult: 0.72, livesMult: 1.5, bountyMult: 1.1,
  label: ['Rekrut: −28% Lebenspunkte der Gegner, mehr Integrität, halbe Belohnung'],
};

export const BOSSRUSH: Modifiers = {
  ...NO_MODS, startGoldMult: 2.8, hpMult: 1.1,
  label: ['Bossjagd: Neun Bosse hintereinander. Viel Startgold, hohe Prämien nach jeder Welle.'],
};

interface DailyMod { id: string; text: string; apply: (m: Modifiers) => void }

const DAILY_POOL: DailyMod[] = [
  { id: 'armored', text: 'Gehärteter Stahl: Gegner +3 Panzerung', apply: (m) => (m.armorAdd += 3) },
  { id: 'fast', text: 'Rostfieber: Gegner 15% schneller', apply: (m) => (m.speedMult *= 1.15) },
  { id: 'tough', text: 'Zähe Brut: Gegner +30% Lebenspunkte', apply: (m) => (m.hpMult *= 1.3) },
  { id: 'poor', text: 'Knappe Kasse: −30% Startgold', apply: (m) => (m.startGoldMult *= 0.7) },
  { id: 'rich', text: 'Kriegsbeute: +50% Startgold', apply: (m) => (m.startGoldMult *= 1.5) },
  { id: 'shields', text: 'Schildgeneratoren: Schilde +60%', apply: (m) => (m.shieldMult *= 1.6) },
  { id: 'glass', text: 'Glaskanone: nur 10 Basis-Integrität', apply: (m) => (m.livesMult *= 0.5) },
  { id: 'cheap', text: 'Ausverkauf: Türme kosten 20% weniger', apply: (m) => (m.costMult *= 0.8) },
  { id: 'nosell', text: 'Keine Rückgabe: Verkaufen nicht möglich', apply: (m) => (m.noSell = true) },
  { id: 'bounty', text: 'Kopfgeld: +25% Beute', apply: (m) => (m.bountyMult *= 1.25) },
];

const BANNABLE: TowerId[] = ['bolzer', 'rattler', 'frost', 'glut', 'donner', 'funken', 'moerser', 'lanze', 'aetzer', 'hangar'];

export function dailyKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

const CONFLICTS = [['rich', 'poor'], ['cheap', 'pricey'], ['tough', 'elite']];
/** pick n modifiers without contradictory pairs (e.g. +50% and −30% start gold) */
function pickMods(rng: Rng, pool: DailyMod[], n: number): DailyMod[] {
  const out: DailyMod[] = [];
  for (const p of rng.shuffle([...pool])) {
    if (out.length >= n) break;
    if (out.some((o) => CONFLICTS.some((c) => c.includes(o.id) && c.includes(p.id)))) continue;
    out.push(p);
  }
  return out;
}

/** Deterministic daily challenge: map, seed and 2-3 modifiers derived from the date. */
export function dailyChallenge(key: string, mapCount: number): { mapIdx: number; seed: number; mods: Modifiers } {
  const seed = hashString('boltwerk-' + key);
  const rng = new Rng(seed);
  const mods: Modifiers = { ...NO_MODS, bannedTowers: [], label: [] };
  let mapIdx = rng.int(0, mapCount - 1);
  // never the same map as this week's operation
  const [y, mo, d] = key.split('-').map(Number);
  if (y && mo && d && mapCount > 1 && mapIdx === weeklyChallenge(weeklyKey(new Date(y, mo - 1, d)), mapCount).mapIdx) mapIdx = (mapIdx + 1) % mapCount;
  for (const p of pickMods(rng, DAILY_POOL, rng.int(2, 3))) { p.apply(mods); mods.label.push(p.text); }
  if (rng.chance(0.6)) {
    const ban = rng.shuffle([...BANNABLE]).slice(0, rng.int(1, 2));
    mods.bannedTowers = ban;
    mods.label.push('Gesperrt: ' + ban.map((b) => TOWER_NAMES[b]).join(', '));
  }
  return { mapIdx, seed, mods };
}

/** ISO-like week key, e.g. 2026-W51 (weeks start on Monday) */
export function weeklyKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const wk = Math.ceil(((d.getTime() - y0.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(wk).padStart(2, '0')}`;
}

const WEEKLY_POOL: DailyMod[] = [
  ...DAILY_POOL.filter((d) => !['rich', 'cheap', 'bounty'].includes(d.id)),
  { id: 'elite', text: 'Elite-Brut: Gegner +20% Lebenspunkte und +1 Panzerung', apply: (m) => { m.hpMult *= 1.2; m.armorAdd += 1; } },
  { id: 'pricey', text: 'Kriegswirtschaft: Türme kosten 15% mehr', apply: (m) => (m.costMult *= 1.15) },
];

/** The weekly operation: a harder, fixed challenge for the whole week. */
export function weeklyChallenge(key: string, mapCount: number): { mapIdx: number; seed: number; mods: Modifiers } {
  const seed = hashString('boltwerk-weekly-' + key);
  const rng = new Rng(seed);
  const mods: Modifiers = { ...NO_MODS, bannedTowers: [], label: [] };
  const mapIdx = rng.int(1, mapCount - 1);
  for (const p of pickMods(rng, WEEKLY_POOL, 3)) { p.apply(mods); mods.label.push(p.text); }
  const ban = rng.shuffle([...BANNABLE]).slice(0, 2);
  mods.bannedTowers = ban;
  mods.label.push('Gesperrt: ' + ban.map((b) => TOWER_NAMES[b]).join(', '));
  return { mapIdx, seed, mods };
}
