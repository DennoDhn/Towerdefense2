import type { TowerId } from './types';
import type { AbilityId } from '../game/types';
import { defaultMeta, type MetaBonuses } from '../game/config';
import { TOWERS, TOWER_ORDER } from './towers';

export interface WorkshopItem {
  id: string;
  name: string;
  desc: (rank: number) => string;
  costs: number[];
  group: 'towers' | 'base' | 'abilities';
  tower?: TowerId;
  /** requirement: another item at rank ≥ n */
  req?: { id: string; rank: number };
  icon: string;
}

const pct = (n: number) => `${Math.round(n * 100)}%`;

export const WORKSHOP: WorkshopItem[] = [
  ...TOWER_ORDER.filter((t) => TOWERS[t].unlockCost > 0).map((t): WorkshopItem => ({
    id: `unlock_${t}`, name: `${TOWERS[t].name} freischalten`, group: 'towers', tower: t, icon: `tower:${t}`,
    desc: () => `${TOWERS[t].role}: ${TOWERS[t].desc}`, costs: [TOWERS[t].unlockCost],
  })),
  ...TOWER_ORDER.map((t): WorkshopItem => ({
    id: `mastery_${t}`, name: `${TOWERS[t].name}-Meisterschaft`, group: 'towers', tower: t, icon: `tower:${t}`,
    desc: (r) => `+${r * 8}% Schaden für ${TOWERS[t].name}${r < 3 ? ` → nächste Stufe +${(r + 1) * 8}%` : ''}`,
    costs: [12, 24, 40], req: TOWERS[t].unlockCost > 0 ? { id: `unlock_${t}`, rank: 1 } : undefined,
  })),
  { id: 'gold', name: 'Kriegskasse', group: 'base', icon: 'gold', costs: [8, 14, 22, 32, 45],
    desc: (r) => `+${r * 30} Startgold in jedem Einsatz` },
  { id: 'lives', name: 'Verstärkte Tore', group: 'base', icon: 'heart', costs: [15, 30, 50],
    desc: (r) => `+${r * 3} Basis-Integrität` },
  { id: 'bounty', name: 'Bergungsprämie', group: 'base', icon: 'coin', costs: [20, 35, 55],
    desc: (r) => `+${r * 6}% Beute für zerstörte Gegner` },
  { id: 'sell', name: 'Schrotthändler', group: 'base', icon: 'sell', costs: [10, 20, 30],
    desc: (r) => `Verkauf erstattet ${pct(0.7 + r * 0.05)} statt 70%` },
  { id: 'interest', name: 'Rostbank', group: 'base', icon: 'bank', costs: [30, 50, 80],
    desc: (r) => `Nach jeder Welle ${r * 2}% Zinsen auf dein Gold (max. 600 berücksichtigt)` },
  { id: 'ab_airstrike', name: 'Luftschlag', group: 'abilities', icon: 'airstrike', costs: [0, 25, 45],
    desc: (r) => `Stufe ${Math.max(1, r)}: mehr Schaden, kürzere Abklingzeit` },
  { id: 'ab_emp', name: 'EMP-Welle', group: 'abilities', icon: 'emp', costs: [30, 40, 60],
    desc: (r) => (r ? `Stufe ${r}: Betäubung ${(2.2 + r * 0.4).toFixed(1)}s, zerstört Schilde` : 'Betäubt Gegner im Umkreis und zerstört ihre Schilde') },
  { id: 'ab_barricade', name: 'Stahlsperre', group: 'abilities', icon: 'barricade', costs: [35, 45, 65],
    desc: (r) => (r ? `Stufe ${r}: robustere Barrikade, kürzere Abklingzeit` : 'Blockiert den Weg für Bodengegner') },
];

export const workshopItem = (id: string) => WORKSHOP.find((w) => w.id === id)!;

/** Build the run bonuses from the saved workshop ranks. */
export function metaFromWorkshop(ranks: Record<string, number>): MetaBonuses {
  const m = defaultMeta();
  const r = (id: string) => ranks[id] ?? 0;
  m.unlocked = TOWER_ORDER.filter((t) => TOWERS[t].unlockCost === 0 || r(`unlock_${t}`) > 0);
  for (const t of TOWER_ORDER) m.dmg[t] = 1 + r(`mastery_${t}`) * 0.08;
  m.startGold = r('gold') * 30;
  m.lives = r('lives') * 3;
  m.bounty = 1 + r('bounty') * 0.06;
  m.sellRefund = 0.7 + r('sell') * 0.05;
  m.interest = r('interest') * 0.02;
  const ab = (id: AbilityId, min: number) => Math.max(min, r(`ab_${id}`));
  m.abilities = { airstrike: ab('airstrike', 1), emp: ab('emp', 0), barricade: ab('barricade', 0) };
  return m;
}
