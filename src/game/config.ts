import type { MapDef, Modifiers, TowerId } from '../data/types';
import type { AbilityId } from './types';
import { TOWER_ORDER } from '../data/towers';

export type GameMode = 'campaign' | 'nightmare' | 'endless' | 'daily' | 'recruit' | 'weekly' | 'bossrush';

/** Everything permanent progression contributes to a run. */
export interface MetaBonuses {
  startGold: number;
  lives: number;
  dmg: Record<TowerId, number>;
  bounty: number;
  sellRefund: number;
  /** 0 = locked */
  abilities: Record<AbilityId, number>;
  unlocked: TowerId[];
  interest: number;
}

export interface GameConfig {
  map: MapDef;
  mode: GameMode;
  mods: Modifiers;
  meta: MetaBonuses;
  seed: number;
}

export const BASE_LIVES = 20;

export function defaultMeta(): MetaBonuses {
  return {
    startGold: 0, lives: 0, bounty: 1, sellRefund: 0.7, interest: 0,
    dmg: Object.fromEntries(TOWER_ORDER.map((t) => [t, 1])) as Record<TowerId, number>,
    abilities: { airstrike: 1, emp: 0, barricade: 0 },
    unlocked: [...TOWER_ORDER],
  };
}

export const ABILITIES: Record<AbilityId, { name: string; desc: string; cd: number[]; icon: string }> = {
  airstrike: { name: 'Luftschlag', desc: 'Drei Bomben schlagen am Zielort ein. Trifft Boden- und Luftziele.', cd: [42, 36, 30], icon: 'airstrike' },
  emp: { name: 'EMP-Welle', desc: 'Betäubt alle Gegner im Umkreis und zerstört ihre Energieschilde.', cd: [60, 52, 45], icon: 'emp' },
  barricade: { name: 'Stahlsperre', desc: 'Eine Barrikade auf dem Weg hält Bodengegner auf, bis sie zerstört ist.', cd: [48, 42, 36], icon: 'barricade' },
};
