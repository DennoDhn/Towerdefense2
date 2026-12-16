import { Rng, hashString } from '../core/rng';
import { NO_MODS, type Modifiers, type TowerId } from './types';

export const NIGHTMARE: Modifiers = {
  ...NO_MODS, hpMult: 1.45, speedMult: 1.08, armorAdd: 2, bountyMult: 0.9, livesMult: 0.5, shieldMult: 1.3,
  label: ['Albtraum: +45% Lebenspunkte, schneller, +2 Panzerung, halbe Basis-Integrität'],
};

export const ENDLESS: Modifiers = { ...NO_MODS, label: ['Endlos: Die Wellen hören nie auf.'] };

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

const BANNABLE: TowerId[] = ['bolzer', 'rattler', 'frost', 'glut', 'donner', 'funken', 'moerser'];

export function dailyKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** Deterministic daily challenge: map, seed and 2-3 modifiers derived from the date. */
export function dailyChallenge(key: string, mapCount: number): { mapIdx: number; seed: number; mods: Modifiers } {
  const seed = hashString('boltwerk-' + key);
  const rng = new Rng(seed);
  const mods: Modifiers = { ...NO_MODS, bannedTowers: [], label: [] };
  const mapIdx = rng.int(0, mapCount - 1);
  const picks = rng.shuffle([...DAILY_POOL]).slice(0, rng.int(2, 3));
  for (const p of picks) { p.apply(mods); mods.label.push(p.text); }
  if (rng.chance(0.6)) {
    const ban = rng.shuffle([...BANNABLE]).slice(0, rng.int(1, 2));
    mods.bannedTowers = ban;
    mods.label.push('Gesperrt: ' + ban.map((b) => b[0].toUpperCase() + b.slice(1)).join(', '));
  }
  return { mapIdx, seed, mods };
}
